"use client";

import {
  Check,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  Trash,
  X,
} from "@phosphor-icons/react";
import { useMemo, useState } from "react";

import type { UnifyThreadSummary } from "./types";

interface UnifyChatRailSlotProps {
  threads: UnifyThreadSummary[];
  loading: boolean;
  activeThreadId: string | null;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, title: string) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onCloseMobile: () => void;
}

/**
 * Chat-mode rail body rendered inside UnifyShell.
 * Contains ONLY + New chat, thread search, and persistent threads (no duplicate
 * workspace links — those live cleanly in Workspace mode and the rail footer).
 */
export function UnifyChatRailSlot({
  threads,
  loading,
  activeThreadId,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onCloseMobile,
}: UnifyChatRailSlotProps) {
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter((t) =>
      `${t.title} ${t.lastMessagePreview ?? ""}`.toLowerCase().includes(q)
    );
  }, [query, threads]);

  const startRename = (thread: UnifyThreadSummary) => {
    setEditingId(thread.id);
    setDraftTitle(thread.title);
  };

  const commitRename = async (threadId: string) => {
    const next = draftTitle.trim();
    if (!next) {
      setEditingId(null);
      return;
    }
    setBusyId(threadId);
    try {
      await onRenameThread(threadId, next);
    } finally {
      setBusyId(null);
      setEditingId(null);
    }
  };

  const handleDelete = async (threadId: string) => {
    setBusyId(threadId);
    try {
      await onDeleteThread(threadId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex min-h-[36px] w-full items-center gap-2 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-[#f5f5f4] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
        >
          <NotePencil weight="regular" size={14} className="text-[#a1a1aa]" />
          <span>New chat</span>
        </button>

        <label className="flex min-h-[34px] w-full items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-[#a1a1aa] transition-colors focus-within:border-white/[0.16] focus-within:bg-white/[0.04]">
          <MagnifyingGlass
            weight="regular"
            size={13}
            className="shrink-0 text-[#71717a]"
          />
          <span className="sr-only">Search chats</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#f5f5f4] placeholder:text-[#71717a] focus:outline-none"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pt-1" data-lenis-prevent>
        {loading && threads.length === 0 ? (
          <div className="space-y-1.5 py-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-10 rounded-lg border border-white/[0.05] bg-white/[0.02]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-2 py-3 text-xs text-[#71717a]">
            {threads.length === 0
              ? "Your conversations will appear here."
              : "No matching chats."}
          </p>
        ) : (
          <ul className="space-y-0.5">
            {filtered.map((thread) => {
              const isActive = thread.id === activeThreadId;
              const isEditing = editingId === thread.id;
              const isBusy = busyId === thread.id;

              return (
                <li key={thread.id} className="group relative">
                  {isEditing ? (
                    <div className="flex items-center gap-1 rounded-lg border border-[#ff8a00]/45 bg-[#111114] px-2 py-1.5">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void commitRename(thread.id);
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                          }
                        }}
                        autoFocus
                        className="min-w-0 flex-1 bg-transparent text-xs text-[#f5f5f4] focus:outline-none"
                        aria-label="Rename chat"
                      />
                      <button
                        type="button"
                        onClick={() => void commitRename(thread.id)}
                        disabled={isBusy}
                        aria-label="Save chat name"
                        className="rounded p-1 text-emerald-400 hover:bg-white/[0.06]"
                      >
                        <Check weight="bold" size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="rounded p-1 text-[#8b8b94] hover:bg-white/[0.06]"
                      >
                        <X weight="bold" size={12} />
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`relative flex items-center rounded-lg transition-colors ${
                        isActive
                          ? "bg-white/[0.07] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                          : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectThread(thread.id);
                          onCloseMobile();
                        }}
                        className="min-w-0 flex-1 px-3 py-2 text-left"
                      >
                        <span className="block truncate text-xs font-medium">
                          {thread.title}
                        </span>
                        {thread.lastMessagePreview && (
                          <span className="mt-0.5 block truncate text-[11px] text-[#71717a]">
                            {thread.lastMessagePreview}
                          </span>
                        )}
                      </button>

                      <div className="mr-1.5 flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startRename(thread);
                          }}
                          disabled={isBusy}
                          aria-label={`Rename ${thread.title}`}
                          className="rounded p-1 text-[#8b8b94] hover:bg-white/[0.08] hover:text-[#f5f5f4]"
                        >
                          <PencilSimple weight="regular" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDelete(thread.id);
                          }}
                          disabled={isBusy}
                          aria-label={`Delete ${thread.title}`}
                          className="rounded p-1 text-[#8b8b94] hover:bg-rose-500/15 hover:text-rose-300"
                        >
                          <Trash weight="regular" size={12} />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
