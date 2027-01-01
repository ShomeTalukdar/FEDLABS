import type { z } from "zod";

/**
 * Unify tool contract.
 *
 * Every capability the Unify assistant can invoke is a `UnifyTool`. The
 * registry turns these into OpenRouter `tools`, and the policy gatekeeper
 * decides - by risk tier, not by trusting the model - whether a call runs
 * immediately or needs explicit founder approval first.
 */

export const UNIFY_TOOL_CATEGORIES = [
  "connections",
  "reddit",
  "youtube",
  "analytics",
  "workspace",
  "calendar",
  "team",
] as const;

export type UnifyToolCategory = (typeof UNIFY_TOOL_CATEGORIES)[number];

/**
 * - `read`: Tier 1, no side effects; executes immediately.
 * - `draft_write`: Tier 2, internal reversible writes (drafts, comments,
 *   calendar events, read-only watches); executes immediately and logs to ActivityLog.
 * - `external_action`: Tier 3, irreversible or externally visible actions
 *   (approvals, auto-publishing schedules, Reddit queue, team invites); MUST
 *   stage a UnifyPendingAction and wait for explicit human confirmation.
 */
export const UNIFY_RISK_TIERS = ["read", "draft_write", "external_action"] as const;

export type UnifyRiskTier = (typeof UNIFY_RISK_TIERS)[number];

/** Server-resolved request context. Never built from client input. */
export interface UnifyContext {
  /** Prisma (SQLite) workspace id. */
  workspaceId: string;
  workspaceName: string;
  /** Prisma (SQLite) user id - owner of threads and pending actions. */
  prismaUserId: string;
  /** Growth-engine (Postgres) user id from getCurrentUserId(). */
  userId: string;
  /** Whether Postgres (connections, Reddit, YouTube caches) is available. */
  postgresReady: boolean;
  /** Thread the tool call belongs to, when known. */
  threadId?: string;
}

export type UnifyUiCardType =
  | "ecosystem_status"
  | "analytics_snapshot"
  | "youtube_analytics"
  | "reddit_evidence"
  | "reddit_overview"
  | "reddit_watches"
  | "reddit_queue"
  | "youtube_trends"
  | "posts_list"
  | "calendar_events"
  | "team_members"
  | "activity_feed"
  | "draft_created"
  | "comment_added"
  | "calendar_event"
  | "reddit_watch_created"
  | "action_result"
  | "action_preview"
  | "notice";

/** A structured card the chat UI can render next to an assistant message. */
export interface UnifyUiCard<
  TType extends UnifyUiCardType = UnifyUiCardType,
  TData extends Record<string, unknown> = Record<string, unknown>,
> {
  type: TType;
  title: string;
  subtitle?: string;
  data: TData;
}

export interface UnifyDeepLink {
  label: string;
  href: string;
}

export type UnifyToolErrorCode =
  | "unknown_tool"
  | "invalid_input"
  | "DB_UNCONFIGURED"
  | "NOT_CONNECTED"
  | "NEEDS_REAUTH"
  | "NEEDS_SCOPE"
  | "QUOTA_EXCEEDED"
  | "RATE_LIMITED"
  | "NO_CHANNEL"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UPSTREAM_ERROR"
  | "postgres_required"
  | "not_connected"
  | "not_configured"
  | "forbidden"
  | "rate_limited"
  | "upstream_error"
  | "execution_failed";

export type UnifyToolResult =
  | {
      ok: true;
      data: unknown;
      uiCard?: UnifyUiCard;
      deepLink?: UnifyDeepLink;
    }
  | {
      ok: false;
      code: UnifyToolErrorCode | (string & {});
      message: string;
      actionUrl?: string;
    };

export interface UnifyActionSummary {
  summary: string;
  preview: Record<string, unknown>;
}

export type UnifyPreflightResult =
  | { ok: true; summary?: UnifyActionSummary }
  | Extract<UnifyToolResult, { ok: false }>;

export interface UnifyTool<TInput extends z.ZodTypeAny = z.ZodTypeAny> {
  /** OpenAI-compatible function name: ^[a-zA-Z0-9_-]{1,64}$ */
  name: string;
  description: string;
  category: UnifyToolCategory;
  riskTier: UnifyRiskTier;
  requiresPostgres?: boolean;
  /** Must be a z.object(...) - function parameters are always an object. */
  inputSchema: TInput;
  /** Human-readable summary shown on the approval card for write tools. */
  summarizeAction?(input: z.infer<TInput>): UnifyActionSummary;
  /**
   * Optional pre-approval check run before staging a Tier-3 `external_action`.
   * Rejects invalid state (missing post, wrong status, disconnected account)
   * immediately instead of creating an un-executable pending action.
   */
  preflight?(ctx: UnifyContext, input: z.infer<TInput>): Promise<UnifyPreflightResult>;
  // Method syntax (not a property arrow) so heterogeneous tools can live in
  // one `UnifyTool[]` without variance errors.
  execute(ctx: UnifyContext, input: z.infer<TInput>): Promise<UnifyToolResult>;
}

/** Any tool, regardless of its input schema. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyUnifyTool = UnifyTool<any>;

/** Identity helper that preserves input inference when declaring a tool. */
export function defineUnifyTool<TInput extends z.ZodTypeAny>(
  tool: UnifyTool<TInput>
): UnifyTool<TInput> {
  return tool;
}
