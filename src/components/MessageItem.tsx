import React, { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import type { ChatMessage } from "../types/chat";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface MessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLastAssistant: boolean;
  ttsPlayingId: string | null;
  ttsLoadingId: string | null;
  onCopy: (text: string) => void;
  onReadAloud: (message: ChatMessage) => void;
  onRegenerate: () => void;
  onEditUserMessage: (messageId: string, newContent: string) => void;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  isStreaming,
  isLastAssistant,
  ttsPlayingId,
  ttsLoadingId,
  onCopy,
  onReadAloud,
  onRegenerate,
  onEditUserMessage,
}) => {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);

  const isUser = message.role === "user";
  const isPlayingThis = ttsPlayingId === message.id;
  const isLoadingThisTts = ttsLoadingId === message.id;

  const handleCopyClick = () => {
    onCopy(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveEdit = () => {
    const trimmed = editDraft.trim();
    if (!trimmed) return;
    setIsEditing(false);
    onEditUserMessage(message.id, trimmed);
  };

  if (isUser) {
    return (
      <div className="group flex flex-col items-end gap-2">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 max-w-[85%] sm:max-w-[75%]">
            {message.attachments.map((att) =>
              att.kind === "image" && att.previewUrl ? (
                <img
                  key={att.id}
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className="max-h-56 rounded-2xl border border-zinc-200 object-cover dark:border-zinc-800"
                />
              ) : (
                <div
                  key={att.id}
                  className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  <FileText className="h-4 w-4 shrink-0 text-zinc-500" />
                  <span className="max-w-[180px] truncate font-medium">{att.name}</span>
                  <span className="text-zinc-400 tabular-nums">{att.sizeLabel}</span>
                </div>
              )
            )}
          </div>
        )}

        {isEditing ? (
          <div className="w-full max-w-xl rounded-2xl border border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
            <textarea
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              rows={3}
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-zinc-900 focus:outline-none dark:text-zinc-100"
              autoFocus
            />
            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditDraft(message.content);
                  setIsEditing(false);
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Save & Send
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2 max-w-[88%] sm:max-w-[78%]">
            <button
              type="button"
              onClick={() => {
                setEditDraft(message.content);
                setIsEditing(true);
              }}
              className="mt-2 rounded-lg p-1.5 text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              aria-label="Edit message"
              title="Edit message"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <div className="rounded-3xl bg-zinc-100 px-4.5 py-3 text-[15px] leading-relaxed text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100 whitespace-pre-wrap break-words">
              {message.content}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3.5 sm:gap-4">
      {/* Clarion geometric emblem */}
      <div
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="7" />
          <path d="M12 5v14M5 12h14" strokeLinecap="round" opacity="0.35" />
        </svg>
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {message.error ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-2">
              <p>{message.error}</p>
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-50 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          </div>
        ) : message.content ? (
          <MarkdownRenderer content={message.content} />
        ) : isStreaming ? (
          <div className="flex items-center gap-2 py-2 text-sm text-zinc-500 dark:text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Thinking…</span>
          </div>
        ) : null}

        {/* Grounding Web Sources (clean unboxed typographic links, zero pill sandwiches) */}
        {message.sources && message.sources.length > 0 && (
          <div className="pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">Sources:</span>
              {message.sources.slice(0, 6).map((src, idx) => (
                <React.Fragment key={src.uri}>
                  {idx > 0 && <span aria-hidden="true">·</span>}
                  <a
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-zinc-900 hover:underline underline-offset-2 dark:hover:text-zinc-100"
                  >
                    <span className="max-w-[200px] truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                  </a>
                </React.Fragment>
              ))}
            </div>
          </div>
        )}

        {/* Assistant Action Bar */}
        {!isStreaming && message.content && !message.error && (
          <div className="flex items-center gap-1 pt-0.5 text-zinc-400 dark:text-zinc-500">
            <button
              type="button"
              onClick={handleCopyClick}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Copy response"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onReadAloud(message)}
              disabled={isLoadingThisTts}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 ${
                isPlayingThis ? "text-zinc-900 dark:text-zinc-100" : ""
              }`}
              aria-label={isPlayingThis ? "Stop reading aloud" : "Read aloud"}
            >
              {isLoadingThisTts ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span className="hidden sm:inline">Preparing audio</span>
                </>
              ) : isPlayingThis ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span className="hidden sm:inline">Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Read aloud</span>
                </>
              )}
            </button>

            {isLastAssistant && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                aria-label="Regenerate response"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Regenerate</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
