import React, { useState } from "react";
import { Loader2, Moon, Sun, Trash2, Volume2, X } from "lucide-react";
import type { ModelMode, UserPreferences, VoiceName } from "../types/chat";
import { MODEL_OPTIONS, VOICE_OPTIONS } from "../constants/models";
import { synthesizeSpeech } from "../lib/api";

interface SettingsModalProps {
  isOpen: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onSavePreferences: (next: UserPreferences) => void;
  onClearAllConversations: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  preferences,
  onClose,
  onSavePreferences,
  onClearAllConversations,
}) => {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [confirmClear, setConfirmClear] = useState(false);
  const [previewingVoice, setPreviewingVoice] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setDraft(preferences);
      setConfirmClear(false);
      setPreviewError(null);
    }
  }, [isOpen, preferences]);

  if (!isOpen) return null;

  const handlePreviewVoice = async () => {
    setPreviewError(null);
    setPreviewingVoice(true);
    try {
      const res = await synthesizeSpeech(
        `Hi, I'm ${draft.voiceName}. Ready whenever you want to think something through.`,
        draft.voiceName
      );
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Could not preview voice.");
    } finally {
      setPreviewingVoice(false);
    }
  };

  const handleSave = () => {
    onSavePreferences(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Personalization and Settings"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white text-zinc-900 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <h2 className="text-base font-semibold">Settings & Personalization</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Theme */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Appearance</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose your interface theme
              </p>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "light" })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  draft.theme === "light"
                    ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, theme: "dark" })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  draft.theme === "dark"
                    ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Dark</span>
              </button>
            </div>
          </div>

          {/* Default Model */}
          <div className="space-y-1.5">
            <label htmlFor="default-model-select" className="block text-sm font-medium">
              Default model
            </label>
            <select
              id="default-model-select"
              value={draft.defaultModelMode}
              onChange={(e) =>
                setDraft({ ...draft, defaultModelMode: e.target.value as ModelMode })
              }
              className="h-10 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {MODEL_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} — {m.description}
                </option>
              ))}
            </select>
          </div>

          {/* Voice Selection */}
          <div className="space-y-1.5">
            <label htmlFor="voice-select" className="block text-sm font-medium">
              Spoken voice
            </label>
            <div className="flex items-center gap-2">
              <select
                id="voice-select"
                value={draft.voiceName}
                onChange={(e) =>
                  setDraft({ ...draft, voiceName: e.target.value as VoiceName })
                }
                className="h-10 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.tone})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handlePreviewVoice}
                disabled={previewingVoice}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 whitespace-nowrap"
              >
                {previewingVoice ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
                <span>Preview</span>
              </button>
            </div>
            {previewError && (
              <p className="text-xs text-red-600 dark:text-red-400">{previewError}</p>
            )}
          </div>

          {/* Custom Instructions */}
          <div className="space-y-1.5">
            <label htmlFor="custom-about" className="block text-sm font-medium">
              What would you like Clarion to know about you?
            </label>
            <textarea
              id="custom-about"
              rows={3}
              value={draft.customAbout}
              onChange={(e) => setDraft({ ...draft, customAbout: e.target.value })}
              placeholder="Role, projects, preferred programming languages, or location context..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="custom-style" className="block text-sm font-medium">
              How would you like Clarion to respond?
            </label>
            <textarea
              id="custom-style"
              rows={3}
              value={draft.customStyle}
              onChange={(e) => setDraft({ ...draft, customStyle: e.target.value })}
              placeholder="Tone, conciseness, formatting preferences, or level of technical depth..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
            />
          </div>

          {/* Danger Zone: Clear All History */}
          <div className="flex items-center justify-between border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div>
              <p className="text-sm font-medium">Chat history</p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Remove all saved conversations from this browser
              </p>
            </div>
            {confirmClear ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllConversations();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                >
                  Confirm clear
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear all chats</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-zinc-200 px-6 py-3.5 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Save changes
          </button>
        </div>
      </div>
    </div>
  );
};
