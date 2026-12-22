export type ModelMode = "fast" | "balanced" | "deep" | "lite";

export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type WorkspaceModeId = "general" | "code" | "research" | "writing";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  kind: "image" | "text";
  data: string; // base64 (without data: prefix) for image, raw text for text files
  previewUrl?: string; // data URL for rendering image thumbnails
  sizeLabel: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  attachments?: Attachment[];
  sources?: GroundingSource[];
  error?: string;
  modelMode?: ModelMode;
}

export interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  createdAt: number;
  messages: ChatMessage[];
  modelMode: ModelMode;
  workspaceMode: WorkspaceModeId;
  isTemporary?: boolean;
}

export interface UserPreferences {
  theme: "light" | "dark";
  customAbout: string;
  customStyle: string;
  voiceName: VoiceName;
  defaultModelMode: ModelMode;
}

export interface ModelOption {
  id: ModelMode;
  label: string;
  shortLabel: string;
  description: string;
}

export interface WorkspaceModeOption {
  id: WorkspaceModeId;
  label: string;
  description: string;
  systemPrompt: string;
}
