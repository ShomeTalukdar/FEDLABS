"use client";

import {
  ArrowUpRight,
  CaretDown,
  ChartBar,
  ChatCircleDots,
  Check,
  MagnifyingGlass,
  NotePencil,
  PlayCircle,
  PlugsConnected,
  ShieldCheck,
  UsersThree,
  type Icon,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { UnifyLogo } from "@/components/brand/UnifyLogo";
import type { ChatThread, UnifyWorkspaceView } from "@/types";

const WORKSPACE_VIEW_META: Record<
  UnifyWorkspaceView,
  { label: string; icon: Icon }
> = {
  chat: { label: "Chat", icon: ChatCircleDots },
  approvals: { label: "Approvals", icon: ShieldCheck },
  channels: { label: "Channels", icon: PlugsConnected },
  accounts: { label: "Accounts", icon: UsersThree },
  runs: { label: "Runs", icon: PlayCircle },
};

const DEMO_WORKSPACES = [
  { name: "Acme Startup", detail: "Founder workspace · 4 accounts" },
  { name: "FED Labs Demo", detail: "Launch preview · 2 agents" },
];

type ChatSidebarProps = {
  sidebarOpen: boolean;
  mobileOpen?: boolean;
  drawerMode?: "fixed" | "contained";
  activeThreadId: string;
  threads: ChatThread[];
  view: UnifyWorkspaceView;
  onNewChat: () => void;
  onSelectThread: (threadId: string) => void;
  workspaceViews?: UnifyWorkspaceView[];
  onSelectView?: (view: UnifyWorkspaceView) => void;
  pendingApprovalsCount?: number;
  activeWorkspaceName?: string;
  onSelectWorkspaceName?: (name: string) => void;
  showAnalyticsLink?: boolean;
  preventLenisScroll?: boolean;
};

export function ChatSidebar({
  sidebarOpen,
  mobileOpen,
  drawerMode = "fixed",
  activeThreadId,
  threads,
  view,
  onNewChat,
  onSelectThread,
  workspaceViews,
  onSelectView,
  pendingApprovalsCount = 0,
  activeWorkspaceName: controlledWorkspaceName,
  onSelectWorkspaceName,
  showAnalyticsLink,
  preventLenisScroll = true,
}: ChatSidebarProps) {
  const prefersReducedMotion = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState("");
  const [internalWorkspaceName, setInternalWorkspaceName] = useState("Acme Startup");
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const workspaceMenuRef = useRef<HTMLDivElement>(null);

  const activeWorkspaceName = controlledWorkspaceName ?? internalWorkspaceName;
  const shouldShowAnalytics = showAnalyticsLink ?? !workspaceViews;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredThreads = useMemo(() => {
    if (!normalizedQuery) return threads;

    return threads.filter((thread) =>
      `${thread.title} ${thread.preview}`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, threads]);

  useEffect(() => {
    if (!workspaceMenuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        workspaceMenuRef.current &&
        !workspaceMenuRef.current.contains(event.target as Node)
      ) {
        setWorkspaceMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setWorkspaceMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [workspaceMenuOpen]);

  const usesDrawer = mobileOpen !== undefined;

  const asideLayoutClass = usesDrawer
    ? drawerMode === "contained"
      ? `absolute inset-y-0 left-0 z-30 flex h-full w-[256px] shrink-0 flex-col border-r transition-all duration-200 sm:static sm:z-auto ${
          mobileOpen
            ? "visible translate-x-0 shadow-2xl shadow-black/80"
            : "invisible pointer-events-none -translate-x-full sm:visible sm:pointer-events-auto sm:translate-x-0"
        } ${
          sidebarOpen
            ? "sm:w-[256px] sm:border-r"
            : "sm:w-0 sm:overflow-hidden sm:border-r-0"
        }`
      : `fixed inset-y-0 left-0 z-40 flex h-full w-[260px] shrink-0 flex-col border-r transition-all duration-200 md:static md:z-auto ${
          mobileOpen
            ? "visible translate-x-0 shadow-2xl shadow-black/80"
            : "invisible pointer-events-none -translate-x-full md:visible md:pointer-events-auto md:translate-x-0"
        } ${
          sidebarOpen
            ? "md:w-[260px] md:border-r"
            : "md:w-0 md:overflow-hidden md:border-r-0"
        }`
    : `flex shrink-0 flex-col transition-[width] duration-200 ${
        sidebarOpen
          ? "absolute bottom-0 left-0 top-14 z-30 w-[256px] border-r shadow-2xl shadow-black/80 sm:static sm:top-auto sm:bottom-auto sm:left-auto sm:z-auto sm:shadow-none"
          : "w-0 overflow-hidden border-r-0"
      }`;

  const handleChooseWorkspace = (name: string) => {
    if (onSelectWorkspaceName) {
      onSelectWorkspaceName(name);
    } else {
      setInternalWorkspaceName(name);
    }
    setWorkspaceMenuOpen(false);
  };

  return (
    <aside className={`unify-sidebar ${asideLayoutClass}`}>
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-white/[0.07] px-3.5">
        <UnifyLogo size={24} showWordmark className="min-w-0 flex-1" />
      </div>

      <div className="space-y-1.5 px-2.5 py-2.5">
        <button
          type="button"
          onClick={onNewChat}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-sm font-medium text-[#f5f5f4] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08]"
        >
          <NotePencil weight="regular" size={16} className="text-[#a1a1aa]" />
          New chat
        </button>

        {shouldShowAnalytics && (
          <Link
            href="/analytics"
            className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#a1a1aa] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4]"
          >
            <ChartBar weight="duotone" size={16} className="text-[#ffae43]" />
            Analytics
          </Link>
        )}

        <label className="flex min-h-[38px] w-full items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-sm text-[#a1a1aa] transition-colors focus-within:border-[#ff8a00]/55 focus-within:bg-white/[0.04] focus-within:text-[#f5f5f4] focus-within:ring-2 focus-within:ring-[#ff8a00]/40">
          <MagnifyingGlass
            weight="regular"
            size={15}
            className="shrink-0 text-[#8b8b94]"
          />
          <span className="sr-only">Search chats</span>
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search chats"
            className="min-w-0 flex-1 bg-transparent text-sm text-[#f5f5f4] placeholder:text-[#8b8b94] focus:outline-none"
          />
        </label>
      </div>

      <div
        className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3"
        data-lenis-prevent={preventLenisScroll ? "" : undefined}
      >
        {workspaceViews && workspaceViews.length > 0 && onSelectView && (
          <div className="mb-3.5">
            <p className="px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#8b8b94]">
              Workspace
            </p>
            <ul className="space-y-0.5" role="navigation" aria-label="Workspace views">
              {workspaceViews.map((itemId) => {
                const meta = WORKSPACE_VIEW_META[itemId];
                const Icon = meta.icon;
                const isActive = view === itemId;
                const showBadge =
                  itemId === "approvals" && pendingApprovalsCount > 0;

                return (
                  <li key={itemId}>
                    <button
                      type="button"
                      onClick={() => onSelectView(itemId)}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex min-h-[38px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                        isActive
                          ? "text-[#f5f5f4]"
                          : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="unify-sidebar-indicator"
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 460, damping: 36 }
                          }
                          className="pointer-events-none absolute inset-0 rounded-lg border border-white/[0.08] bg-white/[0.08] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                        />
                      )}
                      <Icon
                        weight={isActive ? "fill" : "regular"}
                        size={16}
                        className={`relative z-10 shrink-0 ${
                          isActive ? "text-[#ff8a00]" : "text-[#8b8b94]"
                        }`}
                      />
                      <span className="relative z-10 flex-1 truncate">
                        {meta.label}
                      </span>
                      {showBadge && (
                        <span
                          aria-label={`${pendingApprovalsCount} pending approvals`}
                          className="relative z-10 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border border-[#ff6200]/40 bg-[#ff6200]/15 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-[#ffae43]"
                        >
                          {pendingApprovalsCount}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 border-t border-white/[0.07]" />
          </div>
        )}

        <p className="px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#8b8b94]">
          Recent chats
        </p>
        {filteredThreads.length > 0 ? (
          <ul className="space-y-1">
            {filteredThreads.map((thread) => {
              const isActive = view === "chat" && activeThreadId === thread.id;
              return (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => onSelectThread(thread.id)}
                    className={`relative w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      isActive
                        ? "unify-nav-active border-white/[0.08] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                        : "border-transparent text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
                    }`}
                  >
                    <span className="block truncate font-medium">
                      {thread.title}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[#8b8b94]">
                      {thread.preview}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg px-3 py-3 text-sm text-[#8b8b94]">
            No chats found.
          </p>
        )}
      </div>

      {/* Interactive workspace switcher popover */}
      <div
        ref={workspaceMenuRef}
        className="relative border-t border-white/[0.07] p-2.5"
      >
        {workspaceMenuOpen && (
          <div
            role="menu"
            aria-label="Switch workspace"
            className="absolute bottom-full left-2.5 right-2.5 z-40 mb-2 rounded-xl border border-white/[0.1] bg-[#17171a] p-1.5 shadow-2xl shadow-black/80"
          >
            <p className="px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#8b8b94]">
              Workspaces
            </p>
            {DEMO_WORKSPACES.map((ws) => {
              const selected = ws.name === activeWorkspaceName;
              return (
                <button
                  key={ws.name}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => handleChooseWorkspace(ws.name)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? "bg-white/[0.08] text-[#f5f5f4]"
                      : "text-[#a1a1aa] hover:bg-white/[0.05] hover:text-[#f5f5f4]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">
                      {ws.name}
                    </span>
                    <span className="block truncate text-[10.5px] text-[#8b8b94]">
                      {ws.detail}
                    </span>
                  </span>
                  {selected && (
                    <Check
                      weight="bold"
                      size={13}
                      className="shrink-0 text-[#ff8a00]"
                    />
                  )}
                </button>
              );
            })}
            <div className="my-1 border-t border-white/[0.08]" />
            <Link
              href="/dashboard"
              onClick={() => setWorkspaceMenuOpen(false)}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-[#ffae43] transition-colors hover:bg-white/[0.05]"
            >
              <span>Open full dashboard</span>
              <ArrowUpRight weight="bold" size={13} />
            </Link>
          </div>
        )}

        <button
          type="button"
          onClick={() => setWorkspaceMenuOpen((open) => !open)}
          aria-expanded={workspaceMenuOpen}
          aria-haspopup="menu"
          className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-[#a1a1aa] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4]"
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[#ff6200]/30 bg-[#ff6200]/15 font-mono text-[10px] font-semibold text-[#ffae43]">
              {activeWorkspaceName.charAt(0).toUpperCase()}
            </span>
            <span className="truncate font-medium text-[#e4e4e7]">
              {activeWorkspaceName}
            </span>
          </span>
          <CaretDown
            weight="bold"
            size={13}
            className={`shrink-0 text-[#8b8b94] transition-transform duration-150 ${
              workspaceMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>
      </div>
    </aside>
  );
}
