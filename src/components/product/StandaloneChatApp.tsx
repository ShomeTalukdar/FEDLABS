"use client";

import {
  ArrowRight,
  CalendarBlank,
  CaretDown,
  ChartLineUp,
  Check,
  MagnifyingGlass,
  NotePencil,
} from "@phosphor-icons/react";
import { useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { UnifyAvatar } from "@/components/brand/UnifyLogo";
import { UnifyShell } from "@/components/unify-shell/UnifyShell";
import type { UnifyDeepLink, UnifyUiCard } from "@/lib/unify/types";

import { ChatComposer } from "./ChatComposer";
import {
  ChatSuggestedPrompts,
  type PromptPillItem,
} from "./ChatSuggestedPrompts";
import { UnifyApprovalCard } from "./unify/UnifyApprovalCard";
import { UnifyArtifactCard, UnifySetupCard } from "./unify/UnifyArtifactCards";
import { UnifyChatRailSlot } from "./unify/UnifyChatRailSlot";
import { UnifyExecutionTrace } from "./unify/UnifyExecutionTrace";
import {
  UNIFY_MODEL_OPTIONS,
  type ChatTurnMessage,
  type LiveToolTraceItem,
  type PendingActionItem,
  type UnifyModelId,
  type UnifyThreadSummary,
} from "./unify/types";

const FOUNDER_STARTER_PILLS: PromptPillItem[] = [
  {
    label: "Platform briefing",
    prompt:
      "Give me a briefing on my connected platforms and recent workspace activity",
    icon: <ChartLineUp size={14} weight="regular" />,
  },
  {
    label: "Find Reddit pain points",
    prompt:
      "Search r/SaaS and r/startups for founder pain points around onboarding",
    icon: <MagnifyingGlass size={14} weight="regular" />,
  },
  {
    label: "Draft launch post",
    prompt:
      "Draft a concise LinkedIn & X launch post and save it to my workspace",
    icon: <NotePencil size={14} weight="regular" />,
  },
  {
    label: "Check this week's calendar",
    prompt: "What is on my workspace calendar and posting schedule this week?",
    icon: <CalendarBlank size={14} weight="regular" />,
  },
];

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|\/)[^)]+\))/g;
  return text.split(tokenRe).map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-[#f5f5f4]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded border border-white/[0.08] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[12px] text-[#ffae43]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const linkMatch = /^\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)]+)\)$/.exec(part);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      const isExternal = href.startsWith("http");
      if (isExternal) {
        return (
          <a
            key={idx}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#ffae43] underline decoration-[#ffae43]/40 underline-offset-2 hover:decoration-[#ffae43]"
          >
            {label}
          </a>
        );
      }
      return (
        <Link
          key={idx}
          href={href}
          className="text-[#ffae43] underline decoration-[#ffae43]/40 underline-offset-2 hover:decoration-[#ffae43]"
        >
          {label}
        </Link>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedAssistantText({ content }: { content: string }) {
  if (!content) return null;
  const lines = content.split("\n");

  return (
    <div className="min-w-0 max-w-[68ch] space-y-2 text-[14.5px] leading-[1.68] text-[#e4e4e7]">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        if (trimmed.startsWith("### ")) {
          return (
            <h4
              key={i}
              className="pt-1 text-sm font-semibold tracking-[-0.01em] text-[#f5f5f4]"
            >
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3
              key={i}
              className="pt-1.5 text-[15px] font-semibold tracking-[-0.015em] text-[#f5f5f4]"
            >
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          );
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={i} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[#ff8a00]/80" />
              <span className="min-w-0 flex-1">
                {renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}
              </span>
            </div>
          );
        }
        return (
          <p key={i} className="whitespace-pre-wrap">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
}

interface HydratedApiMessage {
  id: string;
  role: string;
  content: string;
  model: string | null;
  toolCalls: unknown[] | null;
  uiCards: UnifyUiCard[];
  toolTraces: {
    id: string;
    toolCallId: string | null;
    toolName: string;
    ok: boolean;
    summary: string;
    pendingApproval?: boolean;
    actionId?: string;
    createdAt: string;
  }[];
  createdAt: string;
}

function hydrateThreadTurns(
  apiMessages: HydratedApiMessage[],
  pendingActions: PendingActionItem[]
): ChatTurnMessage[] {
  const turns: ChatTurnMessage[] = [];
  const attachedActionIds = new Set<string>();

  for (const m of apiMessages) {
    if (m.role === "user") {
      turns.push({
        id: m.id,
        role: "user",
        content: m.content,
        uiCards: [],
        traces: [],
        approvalActionIds: [],
        createdAt: m.createdAt,
      });
      continue;
    }

    // Only render final assistant messages (skip intermediate tool-request rows
    // and raw role="tool" rows, which are already grouped into toolTraces).
    if (m.role === "assistant" && (!m.toolCalls || m.toolCalls.length === 0)) {
      const actionIds: string[] = [];
      const traces: LiveToolTraceItem[] = (m.toolTraces ?? []).map((t) => {
        if (t.actionId) {
          actionIds.push(t.actionId);
          attachedActionIds.add(t.actionId);
        }
        return {
          callId: t.toolCallId || t.id,
          toolName: t.toolName,
          label: t.toolName.replace(/_/g, " "),
          status: t.pendingApproval
            ? "approval_required"
            : t.ok
              ? "ok"
              : "error",
          summary: t.summary,
          startedAt: Date.parse(t.createdAt) || Date.now(),
        };
      });

      turns.push({
        id: m.id,
        role: "assistant",
        content: m.content,
        model: m.model,
        uiCards: m.uiCards ?? [],
        traces,
        approvalActionIds: actionIds,
        createdAt: m.createdAt,
      });
    }
  }

  // Ensure any pending action in this thread not yet attached to a message is
  // visible on the latest assistant turn so reloads never lose an approval card.
  const orphanActions = pendingActions.filter((a) => !attachedActionIds.has(a.id));
  if (orphanActions.length > 0 && turns.length > 0) {
    for (let i = turns.length - 1; i >= 0; i--) {
      if (turns[i].role === "assistant") {
        turns[i] = {
          ...turns[i],
          approvalActionIds: [
            ...turns[i].approvalActionIds,
            ...orphanActions.map((a) => a.id),
          ],
        };
        break;
      }
    }
  }

  return turns;
}

function updateUrlThreadParam(threadId: string | null) {
  if (typeof window === "undefined") return;
  const nextUrl = new URL(window.location.href);
  if (threadId) {
    nextUrl.searchParams.set("thread", threadId);
  } else {
    nextUrl.searchParams.delete("thread");
  }
  nextUrl.searchParams.delete("prompt");
  const search = nextUrl.searchParams.toString();
  const cleanPath = `${nextUrl.pathname}${search ? `?${search}` : ""}${nextUrl.hash}`;
  window.history.replaceState(window.history.state, "", cleanPath);
}

export function StandaloneChatApp() {
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [threads, setThreads] = useState<UnifyThreadSummary[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(true);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatTurnMessage[]>([]);
  const [pendingActionsById, setPendingActionsById] = useState<
    Record<string, PendingActionItem>
  >({});

  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState<UnifyModelId>(
    UNIFY_MODEL_OPTIONS[0].id
  );
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamPhase, setStreamPhase] = useState<
    "thinking" | "running_tools" | "synthesizing" | null
  >(null);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [openRouterState, setOpenRouterState] = useState<{
    loaded: boolean;
    configured: boolean;
  }>({
    loaded: false,
    configured: true,
  });
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const initialPromptHandledRef = useRef(false);
  const activeThreadIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  const activeModelOption =
    UNIFY_MODEL_OPTIONS.find((m) => m.id === selectedModel) ??
    UNIFY_MODEL_OPTIONS[0];

  const activeThreadTitle =
    threads.find((t) => t.id === activeThreadId)?.title ?? "New chat";

  const refreshThreads = useCallback(async () => {
    try {
      const res = await fetch("/api/unify/threads", { cache: "no-store" });
      if (!res.ok) return [];
      const json = await res.json();
      const list = (json.threads ?? []) as UnifyThreadSummary[];
      setThreads(list);
      return list;
    } catch {
      return [];
    } finally {
      setThreadsLoading(false);
    }
  }, []);

  const loadThread = useCallback(async (threadId: string) => {
    try {
      const res = await fetch(
        `/api/unify/threads/${encodeURIComponent(threadId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = await res.json();
      const actions = (json.pendingActions ?? []) as PendingActionItem[];
      const map: Record<string, PendingActionItem> = {};
      for (const a of actions) map[a.id] = a;

      setPendingActionsById(map);
      setMessages(hydrateThreadTurns(json.messages ?? [], actions));
      setActiveThreadId(threadId);
      updateUrlThreadParam(threadId);
    } catch {
      // ignore transient read error
    }
  }, []);

  // Load initial threads + live ecosystem/OpenRouter readiness.
  useEffect(() => {
    let cancelled = false;
    const rawPrompt = searchParams.get("prompt")?.trim();
    const urlThreadId = searchParams.get("thread")?.trim();

    async function bootstrap() {
      const [settingsRes, connectionsRes, threadList] = await Promise.all([
        fetch("/api/settings", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/connections", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        refreshThreads(),
      ]);

      if (cancelled) return;

      const openRouterSource = settingsRes?.settings?.OPENROUTER_API_KEY;
      const configuredModel = settingsRes?.values?.OPENROUTER_MODEL;
      if (
        typeof configuredModel === "string" &&
        UNIFY_MODEL_OPTIONS.some((m) => m.id === configuredModel)
      ) {
        setSelectedModel(configuredModel as UnifyModelId);
      }

      setOpenRouterState({
        loaded: true,
        configured: openRouterSource ? openRouterSource !== "unset" : true,
      });

      const activePlatforms = Array.isArray(connectionsRes?.connections)
        ? (connectionsRes.connections as { platform?: string; status?: string }[])
            .filter((c) => c.status === "connected" && typeof c.platform === "string")
            .map((c) => c.platform as string)
        : [];
      setConnectedPlatforms([...new Set(activePlatforms)]);

      // If no ?prompt= handoff, restore ?thread= if present.
      if (!rawPrompt && urlThreadId) {
        const exists = threadList.some((t) => t.id === urlThreadId);
        if (exists) {
          await loadThread(urlThreadId);
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [loadThread, refreshThreads, searchParams]);

  const stopStreaming = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamPhase(null);
  }, []);

  const sendMessage = useCallback(
    async (rawText: string, options: { forceNewThread?: boolean } = {}) => {
      const trimmed = rawText.trim();
      if (!trimmed || isStreaming) return;

      const targetThreadId = options.forceNewThread
        ? null
        : activeThreadIdRef.current;

      if (options.forceNewThread) {
        setActiveThreadId(null);
        setPendingActionsById({});
      }

      const nowIso = new Date().toISOString();
      const userMsgId = `u-${crypto.randomUUID()}`;
      const assistantMsgId = `a-${crypto.randomUUID()}`;

      const userTurn: ChatTurnMessage = {
        id: userMsgId,
        role: "user",
        content: trimmed,
        uiCards: [],
        traces: [],
        approvalActionIds: [],
        createdAt: nowIso,
      };

      const placeholderAssistant: ChatTurnMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        model: selectedModel,
        uiCards: [],
        traces: [],
        approvalActionIds: [],
        createdAt: nowIso,
      };

      setMessages((prev) =>
        options.forceNewThread
          ? [userTurn, placeholderAssistant]
          : [...prev, userTurn, placeholderAssistant]
      );
      setInput("");
      setIsStreaming(true);
      setStreamPhase("thinking");

      const controller = new AbortController();
      abortRef.current = controller;

      const updateAssistant = (
        updater: (msg: ChatTurnMessage) => ChatTurnMessage
      ) => {
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantMsgId ? updater(m) : m))
        );
      };

      try {
        const response = await fetch("/api/unify/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(targetThreadId ? { threadId: targetThreadId } : {}),
            message: trimmed,
            model: selectedModel,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          updateAssistant((m) => ({
            ...m,
            errorNotice: {
              code: errJson.code ?? "REQUEST_FAILED",
              message: errJson.error ?? "Unify could not process that request.",
              actionUrl: errJson.actionUrl,
            },
          }));
          return;
        }

        if (!response.body) {
          updateAssistant((m) => ({
            ...m,
            errorNotice: {
              code: "EMPTY_STREAM",
              message: "No response stream was received from the server.",
            },
          }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";
        let dataLines: string[] = [];

        const handleSseEvent = (eventName: string, rawData: string) => {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(rawData) as Record<string, unknown>;
          } catch {
            return;
          }

          switch (eventName) {
            case "thread": {
              const tid = String(payload.threadId ?? "");
              const title = String(payload.title ?? "New thread");
              if (tid) {
                setActiveThreadId(tid);
                activeThreadIdRef.current = tid;
                updateUrlThreadParam(tid);
                setThreads((prev) => {
                  if (prev.some((t) => t.id === tid)) return prev;
                  return [
                    {
                      id: tid,
                      title,
                      model: selectedModel,
                      createdAt: nowIso,
                      updatedAt: nowIso,
                      lastMessagePreview: trimmed,
                      lastMessageRole: "user",
                      messageCount: 1,
                      pendingActionCount: 0,
                    },
                    ...prev,
                  ];
                });
              }
              break;
            }

            case "status": {
              const phase = payload.phase as
                | "thinking"
                | "running_tools"
                | "synthesizing";
              setStreamPhase(phase);
              break;
            }

            case "tool_start": {
              const callId = String(payload.callId ?? crypto.randomUUID());
              const toolName = String(payload.toolName ?? "tool");
              const label = String(payload.label ?? toolName);
              updateAssistant((m) => ({
                ...m,
                traces: [
                  ...m.traces,
                  {
                    callId,
                    toolName,
                    label,
                    status: "running",
                    startedAt: Date.now(),
                  },
                ],
              }));
              break;
            }

            case "tool_result": {
              const callId = String(payload.callId ?? "");
              const ok = Boolean(payload.ok);
              const summary = String(payload.summary ?? "");
              const uiCard = payload.uiCard as UnifyUiCard | undefined;
              const deepLink = payload.deepLink as UnifyDeepLink | undefined;

              updateAssistant((m) => ({
                ...m,
                traces: m.traces.map((t) =>
                  t.callId === callId
                    ? {
                        ...t,
                        status:
                          t.status === "approval_required"
                            ? "approval_required"
                            : ok
                              ? "ok"
                              : "error",
                        summary,
                        durationMs: Math.max(1, Date.now() - t.startedAt),
                        deepLink,
                      }
                    : t
                ),
                uiCards: uiCard ? [...m.uiCards, uiCard] : m.uiCards,
              }));
              break;
            }

            case "approval_required": {
              const actionId = String(payload.actionId ?? "");
              if (!actionId) break;
              const actionItem: PendingActionItem = {
                id: actionId,
                threadId: activeThreadIdRef.current ?? "",
                toolName: String(payload.toolName ?? ""),
                summary: String(payload.summary ?? "Confirm action"),
                args: (payload.preview as Record<string, unknown>) ?? {},
                preview: (payload.preview as Record<string, unknown>) ?? {},
                status: "PENDING",
                expiresAt: String(
                  payload.expiresAt ??
                    new Date(Date.now() + 15 * 60 * 1000).toISOString()
                ),
              };

              setPendingActionsById((prev) => ({
                ...prev,
                [actionId]: actionItem,
              }));

              updateAssistant((m) => ({
                ...m,
                traces: m.traces.map((t) =>
                  t.toolName === actionItem.toolName && t.status === "running"
                    ? { ...t, status: "approval_required" }
                    : t
                ),
                approvalActionIds: m.approvalActionIds.includes(actionId)
                  ? m.approvalActionIds
                  : [...m.approvalActionIds, actionId],
              }));
              break;
            }

            case "delta": {
              const text = String(payload.text ?? "");
              if (!text) break;
              updateAssistant((m) => ({ ...m, content: m.content + text }));
              break;
            }

            case "done": {
              const persistedId =
                typeof payload.messageId === "string" ? payload.messageId : null;
              const usedModel =
                typeof payload.model === "string" ? payload.model : selectedModel;
              updateAssistant((m) => ({
                ...m,
                id: persistedId ?? m.id,
                model: usedModel,
              }));
              void refreshThreads();
              break;
            }

            case "error": {
              const code = String(payload.code ?? "ERROR");
              const message = String(
                payload.message ?? "Unify encountered an error."
              );
              const actionUrl =
                typeof payload.actionUrl === "string"
                  ? payload.actionUrl
                  : undefined;

              if (code === "OPENROUTER_NOT_CONFIGURED") {
                setOpenRouterState({ loaded: true, configured: false });
              }

              updateAssistant((m) => ({
                ...m,
                errorNotice: { code, message, actionUrl },
              }));
              break;
            }
          }
        };

        const flushBlock = () => {
          if (dataLines.length === 0) {
            currentEvent = "message";
            return;
          }
          const rawData = dataLines.join("\n");
          const evName = currentEvent;
          dataLines = [];
          currentEvent = "message";
          handleSseEvent(evName, rawData);
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            let line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (line.endsWith("\r")) line = line.slice(0, -1);

            if (line === "") {
              flushBlock();
            } else if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).replace(/^ /, ""));
            }
          }
        }
        flushBlock();
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") {
          updateAssistant((m) => ({
            ...m,
            content:
              m.content ||
              "Generation stopped.",
          }));
        } else {
          updateAssistant((m) => ({
            ...m,
            errorNotice: {
              code: "NETWORK_ERROR",
              message: "Connection to Unify was interrupted. Please try again.",
            },
          }));
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
        setStreamPhase(null);
      }
    },
    [isStreaming, refreshThreads, selectedModel]
  );

  // Preserve ?prompt=<encoded> auto-submission from Hero.tsx once (Strict Mode safe).
  useEffect(() => {
    if (initialPromptHandledRef.current) return;
    const rawPrompt = searchParams.get("prompt")?.trim();
    if (!rawPrompt) return;

    initialPromptHandledRef.current = true;
    updateUrlThreadParam(null);

    queueMicrotask(() => {
      void sendMessage(rawPrompt, { forceNewThread: true });
    });
  }, [searchParams, sendMessage]);

  // Smooth auto-scroll on new messages / deltas.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && typeof el.scrollTo === "function") {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    }
  }, [messages, streamPhase, prefersReducedMotion]);

  // Close model menu on outside click or Esc.
  useEffect(() => {
    if (!modelMenuOpen && !mobileSidebarOpen) return;

    const onMouseDown = (event: MouseEvent) => {
      if (
        modelMenuOpen &&
        modelMenuRef.current &&
        !modelMenuRef.current.contains(event.target as Node)
      ) {
        setModelMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModelMenuOpen(false);
        setMobileSidebarOpen(false);
      }
    };

    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [modelMenuOpen, mobileSidebarOpen]);

  const handleNewChat = () => {
    if (isStreaming) stopStreaming();
    setActiveThreadId(null);
    activeThreadIdRef.current = null;
    setMessages([]);
    setPendingActionsById({});
    setInput("");
    updateUrlThreadParam(null);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleRenameThread = async (threadId: string, title: string) => {
    const res = await fetch(
      `/api/unify/threads/${encodeURIComponent(threadId)}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }
    );
    if (res.ok) {
      setThreads((prev) =>
        prev.map((t) => (t.id === threadId ? { ...t, title } : t))
      );
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    const res = await fetch(
      `/api/unify/threads/${encodeURIComponent(threadId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) return;
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (activeThreadId === threadId) {
      handleNewChat();
    }
  };

  const handleActionUpdated = (updated: PendingActionItem) => {
    setPendingActionsById((prev) => ({ ...prev, [updated.id]: updated }));
  };

  const showEmptyCanvas = messages.length === 0;

  const composerFooterLeft = (
    <div className="flex min-w-0 items-center gap-2.5 pl-1">
      <span className="truncate text-[11.5px] font-medium text-[#8b8b94]">
        {activeModelOption.label}
      </span>
      <span className="h-3 w-px bg-white/[0.08]" aria-hidden="true" />
      <Link
        href="/dashboard/connections"
        className="inline-flex items-center gap-1.5 text-[11.5px] text-[#71717a] transition-colors hover:text-[#d4d4d8]"
      >
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            connectedPlatforms.length > 0 ? "bg-emerald-400" : "bg-white/25"
          }`}
          aria-hidden="true"
        />
        <span>
          {connectedPlatforms.length > 0
            ? `${connectedPlatforms.length} connected`
            : "Connect platforms"}
        </span>
      </Link>
    </div>
  );

  const openRouterSetupPill =
    openRouterState.loaded && !openRouterState.configured ? (
      <div
        role="status"
        className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-[#ff8a00]/20 bg-[#ff6200]/[0.06] px-3.5 py-1.5 text-xs text-[#e4e4e7]"
      >
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff8a00]"
          aria-hidden="true"
        />
        <span>OpenRouter API key not connected —</span>
        <Link
          href="/dashboard/settings"
          className="inline-flex items-center gap-1 font-medium text-[#ffae43] transition-colors hover:text-[#ffd296]"
        >
          <span>Configure in Settings</span>
          <ArrowRight size={11} weight="bold" />
        </Link>
      </div>
    ) : null;

  const composerElement = (
    <ChatComposer
      variant="floating"
      input={input}
      setInput={setInput}
      onSubmit={(event) => {
        event.preventDefault();
        void sendMessage(input);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          void sendMessage(input);
        }
      }}
      disabled={!input.trim() || isStreaming}
      inputRef={inputRef}
      hideAttachment
      hideFooterHint
      isStreaming={isStreaming}
      onStop={stopStreaming}
      footerLeftSlot={composerFooterLeft}
      placeholder="Ask Unify to research trends, inspect analytics, draft a post, or schedule…"
    />
  );

  const chatTopbarRight = (
    <>
      <div className="relative" ref={modelMenuRef}>
        <button
          type="button"
          onClick={() => setModelMenuOpen((open) => !open)}
          aria-expanded={modelMenuOpen}
          aria-haspopup="menu"
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-white"
        >
          <span>{activeModelOption.label}</span>
          <CaretDown
            weight="bold"
            size={11}
            className={`text-[#71717a] transition-transform duration-150 ${
              modelMenuOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {modelMenuOpen && (
          <div
            role="menu"
            aria-label="Select Unify model"
            className="absolute right-0 top-full z-30 mt-1.5 w-60 rounded-xl border border-white/[0.1] bg-[#111114] p-1.5 shadow-2xl shadow-black/80"
          >
            {UNIFY_MODEL_OPTIONS.map((option) => {
              const selected = option.id === selectedModel;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  onClick={() => {
                    setSelectedModel(option.id);
                    setModelMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    selected
                      ? "bg-white/[0.08] text-[#f5f5f4]"
                      : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block font-mono text-[11px] font-semibold">
                      {option.pill}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[#71717a]">
                      {option.description}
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
          </div>
        )}
      </div>

      <Link
        href="/dashboard"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 text-xs font-medium text-[#a1a1aa] transition-colors hover:border-white/[0.16] hover:bg-white/[0.06] hover:text-[#f5f5f4]"
      >
        <span>Workspace</span>
        <ArrowRight weight="bold" size={12} className="text-[#71717a]" />
      </Link>
    </>
  );

  return (
    <UnifyShell
      mode="chat"
      fullBleed
      title={activeThreadTitle}
      mobileDrawerOpen={mobileSidebarOpen}
      onMobileDrawerOpenChange={setMobileSidebarOpen}
      topbarRightSlot={chatTopbarRight}
      chatSidebarSlot={
        <UnifyChatRailSlot
          threads={threads}
          loading={threadsLoading}
          activeThreadId={activeThreadId}
          onNewChat={handleNewChat}
          onSelectThread={(id) => {
            if (isStreaming) stopStreaming();
            void loadThread(id);
          }}
          onRenameThread={handleRenameThread}
          onDeleteThread={handleDeleteThread}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />
      }
    >
      <section className="flex min-h-0 flex-1 flex-col">
        {showEmptyCanvas ? (
          <div
            ref={scrollRef}
            className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10 sm:px-8"
            data-lenis-prevent
          >
            <div className="mx-auto flex w-full max-w-[760px] flex-col items-center">
              <UnifyAvatar
                size={40}
                className="bg-[#0e0e11] ring-1 ring-[#ff8a00]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
              />
              <h2 className="mt-4 text-center font-display text-[clamp(1.65rem,3vw,2.25rem)] font-medium tracking-[-0.03em] text-[#f5f5f4]">
                What should we work on?
              </h2>

              {openRouterSetupPill && (
                <div className="mt-4">{openRouterSetupPill}</div>
              )}

              <div className="mt-7 w-full">{composerElement}</div>

              <ChatSuggestedPrompts
                variant="pills"
                pillItems={FOUNDER_STARTER_PILLS}
                onSelectPrompt={(prompt) => void sendMessage(prompt)}
              />
            </div>
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8"
              data-lenis-prevent
            >
              <div className="mx-auto flex max-w-[720px] flex-col gap-6 pb-4">
                {messages.map((message, index) => {
                  const isLastMessage = index === messages.length - 1;
                  const turnStreaming =
                    isStreaming && isLastMessage && message.role === "assistant";

                  if (message.role === "user") {
                    return (
                      <div key={message.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl border border-white/[0.08] bg-[#141418] px-4 py-3 text-[14.5px] leading-[1.65] text-[#f5f5f4] sm:max-w-[75%]">
                          {message.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={message.id} className="flex items-start gap-3.5">
                      <div className="mt-0.5 shrink-0">
                        <UnifyAvatar
                          size={28}
                          className="bg-[#0e0e11] ring-1 ring-[#ff8a00]/20"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-3">
                        <UnifyExecutionTrace
                          traces={message.traces}
                          isStreaming={turnStreaming}
                          phase={turnStreaming ? streamPhase : null}
                        />

                        {message.content && (
                          <FormattedAssistantText content={message.content} />
                        )}

                        {message.uiCards.length > 0 && (
                          <div className="space-y-3">
                            {message.uiCards.map((card, cardIdx) => (
                              <UnifyArtifactCard
                                key={`${message.id}-card-${cardIdx}`}
                                card={card}
                              />
                            ))}
                          </div>
                        )}

                        {message.approvalActionIds.length > 0 && (
                          <div className="space-y-3">
                            {message.approvalActionIds.map((actionId) => {
                              const action = pendingActionsById[actionId];
                              if (!action) return null;
                              return (
                                <UnifyApprovalCard
                                  key={actionId}
                                  action={action}
                                  onActionUpdated={handleActionUpdated}
                                />
                              );
                            })}
                          </div>
                        )}

                        {message.errorNotice && (
                          <UnifySetupCard notice={message.errorNotice} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 bg-gradient-to-t from-[#060608] via-[#060608]/95 to-transparent px-4 pb-5 pt-3 sm:px-8">
              {composerElement}
            </div>
          </>
        )}
      </section>
    </UnifyShell>
  );
}
