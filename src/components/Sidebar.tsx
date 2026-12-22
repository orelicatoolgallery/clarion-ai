import React, { useMemo, useState } from "react";
import {
  Check,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Pencil,
  Search,
  Settings,
  SquarePen,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import type { Conversation, WorkspaceModeId } from "../types/chat";
import { WORKSPACE_MODES } from "../constants/models";

interface SidebarProps {
  isOpen: boolean;
  isMobileOpen: boolean;
  conversations: Conversation[];
  activeId: string | null;
  workspaceMode: WorkspaceModeId;
  theme: "light" | "dark";
  onCloseMobile: () => void;
  onToggleDesktop: () => void;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onChangeWorkspaceMode: (mode: WorkspaceModeId) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

function groupConversationsByDate(items: Conversation[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfLast7Days = startOfToday - 7 * 86_400_000;

  const groups: Array<{ label: string; items: Conversation[] }> = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Previous 7 Days", items: [] },
    { label: "Older", items: [] },
  ];

  for (const conv of items) {
    if (conv.updatedAt >= startOfToday) {
      groups[0].items.push(conv);
    } else if (conv.updatedAt >= startOfYesterday) {
      groups[1].items.push(conv);
    } else if (conv.updatedAt >= startOfLast7Days) {
      groups[2].items.push(conv);
    } else {
      groups[3].items.push(conv);
    }
  }

  return groups.filter((g) => g.items.length > 0);
}

export const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  isMobileOpen,
  conversations,
  activeId,
  workspaceMode,
  theme,
  onCloseMobile,
  onToggleDesktop,
  onNewChat,
  onSelectConversation,
  onRenameConversation,
  onDeleteConversation,
  onChangeWorkspaceMode,
  onToggleTheme,
  onOpenSettings,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const grouped = useMemo(
    () => groupConversationsByDate(filteredConversations),
    [filteredConversations]
  );

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const sidebarContent = (
    <div className="flex h-full w-[268px] flex-col bg-zinc-50 text-zinc-900 border-r border-zinc-200 dark:bg-zinc-900 dark:text-zinc-100 dark:border-zinc-800">
      {/* Top Row */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex flex-1 items-center gap-2.5 rounded-xl px-3 min-h-[44px] text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-200/70 dark:text-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
        >
          <SquarePen className="h-4 w-4 shrink-0" />
          <span>New chat</span>
        </button>

        <button
          type="button"
          onClick={onToggleDesktop}
          className="hidden lg:inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          aria-label="Close sidebar"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          aria-label="Close menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Search */}
      <div className="px-3 pb-2.5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats"
            className="h-9 w-full rounded-xl border border-zinc-200 bg-white pl-8.5 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
          />
        </div>
      </div>

      {/* Assistant Modes */}
      <div className="px-3 pb-3 border-b border-zinc-200/80 dark:border-zinc-800/80">
        <p className="px-2 pb-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Modes
        </p>
        <div className="grid grid-cols-2 gap-1">
          {WORKSPACE_MODES.map((mode) => {
            const active = workspaceMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onChangeWorkspaceMode(mode.id)}
                className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors truncate ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                    : "text-zinc-600 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                }`}
                title={mode.description}
              >
                {mode.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversations List */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5">
        {grouped.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-zinc-400 dark:text-zinc-500">
            {searchQuery.trim()
              ? "No matching conversations"
              : "Your conversations will appear here"}
          </div>
        ) : (
          <div className="space-y-4">
            {grouped.map((group) => (
              <div key={group.label}>
                <div className="px-2.5 pb-1 text-xs font-medium text-zinc-400 dark:text-zinc-500">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((conv) => {
                    const isActive = conv.id === activeId;
                    const isEditing = editingId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        className={`group relative flex items-center rounded-xl transition-colors ${
                          isActive
                            ? "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50"
                            : "text-zinc-700 hover:bg-zinc-200/50 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex w-full items-center gap-1 px-2 py-1.5">
                            <input
                              type="text"
                              value={draftTitle}
                              onChange={(e) => setDraftTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitRename(conv.id);
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              onBlur={() => commitRename(conv.id)}
                              autoFocus
                              className="h-7 flex-1 rounded-md border border-zinc-300 bg-white px-2 text-xs text-zinc-900 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              onClick={() => commitRename(conv.id)}
                              className="p-1 text-zinc-600 hover:text-zinc-900 dark:text-zinc-300"
                              aria-label="Save title"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectConversation(conv.id);
                                onCloseMobile();
                              }}
                              className="flex min-h-[40px] flex-1 items-center gap-2.5 overflow-hidden px-2.5 py-2 text-left text-[13px]"
                            >
                              <MessageSquare className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                              <span className="truncate">{conv.title}</span>
                            </button>

                            <div className="flex items-center pr-1.5 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 transition-opacity">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingId(conv.id);
                                  setDraftTitle(conv.title);
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-300/60 hover:text-zinc-900 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                                aria-label="Rename chat"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteConversation(conv.id);
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-950/60 dark:hover:text-red-400"
                                aria-label="Delete chat"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Settings & Theme */}
      <div className="border-t border-zinc-200 p-2.5 dark:border-zinc-800">
        <div className="flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex flex-1 items-center gap-2.5 rounded-xl px-2.5 min-h-[44px] text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 whitespace-nowrap"
          >
            <Settings className="h-4 w-4 shrink-0" />
            <span>Custom instructions</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-zinc-600 transition-colors hover:bg-zinc-200/70 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out overflow-hidden ${
          isOpen ? "w-[268px]" : "w-0"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
