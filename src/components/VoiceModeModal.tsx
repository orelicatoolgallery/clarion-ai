import React, { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, Volume2, X } from "lucide-react";
import type { ChatMessage, VoiceName } from "../types/chat";
import { streamChatCompletion, synthesizeSpeech, transcribeAudio } from "../lib/api";

interface VoiceModeModalProps {
  isOpen: boolean;
  voiceName: VoiceName;
  customAbout: string;
  customStyle: string;
  existingMessages: ChatMessage[];
  onClose: () => void;
  onAppendTurn: (userText: string, assistantText: string) => void;
}

type VoiceStage = "idle" | "listening" | "processing" | "speaking";

export const VoiceModeModal: React.FC<VoiceModeModalProps> = ({
  isOpen,
  voiceName,
  customAbout,
  customStyle,
  existingMessages,
  onClose,
  onAppendTurn,
}) => {
  const [stage, setStage] = useState<VoiceStage>("idle");
  const [lastUserText, setLastUserText] = useState("");
  const [lastAssistantText, setLastAssistantText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const historyRef = useRef<ChatMessage[]>(existingMessages);

  useEffect(() => {
    historyRef.current = existingMessages;
  }, [existingMessages]);

  const cleanupMedia = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }
    setMicLevel(0);
  };

  useEffect(() => {
    if (!isOpen) {
      cleanupMedia();
      setStage("idle");
      setErrorMsg(null);
    }
    return () => {
      cleanupMedia();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const startListening = async () => {
    setErrorMsg(null);
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
        const avg = sum / dataArray.length / 255;
        setMicLevel(Math.min(1, avg * 2.5));
        rafRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (rafRef.current) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        if (audioCtxRef.current) {
          void audioCtxRef.current.close();
          audioCtxRef.current = null;
        }
        setMicLevel(0);

        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 400) {
          setStage("idle");
          return;
        }

        setStage("processing");
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = typeof reader.result === "string" ? reader.result : "";
              resolve(res.includes(",") ? res.split(",")[1] : "");
            };
            reader.onerror = () => reject(new Error("Audio read failed"));
            reader.readAsDataURL(blob);
          });

          const transcript = await transcribeAudio(base64, mimeType);
          if (!transcript) {
            setErrorMsg("Didn't catch that. Tap the microphone to try again.");
            setStage("idle");
            return;
          }

          setLastUserText(transcript);
          setLastAssistantText("");

          const userMsg: ChatMessage = {
            id: `v-u-${Date.now()}`,
            role: "user",
            content: transcript,
            createdAt: Date.now(),
          };

          let reply = "";
          await streamChatCompletion({
            messages: [...historyRef.current, userMsg],
            modelMode: "fast",
            webSearch: false,
            customAbout,
            customStyle,
            voiceConcise: true,
            onDelta: (delta) => {
              reply += delta;
              setLastAssistantText(reply);
            },
            onSources: () => {},
          });

          if (!reply.trim()) {
            setStage("idle");
            return;
          }

          onAppendTurn(transcript, reply);

          const tts = await synthesizeSpeech(reply, voiceName);
          const audio = new Audio(`data:${tts.mimeType};base64,${tts.audioBase64}`);
          audioElRef.current = audio;
          setStage("speaking");
          audio.onended = () => {
            setStage("idle");
            audioElRef.current = null;
          };
          audio.onerror = () => {
            setStage("idle");
            audioElRef.current = null;
          };
          await audio.play();
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : "Voice turn failed.");
          setStage("idle");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setStage("listening");
    } catch {
      setErrorMsg("Microphone permission is required for Voice Mode.");
      setStage("idle");
    }
  };

  const stopListeningOrSpeaking = () => {
    if (stage === "listening" && mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current?.stop();
    } else if (stage === "speaking" && audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current = null;
      setStage("idle");
    }
  };

  const orbScale =
    stage === "listening"
      ? 1 + micLevel * 0.35
      : stage === "speaking"
      ? 1.12
      : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-zinc-950 px-6 py-8 text-zinc-100"
      role="dialog"
      aria-modal="true"
      aria-label="Clarion Voice Mode"
    >
      {/* Top Bar */}
      <div className="flex w-full max-w-xl items-center justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-white">Voice Mode</h2>
          <p className="text-xs text-zinc-400">Voice: {voiceName}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            cleanupMedia();
            onClose();
          }}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white"
          aria-label="Exit voice mode"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Central Interactive Voice Orb & Live Transcript */}
      <div className="flex max-w-lg flex-col items-center text-center">
        <button
          type="button"
          onClick={stage === "idle" ? startListening : stopListeningOrSpeaking}
          disabled={stage === "processing"}
          style={{ transform: `scale(${orbScale})` }}
          className={`relative flex h-40 w-40 items-center justify-center rounded-full transition-transform duration-150 focus:outline-none ${
            stage === "listening"
              ? "bg-white text-zinc-950 shadow-[0_0_60px_rgba(255,255,255,0.22)]"
              : stage === "speaking"
              ? "bg-zinc-100 text-zinc-950 shadow-[0_0_50px_rgba(255,255,255,0.16)]"
              : stage === "processing"
              ? "bg-zinc-800 text-zinc-200"
              : "bg-zinc-900 border border-zinc-700 text-white hover:bg-zinc-800"
          }`}
          aria-label={
            stage === "idle"
              ? "Tap to speak"
              : stage === "listening"
              ? "Tap to finish speaking"
              : stage === "speaking"
              ? "Tap to interrupt"
              : "Processing speech"
          }
        >
          {stage === "processing" ? (
            <Loader2 className="h-9 w-9 animate-spin" />
          ) : stage === "speaking" ? (
            <Volume2 className="h-9 w-9" />
          ) : stage === "listening" ? (
            <Square className="h-7 w-7 fill-current" />
          ) : (
            <Mic className="h-9 w-9" />
          )}
        </button>

        <p className="mt-8 text-sm font-medium text-zinc-300">
          {stage === "idle" && "Tap the orb and start speaking"}
          {stage === "listening" && "Listening… tap again when finished"}
          {stage === "processing" && "Thinking…"}
          {stage === "speaking" && "Speaking… tap to stop"}
        </p>

        {errorMsg && (
          <p className="mt-3 text-xs text-red-400">{errorMsg}</p>
        )}

        {(lastUserText || lastAssistantText) && (
          <div className="mt-6 w-full space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-left text-xs leading-relaxed">
            {lastUserText && (
              <p className="text-zinc-400">
                <span className="font-medium text-zinc-200">You: </span>
                {lastUserText}
              </p>
            )}
            {lastAssistantText && (
              <p className="text-zinc-200">
                <span className="font-medium text-white">Clarion: </span>
                {lastAssistantText}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bottom Hint */}
      <div className="text-xs text-zinc-500">
        Your voice turns are added to the active conversation.
      </div>
    </div>
  );
};
