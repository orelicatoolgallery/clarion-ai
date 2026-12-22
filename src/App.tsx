import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  EyeOff,
  Menu,
  PanelLeftOpen,
  SquarePen,
  X,
} from "lucide-react";
import type {
  Attachment,
  ChatMessage,
  Conversation,
  ModelMode,
  UserPreferences,
  WorkspaceModeId,
} from "./types/chat";
import {
  MODEL_OPTIONS,
  STARTER_PROMPTS,
  WORKSPACE_MODES,
} from "./constants/models";
import {
  loadConversations,
  loadPreferences,
  saveConversations,
  savePreferences,
} from "./lib/storage";
import {
  generateChatTitle,
  streamChatCompletion,
  synthesizeSpeech,
} from "./lib/api";
import { Sidebar } from "./components/Sidebar";
import { MessageItem } from "./components/MessageItem";
import { Composer } from "./components/Composer";
import { VoiceModeModal } from "./components/VoiceModeModal";
import { SettingsModal } from "./components/SettingsModal";

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [activeId, setActiveId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);

  const [selectedModel, setSelectedModel] = useState<ModelMode>(
    () => loadPreferences().defaultModelMode
  );
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceModeId>("general");
  const [isTemporaryChat, setIsTemporaryChat] = useState(false);

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [webSearch, setWebSearch] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);

  // Read aloud state
  const [ttsPlayingId, setTtsPlayingId] = useState<string | null>(null);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Ephemeral conversation state when chatting in Temporary mode
  const [temporaryConversation, setTemporaryConversation] = useState<Conversation | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const modelDropdownRef = useRef<HTMLDivElement | null>(null);

  // Apply theme class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", preferences.theme === "dark");
    savePreferences(preferences);
  }, [preferences]);

  // Persist non-temporary conversations
  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  // Close model dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const activeConversation = useMemo(() => {
    if (isTemporaryChat) return temporaryConversation;
    if (!activeId) return null;
    return conversations.find((c) => c.id === activeId) || null;
  }, [isTemporaryChat, temporaryConversation, activeId, conversations]);

  const activeMessages = activeConversation?.messages || [];

  // Auto-scroll on message updates
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? "auto" : "smooth" });
  }, [activeMessages.length, isStreaming, activeMessages[activeMessages.length - 1]?.content]);

  const stopAudioPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setTtsPlayingId(null);
  };

  const showError = (msg: string) => {
    setToastError(msg);
    setTimeout(() => {
      setToastError((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const handleNewChat = (temp = false) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    stopAudioPlayback();
    setAttachments([]);
    setInput("");
    if (temp) {
      setIsTemporaryChat(true);
      setTemporaryConversation(null);
      setActiveId(null);
    } else {
      setIsTemporaryChat(false);
      setTemporaryConversation(null);
      setActiveId(null);
    }
  };

  const handleToggleTemporary = () => {
    if (isTemporaryChat) {
      handleNewChat(false);
    } else {
      handleNewChat(true);
    }
  };

  const handleSelectConversation = (id: string) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    stopAudioPlayback();
    const found = conversations.find((c) => c.id === id);
    if (found) {
      setIsTemporaryChat(false);
      setTemporaryConversation(null);
      setActiveId(id);
      setSelectedModel(found.modelMode);
      setWorkspaceMode(found.workspaceMode);
    }
  };

  const updateConversationMessages = (
    convId: string,
    isTemp: boolean,
    updater: (msgs: ChatMessage[]) => ChatMessage[],
    newTitle?: string
  ) => {
    if (isTemp) {
      setTemporaryConversation((prev) => {
        if (!prev || prev.id !== convId) return prev;
        return {
          ...prev,
          title: newTitle ?? prev.title,
          updatedAt: Date.now(),
          messages: updater(prev.messages),
        };
      });
    } else {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                title: newTitle ?? c.title,
                updatedAt: Date.now(),
                messages: updater(c.messages),
              }
            : c
        )
      );
    }
  };

  const runAssistantStream = async (
    convId: string,
    isTemp: boolean,
    historyForRequest: ChatMessage[],
    assistantMessageId: string,
    modelToUse: ModelMode,
    searchEnabled: boolean,
    modeToUse: WorkspaceModeId
  ) => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    const modeObj = WORKSPACE_MODES.find((m) => m.id === modeToUse);

    try {
      await streamChatCompletion({
        messages: historyForRequest,
        modelMode: modelToUse,
        webSearch: searchEnabled,
        personaPrompt: modeObj?.systemPrompt,
        customAbout: preferences.customAbout,
        customStyle: preferences.customStyle,
        signal: controller.signal,
        onDelta: (delta) => {
          updateConversationMessages(convId, isTemp, (msgs) =>
            msgs.map((m) =>
              m.id === assistantMessageId ? { ...m, content: m.content + delta } : m
            )
          );
        },
        onSources: (sources) => {
          updateConversationMessages(convId, isTemp, (msgs) =>
            msgs.map((m) => (m.id === assistantMessageId ? { ...m, sources } : m))
          );
        },
      });
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        const message =
          err instanceof Error ? err.message : "Failed to generate a response.";
        updateConversationMessages(convId, isTemp, (msgs) =>
          msgs.map((m) =>
            m.id === assistantMessageId ? { ...m, error: message } : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const handleSend = async (
    overridePrompt?: string,
    overrideSearch?: boolean,
    overrideModel?: ModelMode
  ) => {
    const textToSend = (overridePrompt !== undefined ? overridePrompt : input).trim();
    const attachedFiles = overridePrompt !== undefined ? [] : attachments;
    const useSearch = overrideSearch !== undefined ? overrideSearch : webSearch;
    const useModel = overrideModel !== undefined ? overrideModel : selectedModel;

    if (!textToSend && attachedFiles.length === 0) return;
    if (isStreaming) return;

    stopAudioPlayback();

    const userMsg: ChatMessage = {
      id: createId("u"),
      role: "user",
      content: textToSend,
      createdAt: Date.now(),
      attachments: attachedFiles.length > 0 ? attachedFiles : undefined,
    };

    const assistantMsg: ChatMessage = {
      id: createId("a"),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      modelMode: useModel,
    };

    if (overridePrompt === undefined) {
      setInput("");
      setAttachments([]);
    }

    let targetConvId: string;
    let isFirstTurn = false;
    let historyForRequest: ChatMessage[];

    if (activeConversation) {
      targetConvId = activeConversation.id;
      historyForRequest = [...activeConversation.messages, userMsg];
      updateConversationMessages(targetConvId, isTemporaryChat, (msgs) => [
        ...msgs,
        userMsg,
        assistantMsg,
      ]);
    } else {
      isFirstTurn = true;
      targetConvId = createId("conv");
      const initialTitle = textToSend.slice(0, 42) || "New chat";
      const newConv: Conversation = {
        id: targetConvId,
        title: initialTitle,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelMode: useModel,
        workspaceMode,
        isTemporary: isTemporaryChat,
        messages: [userMsg, assistantMsg],
      };

      historyForRequest = [userMsg];

      if (isTemporaryChat) {
        setTemporaryConversation(newConv);
      } else {
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(targetConvId);
      }
    }

    // Generate concise title asynchronously for saved chats
    if (isFirstTurn && !isTemporaryChat && textToSend) {
      void generateChatTitle(textToSend).then((title) => {
        setConversations((prev) =>
          prev.map((c) => (c.id === targetConvId ? { ...c, title } : c))
        );
      });
    }

    await runAssistantStream(
      targetConvId,
      isTemporaryChat,
      historyForRequest,
      assistantMsg.id,
      useModel,
      useSearch,
      workspaceMode
    );
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
  };

  const handleRegenerate = async () => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    // Find last user message
    let lastUserIndex = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;

    stopAudioPlayback();
    const truncated = msgs.slice(0, lastUserIndex + 1);
    const assistantMsg: ChatMessage = {
      id: createId("a"),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      modelMode: selectedModel,
    };

    updateConversationMessages(activeConversation.id, isTemporaryChat, () => [
      ...truncated,
      assistantMsg,
    ]);

    await runAssistantStream(
      activeConversation.id,
      isTemporaryChat,
      truncated,
      assistantMsg.id,
      selectedModel,
      webSearch,
      workspaceMode
    );
  };

  const handleEditUserMessage = async (messageId: string, newContent: string) => {
    if (!activeConversation || isStreaming) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
    if (idx === -1) return;

    stopAudioPlayback();
    const updatedUser: ChatMessage = {
      ...activeConversation.messages[idx],
      content: newContent,
    };
    const truncated = [...activeConversation.messages.slice(0, idx), updatedUser];
    const assistantMsg: ChatMessage = {
      id: createId("a"),
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      modelMode: selectedModel,
    };

    updateConversationMessages(activeConversation.id, isTemporaryChat, () => [
      ...truncated,
      assistantMsg,
    ]);

    await runAssistantStream(
      activeConversation.id,
      isTemporaryChat,
      truncated,
      assistantMsg.id,
      selectedModel,
      webSearch,
      workspaceMode
    );
  };

  const handleReadAloud = async (message: ChatMessage) => {
    if (ttsPlayingId === message.id) {
      stopAudioPlayback();
      return;
    }

    stopAudioPlayback();
    setTtsLoadingId(message.id);

    try {
      const res = await synthesizeSpeech(message.content, preferences.voiceName);
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      setTtsPlayingId(message.id);
      audio.onended = () => {
        setTtsPlayingId(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setTtsPlayingId(null);
        audioRef.current = null;
      };
      await audio.play();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Could not play speech audio.");
    } finally {
      setTtsLoadingId(null);
    }
  };

  const handleAppendVoiceTurn = (userText: string, assistantText: string) => {
    const userMsg: ChatMessage = {
      id: createId("u"),
      role: "user",
      content: userText,
      createdAt: Date.now(),
    };
    const assistantMsg: ChatMessage = {
      id: createId("a"),
      role: "assistant",
      content: assistantText,
      createdAt: Date.now(),
      modelMode: "fast",
    };

    if (activeConversation) {
      updateConversationMessages(activeConversation.id, isTemporaryChat, (msgs) => [
        ...msgs,
        userMsg,
        assistantMsg,
      ]);
    } else {
      const newId = createId("conv");
      const newConv: Conversation = {
        id: newId,
        title: userText.slice(0, 42) || "Voice conversation",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelMode: selectedModel,
        workspaceMode,
        isTemporary: isTemporaryChat,
        messages: [userMsg, assistantMsg],
      };

      if (isTemporaryChat) {
        setTemporaryConversation(newConv);
      } else {
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newId);
      }
    }
  };

  const currentModelOption =
    MODEL_OPTIONS.find((m) => m.id === selectedModel) || MODEL_OPTIONS[0];
  const currentWorkspaceOption =
    WORKSPACE_MODES.find((w) => w.id === workspaceMode) || WORKSPACE_MODES[0];

  const lastAssistantId = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].role === "assistant") return activeMessages[i].id;
    }
    return null;
  }, [activeMessages]);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        isMobileOpen={mobileMenuOpen}
        conversations={conversations}
        activeId={activeId}
        workspaceMode={workspaceMode}
        theme={preferences.theme}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onToggleDesktop={() => setSidebarOpen(false)}
        onNewChat={() => handleNewChat(false)}
        onSelectConversation={handleSelectConversation}
        onRenameConversation={(id, title) =>
          setConversations((prev) =>
            prev.map((c) => (c.id === id ? { ...c, title } : c))
          )
        }
        onDeleteConversation={(id) => {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeId === id) {
            setActiveId(null);
          }
        }}
        onChangeWorkspaceMode={(mode) => setWorkspaceMode(mode)}
        onToggleTheme={() =>
          setPreferences((prev) => ({
            ...prev,
            theme: prev.theme === "dark" ? "light" : "dark",
          }))
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Main Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-100 bg-white/90 px-3 sm:px-5 backdrop-blur-md dark:border-zinc-900 dark:bg-zinc-950/90">
          <div className="flex items-center gap-1.5">
            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop Sidebar Open Trigger */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden lg:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                aria-label="Open sidebar"
              >
                <PanelLeftOpen className="h-5 w-5" />
              </button>
            )}

            {/* Mobile New Chat Shortcut */}
            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => handleNewChat(false)}
                className="hidden lg:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
                aria-label="New chat"
              >
                <SquarePen className="h-5 w-5" />
              </button>
            )}

            {/* Model Selector Dropdown */}
            <div className="relative" ref={modelDropdownRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold tracking-tight text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-900 whitespace-nowrap"
              >
                <span>{currentModelOption.shortLabel}</span>
                <ChevronDown className="h-4 w-4 text-zinc-400" />
              </button>

              {modelMenuOpen && (
                <div className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
                  {MODEL_OPTIONS.map((opt) => {
                    const selected = opt.id === selectedModel;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedModel(opt.id);
                          setModelMenuOpen(false);
                        }}
                        className="flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <div>
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {opt.label}
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {opt.description}
                          </div>
                        </div>
                        {selected && (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-zinc-900 dark:text-zinc-100" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {workspaceMode !== "general" && (
              <span className="hidden sm:inline text-xs font-medium text-zinc-500 dark:text-zinc-400 mr-2">
                {currentWorkspaceOption.label}
              </span>
            )}

            <button
              type="button"
              onClick={handleToggleTemporary}
              aria-pressed={isTemporaryChat}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isTemporaryChat
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              }`}
              title="Temporary chat is not saved to your history"
            >
              <EyeOff className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Temporary</span>
            </button>

            <button
              type="button"
              onClick={() => handleNewChat(false)}
              className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100"
              aria-label="New chat"
            >
              <SquarePen className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Error Banner */}
        {toastError && (
          <div className="mx-auto mt-2 flex w-full max-w-2xl items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
            <span>{toastError}</span>
            <button
              type="button"
              onClick={() => setToastError(null)}
              className="rounded-md p-1 hover:bg-red-100 dark:hover:bg-red-900/50"
              aria-label="Dismiss error"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Chat Thread or Empty Welcome State */}
        <main className="flex-1 overflow-y-auto">
          {activeMessages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center px-4 py-8">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <circle cx="12" cy="12" r="7.5" />
                  <path d="M12 4.5v15M4.5 12h15" strokeLinecap="round" opacity="0.35" />
                </svg>
              </div>

              <h1 className="text-center text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
                {isTemporaryChat ? "Temporary chat" : "What can I help with?"}
              </h1>

              <p className="mt-2 max-w-md text-center text-sm text-zinc-500 dark:text-zinc-400">
                {isTemporaryChat
                  ? "This conversation won't appear in your sidebar history or be saved to this browser."
                  : currentWorkspaceOption.description}
              </p>

              {/* Starter Prompt Cards */}
              <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => {
                      if (item.enableSearch) setWebSearch(true);
                      if (item.modelMode) setSelectedModel(item.modelMode);
                      void handleSend(item.prompt, item.enableSearch, item.modelMode);
                    }}
                    className="flex flex-col items-start gap-1 rounded-2xl border border-zinc-200 bg-white p-4 text-left transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
                  >
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {item.title}
                    </span>
                    <span className="line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                      {item.prompt}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:py-8">
              {activeMessages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  isStreaming={isStreaming && msg.id === lastAssistantId}
                  isLastAssistant={msg.id === lastAssistantId}
                  ttsPlayingId={ttsPlayingId}
                  ttsLoadingId={ttsLoadingId}
                  onCopy={(text) => void navigator.clipboard.writeText(text)}
                  onReadAloud={(m) => void handleReadAloud(m)}
                  onRegenerate={() => void handleRegenerate()}
                  onEditUserMessage={(id, content) =>
                    void handleEditUserMessage(id, content)
                  }
                />
              ))}
              <div ref={messagesEndRef} className="h-2" />
            </div>
          )}
        </main>

        {/* Bottom Composer */}
        <Composer
          input={input}
          attachments={attachments}
          webSearch={webSearch}
          deepReason={selectedModel === "deep"}
          isStreaming={isStreaming}
          onChangeInput={setInput}
          onAddAttachments={(files) => setAttachments((prev) => [...prev, ...files])}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          onToggleWebSearch={() => setWebSearch((v) => !v)}
          onToggleDeepReason={() =>
            setSelectedModel((curr) => (curr === "deep" ? "fast" : "deep"))
          }
          onSend={() => void handleSend()}
          onStop={handleStopStreaming}
          onOpenVoiceMode={() => setVoiceModeOpen(true)}
          onNotifyError={showError}
        />
      </div>

      {/* Voice Mode Overlay */}
      <VoiceModeModal
        isOpen={voiceModeOpen}
        voiceName={preferences.voiceName}
        customAbout={preferences.customAbout}
        customStyle={preferences.customStyle}
        existingMessages={activeMessages}
        onClose={() => setVoiceModeOpen(false)}
        onAppendTurn={handleAppendVoiceTurn}
      />

      {/* Settings & Personalization Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        preferences={preferences}
        onClose={() => setSettingsOpen(false)}
        onSavePreferences={(next) => {
          setPreferences(next);
          setSelectedModel(next.defaultModelMode);
        }}
        onClearAllConversations={() => {
          setConversations([]);
          setActiveId(null);
          setTemporaryConversation(null);
        }}
      />
    </div>
  );
}
