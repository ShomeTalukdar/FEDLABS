"use client";

import {
  ArrowLeft,
  ChartBar,
  Check,
  Flame,
  Gear,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  PlugsConnected,
  SquaresFour,
  Trash,
  X,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { UnifyLogo } from "@/components/brand/UnifyLogo";

import type { UnifyThreadSummary } from "./types";

interface UnifyThreadSidebarProps {
  sidebarOpen: boolean;
  mobileOpen: boolean;
  threads: UnifyThreadSummary[];
  loading: boolean;
  activeThreadId: string | null;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, title: string) => Promise<void>;
  onDeleteThread: (threadId: string) => Promise<void>;
  onCloseMobile: () => void;
}

const WORKSPACE_LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: SquaresFour },
  { href: "/dashboard/trends", label: "Trends", icon: Flame },
  { href: "/dashboard/analytics", label: "Analytics", icon: ChartBar },
  { href: "/dashboard/connections", label: "Connections", icon: PlugsConnected },
  { href: "/dashboard/settings", label: "Settings", icon: Gear },
] as const;

export function UnifyThreadSidebar({
  sidebarOpen,
  mobileOpen,
  threads,
  loading,
  activeThreadId,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onDeleteThread,
  onCloseMobile,
}: UnifyThreadSidebarProps) {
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
    <aside
      aria-label="Unify threads sidebar"
      className={`fixed inset-y-0 left-0 z-40 flex h-full w-[268px] shrink-0 flex-col border-r border-white/[0.08] bg-[#070709] transition-all duration-200 md:static md:z-auto ${
        mobileOpen
          ? "visible translate-x-0 shadow-2xl shadow-black/80"
          : "invisible pointer-events-none -translate-x-full md:visible md:pointer-events-auto md:translate-x-0"
      } ${
        sidebarOpen
          ? "md:w-[268px] md:border-r"
          : "md:w-0 md:overflow-hidden md:border-r-0"
      }`}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-3.5">
        <Link
          href="/"
          className="group flex min-w-0 items-center gap-2 rounded-lg py-1 transition-opacity hover:opacity-90"
          title="Back to FED Labs"
        >
          <UnifyLogo size={22} showWordmark />
        </Link>
        <Link
          href="/"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8b8b94] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4]"
          aria-label="Back to homepage"
          title="Back to homepage"
        >
          <ArrowLeft weight="regular" size={15} />
        </Link>
      </div>

      <div className="space-y-1.5 px-2.5 py-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#f5f5f4] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
        >
          <NotePencil weight="regular" size={15} className="text-[#a1a1aa]" />
          <span>New thread</span>
        </button>

        <label className="flex min-h-[36px] w-full items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-xs text-[#a1a1aa] transition-colors focus-within:border-[#ff8a00]/45 focus-within:bg-white/[0.04]">
          <MagnifyingGlass
            weight="regular"
            size={14}
            className="shrink-0 text-[#71717a]"
          />
          <span className="sr-only">Search threads</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search threads"
            className="min-w-0 flex-1 bg-transparent text-xs text-[#f5f5f4] placeholder:text-[#71717a] focus:outline-none"
          />
        </label>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3"
        data-lenis-prevent
      >
        <p className="px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717a]">
          Threads
        </p>

        {loading && threads.length === 0 ? (
          <div className="space-y-1.5 px-2 py-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-11 rounded-lg border border-white/[0.05] bg-white/[0.02]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-[#71717a]">
            {threads.length === 0
              ? "Your conversations will persist here automatically."
              : "No matching threads."}
          </p>
        ) : (
          <ul className="space-y-1">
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
                        aria-label="Rename thread"
                      />
                      <button
                        type="button"
                        onClick={() => void commitRename(thread.id)}
                        disabled={isBusy}
                        aria-label="Save thread name"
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
                      className={`relative flex items-center rounded-lg border transition-colors ${
                        isActive
                          ? "border-white/[0.09] bg-white/[0.06] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                          : "border-transparent text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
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

      <nav
        aria-label="FED Labs dashboards"
        className="border-t border-white/[0.07] px-2.5 py-2.5"
      >
        <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#71717a]">
          FED Labs
        </p>
        <ul className="space-y-0.5">
          {WORKSPACE_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-[34px] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#a1a1aa] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4]"
                >
                  <Icon weight="regular" size={15} className="text-[#71717a]" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
