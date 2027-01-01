"use client";

import {
  ArrowRight,
  Check,
  CheckCircle,
  Circle,
  LinkedinLogo,
  Pause,
  Play,
  Plus,
  RedditLogo,
  ShieldCheck,
  SidebarSimple,
  XLogo,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { UnifyLogo } from "@/components/brand/UnifyLogo";
import {
  chatSeedMessages,
  chatSuggestedPrompts,
  chatThreads,
  connectedAccounts as initialConnectedAccounts,
} from "@/lib/content";
import {
  INITIAL_DEMO_APPROVALS,
  INITIAL_DEMO_RUNS,
  routeDemoAgentPrompt,
  SAMPLE_ATTACHMENT_NAME,
} from "@/lib/unify-demo-router";
import type {
  BrandCheckpointKey,
  ChatMessage,
  ChatThread,
  ConnectedAccount,
  DemoAgentRun,
  DemoApprovalItem,
  DemoDraftAttachment,
  UnifyWorkspaceView,
} from "@/types";
import { ChatComposer } from "./ChatComposer";
import { ChatConversation } from "./ChatConversation";
import { ChatSidebar } from "./ChatSidebar";

type Channel = "reddit" | "x" | "linkedin";
type AgentFilter = "all" | "growth" | "launch" | "engage";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

const WORKSPACE_VIEWS: UnifyWorkspaceView[] = [
  "chat",
  "approvals",
  "channels",
  "accounts",
  "runs",
];

const VIEW_HEADERS: Record<UnifyWorkspaceView, string> = {
  chat: "Unify Chat",
  approvals: "Approvals",
  channels: "Channels",
  accounts: "Accounts",
  runs: "Active Runs",
};

const CHECKPOINT_META: {
  key: BrandCheckpointKey;
  label: string;
  hint: string;
}[] = [
  {
    key: "brandIdentity",
    label: "Brand identity",
    hint: "Matches founder-first positioning and accurate product scope",
  },
  {
    key: "communicationStyle",
    label: "Communication style",
    hint: "Practical, platform-native tone with zero hype filler",
  },
  {
    key: "marketingObjective",
    label: "Marketing objective",
    hint: "Clear takeaway with a natural hook for replies",
  },
];

const platformIcon = {
  reddit: RedditLogo,
  x: XLogo,
  linkedin: LinkedinLogo,
} as const;

const agentFilters: { id: AgentFilter; label: string }[] = [
  { id: "all", label: "All runs" },
  { id: "growth", label: "Growth agent" },
  { id: "launch", label: "Launch agent" },
  { id: "engage", label: "Engage agent" },
];

const runStatusStyle: Record<string, string> = {
  Running: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/25",
  Queued: "bg-[#ff6200]/15 text-[#ffae43] border border-[#ff6200]/30",
  Scheduled: "bg-white/[0.08] text-[#e4e4e7] border border-white/[0.1]",
  Draft: "bg-white/[0.05] text-[#a1a1aa] border border-white/[0.08]",
};

function PlatformIcon({ platform }: { platform: Channel }) {
  const Icon = platformIcon[platform];
  const color =
    platform === "reddit"
      ? "text-[#ff4500]"
      : platform === "linkedin"
        ? "text-[#38bdf8]"
        : "text-[#f5f5f4]";
  return <Icon weight="fill" size={16} className={`shrink-0 ${color}`} />;
}

function createMessageId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

const STARTER_THREAD_ID = "new-campaign";

function createInitialThreads(): ChatThread[] {
  return [
    {
      id: STARTER_THREAD_ID,
      title: "New campaign",
      preview: "Pick a prompt or brief your agent.",
      messages: chatSeedMessages,
    },
    ...chatThreads,
  ];
}

function createInitialThreadMessages(
  initialThreads: ChatThread[]
): Record<string, ChatMessage[]> {
  return Object.fromEntries(
    initialThreads.map((thread) => [thread.id, thread.messages])
  );
}

type UnifyAppProps = {
  className?: string;
  heightClassName?: string;
  embedded?: boolean;
};

export function UnifyApp({
  className = "",
  heightClassName = "h-[min(680px,78vh)]",
  embedded = false,
}: UnifyAppProps) {
  const prefersReducedMotion = useReducedMotion();
  const initialThreads = useMemo(() => createInitialThreads(), []);
  const [scrollInteractive, setScrollInteractive] = useState(false);

  const [view, setView] = useState<UnifyWorkspaceView>("chat");
  const [threads, setThreads] = useState<ChatThread[]>(initialThreads);
  const [activeThread, setActiveThread] = useState<string>(STARTER_THREAD_ID);
  const [messagesByThread, setMessagesByThread] = useState<
    Record<string, ChatMessage[]>
  >(() => createInitialThreadMessages(initialThreads));
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<string | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [activeTraceSteps, setActiveTraceSteps] = useState<string[] | null>(
    null
  );
  const [activeTraceIndex, setActiveTraceIndex] = useState(0);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [activeWorkspaceName, setActiveWorkspaceName] =
    useState("Acme Startup");

  // Playable Approvals, Channels/Accounts, and Runs state
  const [approvals, setApprovals] = useState<DemoApprovalItem[]>(
    INITIAL_DEMO_APPROVALS
  );
  const [selectedApprovalId, setSelectedApprovalId] = useState<string>(
    INITIAL_DEMO_APPROVALS[0].id
  );
  const [justApprovedId, setJustApprovedId] = useState<string | null>(null);

  const [channel, setChannel] = useState<Channel>("reddit");
  const [connectedChannels, setConnectedChannels] = useState<
    Record<Channel, boolean>
  >({
    reddit: true,
    x: true,
    linkedin: false,
  });
  const [accounts, setAccounts] = useState<ConnectedAccount[]>(
    initialConnectedAccounts
  );
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newAccountHandle, setNewAccountHandle] = useState("");

  const [agentFilter, setAgentFilter] = useState<AgentFilter>("all");
  const [runs, setRuns] = useState<DemoAgentRun[]>(INITIAL_DEMO_RUNS);
  const [pausedRunIds, setPausedRunIds] = useState<Set<string>>(new Set());

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const timersRef = useRef<number[]>([]);

  const messages = messagesByThread[activeThread] ?? chatSeedMessages;
  const hasUserMessages = messages.some((m) => m.role === "user");
  const showEmptyHero = view === "chat" && !hasUserMessages && !isThinking;

  const pendingApprovalsCount = useMemo(
    () => approvals.filter((item) => item.status === "pending").length,
    [approvals]
  );

  const approvedDraftIds = useMemo(
    () =>
      new Set(
        approvals
          .filter((item) => item.status === "approved")
          .map((item) => item.id)
      ),
    [approvals]
  );

  const selectedApproval =
    approvals.find((item) => item.id === selectedApprovalId) ?? approvals[0];

  const displayAccounts = useMemo(
    () => accounts.filter((a) => a.platform === channel),
    [accounts, channel]
  );

  const filteredRuns = useMemo(
    () =>
      agentFilter === "all"
        ? runs
        : runs.filter((run) => run.agent === agentFilter),
    [runs, agentFilter]
  );

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (view !== "chat") return;
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [messages, isThinking, activeTraceIndex, view, prefersReducedMotion]);

  const clearPendingTimers = () => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
  };

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isThinking) return;

    const threadId = activeThread;
    const attachedLabel = attachment;
    setView("chat");
    setMobileSidebarOpen(false);

    setMessagesByThread((prev) => ({
      ...prev,
      [threadId]: [
        ...(prev[threadId] ?? chatSeedMessages),
        {
          id: createMessageId("user"),
          role: "user",
          content: trimmed,
          attachmentLabel: attachedLabel ?? undefined,
        },
      ],
    }));

    // Update starter/new thread title cleanly from first user message
    setThreads((prev) =>
      prev.map((thread) =>
        thread.id === threadId &&
        (thread.title === "New campaign" || thread.title === "New chat")
          ? {
              ...thread,
              title:
                trimmed.length > 32 ? `${trimmed.slice(0, 30)}…` : trimmed,
              preview: trimmed,
            }
          : thread
      )
    );

    setInput("");
    setAttachment(null);

    const routed = routeDemoAgentPrompt(trimmed, attachedLabel);
    setIsThinking(true);
    setActiveTraceSteps(routed.traceSteps);
    setActiveTraceIndex(0);

    clearPendingTimers();
    const stepDelay = prefersReducedMotion ? 60 : 450;

    const t1 = window.setTimeout(() => setActiveTraceIndex(1), stepDelay);
    const t2 = window.setTimeout(() => setActiveTraceIndex(2), stepDelay * 2);
    const t3 = window.setTimeout(() => {
      setMessagesByThread((prev) => ({
        ...prev,
        [threadId]: [
          ...(prev[threadId] ?? chatSeedMessages),
          {
            id: createMessageId("assistant"),
            role: "assistant",
            content: routed.content,
            traceSteps: routed.traceSteps,
            draft: routed.draft,
          },
        ],
      }));
      setIsThinking(false);
      setActiveTraceSteps(null);
      setActiveTraceIndex(0);
    }, stepDelay * 3 + (prefersReducedMotion ? 40 : 120));

    timersRef.current = [t1, t2, t3];
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleToggleAttachment = () => {
    setAttachment((prev) => (prev ? null : SAMPLE_ATTACHMENT_NAME));
  };

  const handleOpenDraftInApprovals = (draft: DemoDraftAttachment) => {
    setApprovals((prev) => {
      if (prev.some((item) => item.id === draft.id)) {
        return prev;
      }
      const nextItem: DemoApprovalItem = {
        ...draft,
        status: "pending",
        checkpoints: {
          brandIdentity: true,
          communicationStyle: true,
          marketingObjective: true,
        },
      };
      return [nextItem, ...prev];
    });
    setSelectedApprovalId(draft.id);
    setJustApprovedId(null);
    setView("approvals");
    setMobileSidebarOpen(false);
  };

  const handleToggleCheckpoint = (
    draftId: string,
    key: BrandCheckpointKey
  ) => {
    setApprovals((prev) =>
      prev.map((item) =>
        item.id === draftId && item.status === "pending"
          ? {
              ...item,
              checkpoints: {
                ...item.checkpoints,
                [key]: !item.checkpoints[key],
              },
            }
          : item
      )
    );
  };

  const handleApproveDraft = (draft: DemoApprovalItem) => {
    if (draft.status === "approved") return;

    setApprovals((prev) =>
      prev.map((item) =>
        item.id === draft.id ? { ...item, status: "approved" } : item
      )
    );
    setJustApprovedId(draft.id);

    const platformLabel: DemoAgentRun["platform"] =
      draft.platform === "reddit"
        ? "Reddit"
        : draft.platform === "linkedin"
          ? "LinkedIn"
          : "X";
    const agentBucket: DemoAgentRun["agent"] = draft.agentName
      .toLowerCase()
      .includes("launch")
      ? "launch"
      : draft.agentName.toLowerCase().includes("engage")
        ? "engage"
        : "growth";

    setRuns((prev) => {
      if (prev.some((run) => run.id === `run-${draft.id}`)) return prev;
      return [
        {
          id: `run-${draft.id}`,
          name: draft.title,
          platform: platformLabel,
          agent: agentBucket,
          status: "Queued",
          detail: `${draft.channelLabel} · ${draft.targetHandle} · Approved just now`,
          isNew: true,
        },
        ...prev,
      ];
    });
  };

  const handleSelectView = (nextView: UnifyWorkspaceView) => {
    setView(nextView);
    setMobileSidebarOpen(false);
  };

  const openChat = (threadId?: string) => {
    if (threadId) setActiveThread(threadId);
    setView("chat");
    setMobileSidebarOpen(false);
  };

  const newChat = () => {
    const threadId = createMessageId("thread");
    setThreads((prev) => [
      {
        id: threadId,
        title: "New chat",
        preview: "Start a fresh campaign conversation.",
        messages: chatSeedMessages,
      },
      ...prev,
    ]);
    setMessagesByThread((prev) => ({
      ...prev,
      [threadId]: chatSeedMessages,
    }));
    setActiveThread(threadId);
    setView("chat");
    setMobileSidebarOpen(false);
    setInput("");
    setAttachment(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const toggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setMobileSidebarOpen((open) => !open);
    } else {
      setSidebarOpen((open) => !open);
    }
  };

  const handleToggleLinkedIn = () => {
    setConnectedChannels((prev) => {
      const next = !prev.linkedin;
      setAccounts((accs) =>
        accs.map((acc) =>
          acc.platform === "linkedin"
            ? { ...acc, status: next ? "connected" : "pending" }
            : acc
        )
      );
      return { ...prev, linkedin: next };
    });
  };

  const handleAddPreviewAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newAccountHandle.trim();
    if (!raw) return;
    const normalized =
      channel === "reddit"
        ? raw.startsWith("u/")
          ? raw
          : `u/${raw.replace(/^@/, "")}`
        : channel === "x"
          ? raw.startsWith("@")
            ? raw
            : `@${raw.replace(/^u\//, "")}`
          : raw;

    setAccounts((prev) => [
      {
        platform: channel,
        handle: normalized,
        owner: `${activeWorkspaceName} · Preview`,
        status: "connected",
      },
      ...prev,
    ]);
    setConnectedChannels((prev) => ({ ...prev, [channel]: true }));
    setNewAccountHandle("");
    setShowAddAccount(false);
  };

  const handleToggleRunPause = (runId: string) => {
    setPausedRunIds((prev) => {
      const next = new Set(prev);
      if (next.has(runId)) next.delete(runId);
      else next.add(runId);
      return next;
    });
  };

  const activeThreadTitle =
    threads.find((t) => t.id === activeThread)?.title ?? "New campaign";

  const panelMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 }, exit: { opacity: 1, y: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
        transition: { duration: 0.22, ease: EASE_OUT_EXPO },
      };

  const channelCards: { id: Channel; label: string; connected: boolean }[] = [
    { id: "reddit", label: "Reddit", connected: connectedChannels.reddit },
    { id: "x", label: "X", connected: connectedChannels.x },
    {
      id: "linkedin",
      label: "LinkedIn",
      connected: connectedChannels.linkedin,
    },
  ];

  const handleEmbeddedWheelCapture = (
    event: React.WheelEvent<HTMLDivElement>
  ) => {
    if (!embedded || !scrollInteractive || Math.abs(event.deltaY) < 0.5) {
      return;
    }

    // Walk up from target to find the closest scrollable inner panel inside the demo.
    let node = event.target as HTMLElement | null;
    const boundary = event.currentTarget;
    while (node && node !== boundary) {
      const style = window.getComputedStyle(node);
      const isScrollableY =
        (style.overflowY === "auto" || style.overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight + 1;
      if (isScrollableY) {
        const scrollingDown = event.deltaY > 0;
        const canScrollDown =
          node.scrollTop + node.clientHeight < node.scrollHeight - 1;
        const canScrollUp = node.scrollTop > 0;

        if ((scrollingDown && canScrollDown) || (!scrollingDown && canScrollUp)) {
          event.nativeEvent.stopPropagation();
        }
        return;
      }
      node = node.parentElement;
    }
  };

  return (
    <div
      onPointerDown={embedded ? () => setScrollInteractive(true) : undefined}
      onMouseLeave={embedded ? () => setScrollInteractive(false) : undefined}
      onWheelCapture={embedded ? handleEmbeddedWheelCapture : undefined}
      className={`unify-app-shell relative flex overflow-hidden rounded-xl border bg-[#111113] ${heightClassName} ${className}`}
    >
      {/* Mobile drawer backdrop */}
      {mobileSidebarOpen && (
        <div
          className="absolute inset-0 z-20 bg-black/65 backdrop-blur-[2px] sm:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <ChatSidebar
        sidebarOpen={sidebarOpen}
        mobileOpen={mobileSidebarOpen}
        drawerMode="contained"
        activeThreadId={activeThread}
        threads={threads}
        view={view}
        onNewChat={newChat}
        onSelectThread={openChat}
        workspaceViews={WORKSPACE_VIEWS}
        onSelectView={handleSelectView}
        pendingApprovalsCount={pendingApprovalsCount}
        activeWorkspaceName={activeWorkspaceName}
        onSelectWorkspaceName={setActiveWorkspaceName}
        showAnalyticsLink={false}
        preventLenisScroll={!embedded}
      />

      {/* Main stage */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-[#111113]">
        <div className="unify-main-bg" aria-hidden="true" />

        <header className="relative z-10 flex h-14 shrink-0 items-center gap-2.5 border-b border-white/[0.07] bg-[#0c0c0e]/85 px-3 backdrop-blur-md sm:px-4">
          <button
            type="button"
            onClick={toggleSidebar}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#f5f5f4]"
            aria-label="Toggle sidebar"
          >
            <SidebarSimple weight="regular" size={18} />
          </button>

          <div className="flex min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-sm font-semibold text-[#f5f5f4]">
            <UnifyLogo size={20} />
            <span className="truncate">{VIEW_HEADERS[view]}</span>
          </div>

          {view === "chat" && !showEmptyHero && (
            <span className="hidden truncate border-l border-white/[0.08] pl-2.5 text-xs text-[#8b8b94] sm:block">
              {activeThreadTitle}
            </span>
          )}

          {view === "approvals" && (
            <span className="hidden truncate border-l border-white/[0.08] pl-2.5 font-mono text-[11px] text-[#ffae43] sm:block">
              {pendingApprovalsCount} pending
            </span>
          )}

          <span className="ml-auto shrink-0 rounded-md border border-white/[0.1] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[#a1a1aa]">
            Interactive
          </span>
        </header>

        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            {view === "chat" && (
              <motion.div
                key="view-chat"
                {...panelMotion}
                className="flex min-h-0 flex-1 flex-col"
              >
                <ChatConversation
                  messages={messages}
                  isThinking={isThinking}
                  scrollRef={scrollRef}
                  suggestedPrompts={chatSuggestedPrompts}
                  onSelectPrompt={sendMessage}
                  activeTraceSteps={activeTraceSteps}
                  activeTraceIndex={activeTraceIndex}
                  approvedDraftIds={approvedDraftIds}
                  onOpenDraftInApprovals={handleOpenDraftInApprovals}
                  preventLenisScroll={!embedded}
                />

                <div className="relative z-10 shrink-0 border-t border-white/[0.06] bg-[#111113]/85 px-4 pb-4 pt-3 backdrop-blur-md sm:px-8">
                  <ChatComposer
                    input={input}
                    setInput={setInput}
                    onSubmit={handleSubmit}
                    onKeyDown={handleKeyDown}
                    disabled={!input.trim() || isThinking}
                    inputRef={inputRef}
                    attachment={attachment}
                    onToggleAttachment={handleToggleAttachment}
                  />
                </div>
              </motion.div>
            )}

            {view === "approvals" && (
              <motion.div
                key="view-approvals"
                {...panelMotion}
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                <div
                  className="flex-1 overflow-y-auto px-4 py-5 sm:px-7 sm:py-6"
                  data-lenis-prevent={!embedded ? "" : undefined}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#ff8a00]">
                        Pre-publish checkpoint
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-[#f5f5f4] sm:text-xl">
                        Approval queue
                      </h2>
                    </div>
                    <Link
                      href="/approvals"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-xs font-medium text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f5f5f4]"
                    >
                      Full studio
                      <ArrowRight weight="bold" size={12} />
                    </Link>
                  </div>

                  {/* Queue selector pills */}
                  <div
                    className="mt-4 flex flex-wrap gap-2"
                    role="tablist"
                    aria-label="Draft queue"
                  >
                    {approvals.map((item) => {
                      const active = selectedApproval?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedApprovalId(item.id)}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#ff6200]/45 bg-[#ff6200]/12 text-[#f5f5f4]"
                              : "border-white/[0.08] bg-white/[0.03] text-[#a1a1aa] hover:border-white/[0.16] hover:text-[#f5f5f4]"
                          }`}
                        >
                          <PlatformIcon platform={item.platform} />
                          <span className="max-w-[170px] truncate">
                            {item.title}
                          </span>
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              item.status === "approved"
                                ? "bg-emerald-400"
                                : "bg-[#ff8a00]"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>

                  {selectedApproval && (
                    <div className="unify-panel-card mt-4 rounded-xl p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                            <PlatformIcon platform={selectedApproval.platform} />
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-[#f5f5f4]">
                              {selectedApproval.title}
                            </p>
                            <p className="font-mono text-[11px] text-[#8b8b94]">
                              {selectedApproval.channelLabel} ·{" "}
                              {selectedApproval.targetHandle} ·{" "}
                              {selectedApproval.scheduledFor}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] ${
                            selectedApproval.status === "approved"
                              ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                              : "border border-[#ff6200]/30 bg-[#ff6200]/12 text-[#ffae43]"
                          }`}
                        >
                          {selectedApproval.status === "approved"
                            ? "Approved & queued"
                            : "Pending review"}
                        </span>
                      </div>

                      <div className="mt-3.5 rounded-lg border border-white/[0.07] bg-[#0c0c0e]/90 p-3.5 text-[13.5px] leading-relaxed whitespace-pre-wrap text-[#e4e4e7]">
                        {selectedApproval.body}
                      </div>

                      {/* 3 Brand Checkpoints */}
                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between">
                          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#8b8b94]">
                            Brand guardrails
                          </p>
                          <span className="font-mono text-[11px] text-[#a1a1aa]">
                            {
                              Object.values(selectedApproval.checkpoints).filter(
                                Boolean
                              ).length
                            }
                            /3 verified
                          </span>
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {CHECKPOINT_META.map((cp) => {
                            const checked =
                              selectedApproval.checkpoints[cp.key];
                            return (
                              <button
                                key={cp.key}
                                type="button"
                                role="switch"
                                aria-checked={checked}
                                disabled={selectedApproval.status === "approved"}
                                onClick={() =>
                                  handleToggleCheckpoint(
                                    selectedApproval.id,
                                    cp.key
                                  )
                                }
                                className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors disabled:cursor-default ${
                                  checked
                                    ? "border-emerald-500/30 bg-emerald-500/[0.07]"
                                    : "border-white/[0.08] bg-white/[0.02] hover:border-white/[0.16]"
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    checked
                                      ? "border-emerald-400 bg-emerald-500/25 text-emerald-300"
                                      : "border-white/20 bg-transparent text-transparent"
                                  }`}
                                >
                                  <Check weight="bold" size={10} />
                                </span>
                                <span className="min-w-0">
                                  <span className="block text-xs font-medium text-[#f5f5f4]">
                                    {cp.label}
                                  </span>
                                  <span className="mt-0.5 block text-[11px] leading-snug text-[#8b8b94]">
                                    {cp.hint}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                        {selectedApproval.status === "approved" ? (
                          <div className="flex flex-1 flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-2.5">
                            <span className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
                              <CheckCircle weight="fill" size={15} />
                              {justApprovedId === selectedApproval.id
                                ? "Draft approved and added to Active Runs."
                                : "Approved and scheduled in Active Runs."}
                            </span>
                            <button
                              type="button"
                              onClick={() => setView("runs")}
                              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/30"
                            >
                              View in Runs
                              <ArrowRight weight="bold" size={12} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <p className="text-xs text-[#8b8b94]">
                              Approving queues this draft directly into{" "}
                              <span className="text-[#f5f5f4]">Runs</span>.
                            </p>
                            <button
                              type="button"
                              onClick={() => handleApproveDraft(selectedApproval)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#ff6200] px-4 py-2 text-xs font-semibold text-[#09090b] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] transition-colors hover:bg-[#ff781f]"
                            >
                              <ShieldCheck weight="bold" size={15} />
                              Approve &amp; Queue
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="shrink-0 border-t border-white/[0.07] bg-[#0c0c0e]/85 px-4 py-2.5 backdrop-blur-md sm:px-7">
                  <button
                    type="button"
                    onClick={() => setView("chat")}
                    className="inline-flex items-center text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                  >
                    ← Back to chat
                  </button>
                </div>
              </motion.div>
            )}

            {view === "channels" && (
              <motion.div
                key="view-channels"
                {...panelMotion}
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                <div
                  className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8"
                  data-lenis-prevent={!embedded ? "" : undefined}
                >
                  <h2 className="text-xl font-semibold text-[#f5f5f4]">
                    Channels
                  </h2>
                  <p className="mt-1 text-sm text-[#a1a1aa]">
                    Connected distribution surfaces for {activeWorkspaceName}
                  </p>
                  <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {channelCards.map((ch) => (
                      <li key={ch.id}>
                        <div
                          className={`unify-panel-card flex h-full flex-col justify-between gap-4 rounded-xl p-5 transition-colors hover:border-white/[0.16] ${
                            channel === ch.id ? "unify-panel-card--active" : ""
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setChannel(ch.id);
                              setView("accounts");
                            }}
                            className="flex w-full flex-col items-start gap-3 text-left"
                          >
                            <PlatformIcon platform={ch.id} />
                            <div>
                              <p className="font-semibold text-[#f5f5f4]">
                                {ch.label}
                              </p>
                              <p className="mt-1 text-xs text-[#8b8b94]">
                                {ch.connected ? "Connected" : "Not connected"}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                            {ch.connected ? (
                              <span className="flex items-center gap-1.5 font-mono text-[11px] text-emerald-400">
                                <Circle weight="fill" size={7} />
                                Live
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={handleToggleLinkedIn}
                                className="rounded-md border border-[#ff6200]/35 bg-[#ff6200]/12 px-2.5 py-1 text-[11px] font-medium text-[#ffae43] transition-colors hover:bg-[#ff6200]/20"
                              >
                                Connect preview
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setChannel(ch.id);
                                setView("accounts");
                              }}
                              className="text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                            >
                              Accounts →
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="shrink-0 border-t border-white/[0.07] bg-[#0c0c0e]/85 px-4 py-2.5 backdrop-blur-md sm:px-8">
                  <button
                    type="button"
                    onClick={() => setView("chat")}
                    className="inline-flex items-center text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                  >
                    ← Back to chat
                  </button>
                </div>
              </motion.div>
            )}

            {view === "accounts" && (
              <motion.div
                key="view-accounts"
                {...panelMotion}
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                <div
                  className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8"
                  data-lenis-prevent={!embedded ? "" : undefined}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-xl font-semibold text-[#f5f5f4]">
                        Connected accounts
                      </h2>
                      <p className="mt-1 text-sm text-[#a1a1aa]">
                        {activeWorkspaceName} ·{" "}
                        {channel === "x"
                          ? "X"
                          : channel.charAt(0).toUpperCase() + channel.slice(1)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {channelCards.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => setChannel(ch.id)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                            channel === ch.id
                              ? "bg-[#f5f5f4] text-[#09090b]"
                              : "border border-white/[0.08] bg-white/[0.03] text-[#a1a1aa] hover:border-white/[0.16] hover:text-[#f5f5f4]"
                          }`}
                        >
                          {ch.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ul className="mt-6 space-y-2">
                    {displayAccounts.map((acc) => (
                      <li
                        key={`${acc.platform}-${acc.handle}`}
                        className="unify-panel-card flex items-center gap-4 rounded-xl px-4 py-3.5"
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
                          <PlatformIcon platform={acc.platform} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-[#f5f5f4]">
                            {acc.handle}
                          </p>
                          <p className="text-xs text-[#8b8b94]">{acc.owner}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] ${
                            acc.status === "connected"
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-white/[0.06] text-[#8b8b94]"
                          }`}
                        >
                          {acc.status}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {showAddAccount ? (
                    <form
                      onSubmit={handleAddPreviewAccount}
                      className="mt-4 flex flex-col gap-2 rounded-xl border border-white/[0.1] bg-[#161619] p-3 sm:flex-row"
                    >
                      <input
                        value={newAccountHandle}
                        onChange={(e) => setNewAccountHandle(e.target.value)}
                        placeholder={
                          channel === "reddit"
                            ? "u/co_founder"
                            : channel === "x"
                              ? "@co_founder"
                              : "Company page name"
                        }
                        className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-[#0c0c0e] px-3 py-2 text-sm text-[#f5f5f4] placeholder:text-[#8b8b94] focus:border-[#ff8a00]/55 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={!newAccountHandle.trim()}
                          className="rounded-lg bg-[#ff6200] px-3.5 py-2 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#ff781f] disabled:opacity-40"
                        >
                          Add preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddAccount(false);
                            setNewAccountHandle("");
                          }}
                          className="rounded-lg border border-white/[0.1] px-3 py-2 text-xs text-[#a1a1aa] hover:text-[#f5f5f4]"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowAddAccount(true)}
                        className="flex items-center gap-2 rounded-lg border border-dashed border-white/[0.16] px-4 py-2.5 text-sm text-[#a1a1aa] transition-colors hover:border-white/[0.3] hover:text-[#f5f5f4]"
                      >
                        <Plus weight="bold" size={14} />
                        Add preview account
                      </button>
                      <Link
                        href="/dashboard/connections"
                        className="text-xs font-medium text-[#ffae43] hover:underline"
                      >
                        Connect real OAuth accounts →
                      </Link>
                    </div>
                  )}
                </div>

                <div className="shrink-0 border-t border-white/[0.07] bg-[#0c0c0e]/85 px-4 py-2.5 backdrop-blur-md sm:px-8">
                  <button
                    type="button"
                    onClick={() => setView("chat")}
                    className="inline-flex items-center text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                  >
                    ← Back to chat
                  </button>
                </div>
              </motion.div>
            )}

            {view === "runs" && (
              <motion.div
                key="view-runs"
                {...panelMotion}
                className="flex min-h-0 flex-1 flex-col overflow-hidden"
              >
                <div
                  className="flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8"
                  data-lenis-prevent={!embedded ? "" : undefined}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-[#f5f5f4]">
                        Active runs
                      </h2>
                      <p className="mt-1 text-sm text-[#a1a1aa]">
                        Approved drafts queue directly here for coordinated
                        execution
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {agentFilters.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setAgentFilter(a.id)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          agentFilter === a.id
                            ? "bg-[#f5f5f4] text-[#09090b]"
                            : "border border-white/[0.08] bg-white/[0.03] text-[#a1a1aa] hover:border-white/[0.16] hover:text-[#f5f5f4]"
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>

                  <ul className="mt-5 space-y-2.5">
                    {filteredRuns.map((run) => {
                      const isPaused = pausedRunIds.has(run.id);
                      const displayStatus = isPaused ? "Paused" : run.status;
                      return (
                        <li
                          key={run.id}
                          className={`unify-panel-card flex items-center justify-between gap-4 rounded-xl px-4 py-4 ${
                            run.isNew ? "border-[#ff6200]/35" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium text-[#f5f5f4]">
                                {run.name}
                              </p>
                              {run.isNew && (
                                <span className="rounded border border-[#ff6200]/35 bg-[#ff6200]/15 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#ffae43]">
                                  Just queued
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[#8b8b94]">
                              {run.detail}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {run.status === "Draft" ? (
                              <button
                                type="button"
                                onClick={() => setView("approvals")}
                                className="rounded-md border border-[#ff6200]/35 bg-[#ff6200]/12 px-2.5 py-1 text-[11px] font-medium text-[#ffae43] transition-colors hover:bg-[#ff6200]/20"
                              >
                                Review
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleToggleRunPause(run.id)}
                                aria-label={
                                  isPaused
                                    ? `Resume ${run.name}`
                                    : `Pause ${run.name}`
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.03] text-[#a1a1aa] transition-colors hover:border-white/[0.2] hover:text-[#f5f5f4]"
                              >
                                {isPaused ? (
                                  <Play weight="fill" size={12} />
                                ) : (
                                  <Pause weight="fill" size={12} />
                                )}
                              </button>
                            )}
                            <span
                              className={`shrink-0 rounded-md px-2 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.08em] ${
                                isPaused
                                  ? "border border-white/[0.08] bg-white/[0.05] text-[#8b8b94]"
                                  : (runStatusStyle[run.status] ??
                                    "bg-white/[0.08] text-[#a1a1aa]")
                              }`}
                            >
                              {displayStatus}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="shrink-0 border-t border-white/[0.07] bg-[#0c0c0e]/85 px-4 py-2.5 backdrop-blur-md sm:px-8">
                  <button
                    type="button"
                    onClick={() => setView("chat")}
                    className="inline-flex items-center text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                  >
                    ← Back to chat
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
