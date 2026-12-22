import type { Conversation, UserPreferences } from "../types/chat";

const CONVERSATIONS_KEY = "clarion_conversations_v1";
const PREFERENCES_KEY = "clarion_preferences_v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: "light",
  customAbout: "",
  customStyle: "",
  voiceName: "Kore",
  defaultModelMode: "fast",
};

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => c && typeof c.id === "string" && !c.isTemporary);
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    const persistable = conversations
      .filter((c) => !c.isTemporary && c.messages.length > 0)
      .slice(0, 60)
      .map((c) => ({
        ...c,
        // Strip large base64 previews from long-term storage only if needed, keep reasonable sizes
        messages: c.messages.map((m) => ({
          ...m,
          attachments: m.attachments?.map((a) => ({
            ...a,
            // Preserve previewUrl/data up to ~1.5MB per attachment so reload works
            data: a.data.length > 1_500_000 ? "" : a.data,
            previewUrl: a.previewUrl && a.previewUrl.length > 1_500_000 ? undefined : a.previewUrl,
          })),
        })),
      }));
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(persistable));
  } catch {
    // Storage quota fallback: store text-only history
    try {
      const compact = conversations
        .filter((c) => !c.isTemporary && c.messages.length > 0)
        .slice(0, 30)
        .map((c) => ({
          ...c,
          messages: c.messages.map((m) => ({
            ...m,
            attachments: undefined,
          })),
        }));
      localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota errors
    }
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) {
      const prefersDark =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      return {
        ...DEFAULT_PREFERENCES,
        theme: prefersDark ? "dark" : "light",
      };
    }
    return {
      ...DEFAULT_PREFERENCES,
      ...JSON.parse(raw),
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}
