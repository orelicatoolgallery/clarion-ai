import { GoogleGenAI, type Content, type Part } from "@google/genai";
import type { ChatMessage, GroundingSource, ModelMode, VoiceName } from "../types/chat";

export interface StreamChatParams {
  messages: ChatMessage[];
  modelMode: ModelMode;
  webSearch: boolean;
  personaPrompt?: string;
  customAbout?: string;
  customStyle?: string;
  voiceConcise?: boolean;
  signal?: AbortSignal;
  onDelta: (text: string) => void;
  onSources: (sources: GroundingSource[]) => void;
}

function getAiClient(): GoogleGenAI {
  const apiKey = (import.meta.env.VITE_GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "Missing VITE_GEMINI_API_KEY. Add it to your .env file (or build environment) before running npm run build and deploying."
    );
  }
  return new GoogleGenAI({ apiKey });
}

function resolveModelConfig(modelMode: ModelMode): {
  model: string;
  thinkingConfig?: { thinkingBudget: number };
} {
  switch (modelMode) {
    case "deep":
      return {
        model: "gemini-2.5-pro",
        thinkingConfig: { thinkingBudget: 8192 },
      };
    case "balanced":
      return {
        model: "gemini-2.5-pro",
      };
    case "lite":
      return {
        model: "gemini-2.5-flash-lite",
      };
    case "fast":
    default:
      return {
        model: "gemini-2.5-flash",
      };
  }
}

function formatApiError(err: unknown): Error {
  if (err instanceof Error && err.name === "AbortError") {
    return err;
  }

  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("VITE_GEMINI_API_KEY")) {
    return new Error(raw);
  }
  if (
    raw.includes("API_KEY_INVALID") ||
    raw.includes("API key not valid") ||
    raw.includes("PERMISSION_DENIED")
  ) {
    return new Error(
      "Invalid or unauthorized Gemini API key. Check VITE_GEMINI_API_KEY and its HTTP referrer restrictions in Google Cloud Console."
    );
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return new Error(
      "Gemini API rate limit or quota reached. Please wait a moment and try again."
    );
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return new Error(
      "The selected Gemini model is unavailable for this API key. Try switching model modes."
    );
  }
  if (raw.includes("Failed to fetch") || raw.includes("NetworkError")) {
    return new Error(
      "Network error while reaching the Gemini API. Check your internet connection and try again."
    );
  }

  return new Error(raw || "An unexpected error occurred while contacting the Gemini API.");
}

function sanitizeForSpeech(input: string): string {
  return input
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_~>-]{1,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2400);
}

function safeHostname(uri: string): string {
  try {
    return new URL(uri).hostname;
  } catch {
    return uri;
  }
}

