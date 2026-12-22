import React, { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Brain,
  FileText,
  Globe,
  Loader2,
  Mic,
  Plus,
  Square,
  X,
} from "lucide-react";
import type { Attachment } from "../types/chat";
import { transcribeAudio } from "../lib/api";

interface ComposerProps {
  input: string;
  attachments: Attachment[];
  webSearch: boolean;
  deepReason: boolean;
  isStreaming: boolean;
  onChangeInput: (val: string) => void;
  onAddAttachments: (files: Attachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onToggleWebSearch: () => void;
  onToggleDeepReason: () => void;
  onSend: () => void;
  onStop: () => void;
  onOpenVoiceMode: () => void;
  onNotifyError: (msg: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readFileAsAttachment(file: File): Promise<Attachment | null> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sizeLabel = formatFileSize(file.size);

  if (file.type.startsWith("image/")) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const base64 = result.includes(",") ? result.split(",")[1] : "";
        resolve({
          id,
          name: file.name,
          mimeType: file.type,
          kind: "image",
          data: base64,
          previewUrl: result,
          sizeLabel,
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  }

  // Read text/code/markdown/json/csv files
  const textExtensions = /\.(txt|md|markdown|json|csv|ts|tsx|js|jsx|py|html|css|sql|yaml|yml|xml|log)$/i;
  if (file.type.startsWith("text/") || textExtensions.test(file.name)) {
    const text = await file.text();
    return {
      id,
      name: file.name,
      mimeType: file.type || "text/plain",
      kind: "text",
      data: text,
      sizeLabel,
    };
  }

  return null;
}

export const Composer: React.FC<ComposerProps> = ({
  input,
  attachments,
  webSearch,
  deepReason,
  isStreaming,
  onChangeInput,
  onAddAttachments,
  onRemoveAttachment,
  onToggleWebSearch,
  onToggleDeepReason,
  onSend,
  onStop,
  onOpenVoiceMode,
  onNotifyError,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const processed: Attachment[] = [];
    for (const file of Array.from(fileList).slice(0, 4)) {
      if (file.size > 10 * 1024 * 1024) {
        onNotifyError(`${file.name} exceeds the 10 MB attachment limit.`);
        continue;
      }
      const att = await readFileAsAttachment(file);
      if (att) {
        processed.push(att);
      } else {
        onNotifyError(`Unsupported file type for ${file.name}. Attach images or text/code files.`);
      }
    }
    if (processed.length > 0) {
      onAddAttachments(processed);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      const processed: Attachment[] = [];
      for (const file of imageFiles) {
        const att = await readFileAsAttachment(file);
        if (att) processed.push(att);
      }
      if (processed.length > 0) onAddAttachments(processed);
    }
  };

  const toggleDictation = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 250) return;

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const res = typeof reader.result === "string" ? reader.result : "";
              resolve(res.includes(",") ? res.split(",")[1] : "");
            };
            reader.onerror = () => reject(new Error("Failed to read audio"));
            reader.readAsDataURL(blob);
          });

          const transcribed = await transcribeAudio(base64, mimeType);
          if (transcribed) {
            onChangeInput(input ? `${input.trimEnd()} ${transcribed}` : transcribed);
            textareaRef.current?.focus();
          }
        } catch (err) {
          onNotifyError(err instanceof Error ? err.message : "Voice transcription failed.");
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      onNotifyError("Microphone access is required for voice dictation.");
    }
  };

  const canSend = (input.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (canSend) {
        onSend();
      }
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-3 sm:px-4 pb-3 sm:pb-5">
      <div className="rounded-3xl border border-zinc-200 bg-zinc-50/90 p-2.5 shadow-sm transition-colors focus-within:border-zinc-300 focus-within:bg-white dark:border-zinc-800 dark:bg-zinc-900 dark:focus-within:border-zinc-700">
        {/* Attachments Preview Strip */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-2 pb-2.5 pt-1">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative group flex items-center gap-2 rounded-2xl border border-zinc-200 bg-white p-1.5 pr-7 dark:border-zinc-700 dark:bg-zinc-800"
              >
                {att.kind === "image" && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-10 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                    <FileText className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 max-w-[140px]">
                  <p className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                    {att.name}
                  </p>
                  <p className="text-[11px] text-zinc-400 tabular-nums">{att.sizeLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900/80 text-white hover:bg-zinc-900 dark:bg-zinc-200 dark:text-zinc-900"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Text Input */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => onChangeInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder="Message Clarion"
          rows={1}
          className="max-h-[180px] w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
        />

        {/* Hidden file picker */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,.txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.yaml,.yml"
          onChange={(e) => {
            void handleFilesSelected(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />

        {/* Bottom Controls */}
        <div className="mt-1 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Attach image or file"
              title="Attach image or file"
            >
              <Plus className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={onToggleWebSearch}
              aria-pressed={webSearch}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                webSearch
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>Search</span>
            </button>

            <button
              type="button"
              onClick={onToggleDeepReason}
              aria-pressed={deepReason}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                deepReason
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <Brain className="h-3.5 w-3.5 shrink-0" />
              <span>Reason</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleDictation}
              disabled={isTranscribing}
              className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full transition-colors ${
                isRecording
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "text-zinc-600 hover:bg-zinc-200/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              }`}
              aria-label={isRecording ? "Stop dictation" : "Dictate message"}
              title={isRecording ? "Stop dictation" : "Voice dictation"}
            >
              {isTranscribing ? (
                <Loader2 className="h-4.5 w-4.5 animate-spin" />
              ) : isRecording ? (
                <Square className="h-4 w-4 fill-current" />
              ) : (
                <Mic className="h-4.5 w-4.5" />
              )}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white transition-transform active:scale-95 dark:bg-zinc-100 dark:text-zinc-950"
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square className="h-4 w-4 fill-current" />
              </button>
            ) : canSend ? (
              <button
                type="button"
                onClick={onSend}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white transition-transform hover:bg-zinc-800 active:scale-95 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                aria-label="Send message"
                title="Send message"
              >
                <ArrowUp className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenVoiceMode}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white transition-transform hover:bg-zinc-800 active:scale-95 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
                aria-label="Start voice conversation"
                title="Voice mode"
              >
                <AudioLines className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="mt-2 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
        Clarion can make mistakes. Check important info.
      </p>
    </div>
  );
};
