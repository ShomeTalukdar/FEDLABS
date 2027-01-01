import type { UnifyDeepLink, UnifyUiCard } from "@/lib/unify/types";

export const UNIFY_MODEL_OPTIONS = [
  {
    id: "anthropic/claude-sonnet-5.6",
    tier: "Standard",
    label: "Sonnet 5.6",
    pill: "Standard · Sonnet 5.6",
    description: "Balanced reasoning and tool orchestration",
  },
  {
    id: "openai/gpt-5.4-mini",
    tier: "Fast",
    label: "GPT-5.4 Mini",
    pill: "Fast · GPT-5.4 Mini",
    description: "Quick lookups, drafts, and triage",
  },
  {
    id: "anthropic/claude-opus-5.6",
    tier: "Deep",
    label: "Opus 5.6",
    pill: "Deep · Opus 5.6",
    description: "Multi-step strategy and synthesis",
  },
] as const;

export type UnifyModelId = (typeof UNIFY_MODEL_OPTIONS)[number]["id"];

export interface UnifyThreadSummary {
  id: string;
  title: string;
  model: string;
  createdAt: string;
  updatedAt: string;
  lastMessagePreview: string | null;
  lastMessageRole: string | null;
  messageCount: number;
  pendingActionCount: number;
}

export interface LiveToolTraceItem {
  callId: string;
  toolName: string;
  label: string;
  status: "running" | "ok" | "error" | "approval_required";
  summary?: string;
  durationMs?: number;
  startedAt: number;
  deepLink?: UnifyDeepLink;
}

export interface PendingActionItem {
  id: string;
  threadId: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  preview: Record<string, unknown>;
  status: "PENDING" | "EXECUTING" | "EXECUTED" | "REJECTED" | "EXPIRED" | "FAILED" | string;
  result?: unknown;
  error?: string | null;
  expiresAt: string;
  resolvedAt?: string | null;
  createdAt?: string;
}

export interface UnifyErrorNotice {
  code: string;
  message: string;
  actionUrl?: string;
}

export interface ChatTurnMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string | null;
  uiCards: UnifyUiCard[];
  traces: LiveToolTraceItem[];
  approvalActionIds: string[];
  errorNotice?: UnifyErrorNotice;
  createdAt: string;
}

export interface EcosystemPillState {
  loaded: boolean;
  databaseReady: boolean;
  openRouterConfigured: boolean;
  connectedPlatforms: {
    platform: string;
    handle: string;
    status: string;
  }[];
}
