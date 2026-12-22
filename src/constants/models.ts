import type { ModelOption, VoiceName, WorkspaceModeOption } from "../types/chat";

export const MODEL_OPTIONS: ModelOption[] = [
  {
    id: "fast",
    label: "Clarion 4 Fast",
    shortLabel: "Clarion 4",
    description: "Instant everyday answers, writing, and multimodal vision",
  },
  {
    id: "balanced",
    label: "Clarion 4 Balanced",
    shortLabel: "Clarion 4 · Balanced",
    description: "Stronger reasoning for analysis, coding, and planning",
  },
  {
    id: "deep",
    label: "Clarion 4 Deep Think",
    shortLabel: "Clarion 4 · Deep",
    description: "Extended reasoning depth for complex math, architecture, and debugging",
  },
  {
    id: "lite",
    label: "Clarion Lite",
    shortLabel: "Clarion Lite",
    description: "Lightweight ultra-fast responses for quick lookups",
  },
];

export const WORKSPACE_MODES: WorkspaceModeOption[] = [
  {
    id: "general",
    label: "Assistant",
    description: "Versatile everyday conversation, research, and visual understanding",
    systemPrompt: "",
  },
  {
    id: "code",
    label: "Code & Debug",
    description: "Clean production TypeScript, Python, SQL, and root-cause debugging",
    systemPrompt:
      "Focus on production-grade software engineering. Provide complete, idiomatic code with edge-case handling, clear explanations of trade-offs, and concise complexity notes when relevant.",
  },
  {
    id: "research",
    label: "Deep Research",
    description: "Structured synthesis, comparative tables, and evidence-backed briefs",
    systemPrompt:
      "Act as a thorough research analyst. Structure answers with clear executive takeaways, comparative breakdowns, and explicit assumptions or caveats.",
  },
  {
    id: "writing",
    label: "Writing & Editor",
    description: "Crisp prose editing, tone refinement, and structured drafting",
    systemPrompt:
      "Act as a sharp editorial writer and copy editor. Favor clarity, active voice, and tight structure without unnecessary fluff.",
  },
];

export const VOICE_OPTIONS: Array<{ id: VoiceName; label: string; tone: string }> = [
  { id: "Kore", label: "Kore", tone: "Warm, balanced & clear" },
  { id: "Puck", label: "Puck", tone: "Bright & energetic" },
  { id: "Charon", label: "Charon", tone: "Deep & composed" },
  { id: "Fenrir", label: "Fenrir", tone: "Direct & resonant" },
  { id: "Zephyr", label: "Zephyr", tone: "Soft & conversational" },
];

export const STARTER_PROMPTS = [
  {
    title: "Summarize today's AI news",
    prompt: "Search the web for the biggest AI and technology announcements from this week and give me a concise 5-bullet briefing.",
    enableSearch: true,
    modelMode: "fast" as const,
  },
  {
    title: "Debug a React state race",
    prompt: "Explain why stale closures happen inside React useEffect hooks with async fetches, and show the cleanest AbortController pattern in TypeScript.",
    enableSearch: false,
    modelMode: "balanced" as const,
  },
  {
    title: "Plan a focused 5-day trip",
    prompt: "Create a realistic 5-day itinerary for Kyoto in late autumn balancing quiet temples, local food neighborhoods, and transit logistics.",
    enableSearch: false,
    modelMode: "fast" as const,
  },
  {
    title: "Compare database choices",
    prompt: "Compare PostgreSQL, SQLite, and Firestore for a multi-user SaaS web app in a clean comparison table with clear trade-offs.",
    enableSearch: false,
    modelMode: "deep" as const,
  },
];