export async function streamChatCompletion({
  messages,
  modelMode,
  webSearch,
  personaPrompt,
  customAbout,
  customStyle,
  voiceConcise,
  signal,
  onDelta,
  onSources,
}: StreamChatParams): Promise<void> {
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("Please enter a message to send.");
  }

  if (signal?.aborted) {
    throw new DOMException("Request aborted.", "AbortError");
  }

  try {
    const ai = getAiClient();
    const { model, thinkingConfig } = resolveModelConfig(modelMode);

    const instructionSections: string[] = [
      "You are Clarion, an articulate, accurate, and thoughtful AI assistant.",
      "Format responses using clean Markdown when helpful (concise headings, bullet points, tables, and fenced code blocks with language identifiers).",
      "Be direct and helpful. Avoid filler preambles.",
    ];

    if (personaPrompt && personaPrompt.trim()) {
      instructionSections.push(`Active mode guidance: ${personaPrompt.trim()}`);
    }
    if (customAbout && customAbout.trim()) {
      instructionSections.push(`Context about the user: ${customAbout.trim()}`);
    }
    if (customStyle && customStyle.trim()) {
      instructionSections.push(`Preferred response style: ${customStyle.trim()}`);
    }
    if (voiceConcise) {
      instructionSections.push(
        "The user is in live voice conversation mode. Keep your response conversational, clear, and concise (2 to 4 natural spoken sentences without markdown formatting or code blocks unless specifically asked)."
      );
    }

    const contents: Content[] = messages.map((msg) => {
      const parts: Part[] = [];

      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          if (att.kind === "image" && att.data) {
            parts.push({
              inlineData: {
                mimeType: att.mimeType || "image/png",
                data: att.data,
              },
            });
          } else if (att.kind === "text" && att.data) {
            parts.push({
              text: `[Attached file: ${att.name}]\n\`\`\`\n${att.data.slice(0, 40000)}\n\`\`\``,
            });
          }
        }
      }

      if (msg.content && msg.content.trim().length > 0) {
        parts.push({ text: msg.content });
      } else if (parts.length === 0) {
        parts.push({ text: "Please analyze the attached content." });
      }

      return {
        role: msg.role === "assistant" ? "model" : "user",
        parts,
      };
    });

    const responseStream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction: instructionSections.join("\n\n"),
        ...(thinkingConfig ? { thinkingConfig } : {}),
        ...(webSearch ? { tools: [{ googleSearch: {} }] } : {}),
      },
    });

    const sourceMap = new Map<string, GroundingSource>();
    let receivedText = false;

    for await (const chunk of responseStream) {
      if (signal?.aborted) {
        throw new DOMException("Request aborted.", "AbortError");
      }

      const textDelta = chunk.text;
      if (textDelta) {
        receivedText = true;
        onDelta(textDelta);
      }

      const chunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const c of chunks) {
          const uri = c.web?.uri;
          if (uri && !sourceMap.has(uri)) {
            sourceMap.set(uri, {
              title: c.web?.title || safeHostname(uri),
              uri,
            });
          }
        }
      }
    }

    if (sourceMap.size > 0) {
      onSources(Array.from(sourceMap.values()));
    }

    if (!receivedText) {
      throw new Error(
        "The model returned an empty response. Please try rephrasing your prompt or switching models."
      );
    }
  } catch (err) {
    throw formatApiError(err);
  }
}

export async function generateChatTitle(prompt: string): Promise<string> {
  const fallback = prompt.trim().slice(0, 42) || "New chat";
  if (!prompt.trim()) return "New chat";

  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-lite",
      contents: `Create a crisp 3 to 5 word title summarizing this user message. Return only the title text without quotes or punctuation:\n\n${prompt.slice(0, 500)}`,
    });
    const title = (response.text || fallback).replace(/^["']|["']$/g, "").trim();
    return title.slice(0, 60) || fallback;
  } catch {
    return fallback;
  }
}

export async function transcribeAudio(audioBase64: string, mimeType: string): Promise<string> {
  if (!audioBase64) {
    throw new Error("Audio payload is required.");
  }

  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || "audio/webm",
              data: audioBase64,
            },
          },
          {
            text: "Transcribe the spoken words accurately into clean text. Output only the transcription without extra commentary.",
          },
        ],
      },
    });
    return (response.text || "").trim();
  } catch (err) {
    throw formatApiError(err);
  }
}

export async function synthesizeSpeech(
  text: string,
  voiceName: VoiceName
): Promise<{ audioBase64: string; mimeType: string }> {
  const spokenText = sanitizeForSpeech(text);
  if (!spokenText) {
    throw new Error("No speakable text found in message.");
  }

  const allowedVoices = new Set<VoiceName>(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);
  const selectedVoice: VoiceName = allowedVoices.has(voiceName) ? voiceName : "Kore";

  try {
    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash-lite-tts",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: spokenText,
              speechMetadata: {
                style: "Natural, warm, articulate conversational assistant",
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: selectedVoice },
          },
        },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find((p) => p.inlineData?.data);
    const audioBase64 = audioPart?.inlineData?.data;
    const mimeType = audioPart?.inlineData?.mimeType || "audio/wav";

    if (!audioBase64) {
      throw new Error("No audio returned by the speech model.");
    }

    return { audioBase64, mimeType };
  } catch (err) {
    throw formatApiError(err);
  }
}
