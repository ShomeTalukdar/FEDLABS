import "server-only";

import type { NextRequest } from "next/server";

import { createActivityLog } from "@/lib/auth-utils";
import { prisma } from "@/lib/prisma";

import { unifyToolRegistry, type UnifyToolRegistry } from "./registry";
import type { UnifyContext, UnifyToolResult } from "./types";

/** Pending actions expire after 15 minutes if left unconfirmed. */
export const PENDING_ACTION_TTL_MS = 15 * 60 * 1000;

export interface ApprovalRequiredSseEvent {
  type: "approval_required";
  actionId: string;
  toolName: string;
  summary: string;
  preview: Record<string, unknown>;
  expiresAt: string;
}

export interface PendingApprovalModelEnvelope {
  ok: true;
  pendingApproval: true;
  actionId: string;
  toolName: string;
  summary: string;
  preview: Record<string, unknown>;
  expiresAt: string;
}

export type GateDispatchOutcome =
  | { kind: "executed"; result: UnifyToolResult }
  | { kind: "denied"; result: Extract<UnifyToolResult, { ok: false }> }
  | {
      kind: "approval_required";
      action: {
        id: string;
        threadId: string;
        toolName: string;
        summary: string;
        status: string;
        expiresAt: Date;
      };
      modelResult: PendingApprovalModelEnvelope;
      sseEvent: ApprovalRequiredSseEvent;
    };

/**
 * Central server-side Policy Gatekeeper for agent tool calls.
 *
 * - Tier 1 (`read`) & Tier 2 (`draft_write`): executed immediately via registry.
 * - Tier 3 (`external_action`): NEVER executed here. Runs `preflight()` (if
 *   defined), persists a `UnifyPendingAction` (status `PENDING`, 15m TTL),
 *   and returns both the model-facing envelope and the SSE UI event.
 */
export async function gateAndDispatchToolCall(
  name: string,
  rawArgs: unknown,
  ctx: UnifyContext,
  registry: UnifyToolRegistry = unifyToolRegistry
): Promise<GateDispatchOutcome> {
  const decision = registry.evaluate(name, rawArgs, ctx);

  if (decision.kind === "deny") {
    return { kind: "denied", result: decision.result };
  }

  if (decision.kind === "execute") {
    const dispatched = await registry.dispatch(name, rawArgs, ctx);
    if (dispatched.kind === "executed") {
      return { kind: "executed", result: dispatched.result };
    }
    if (dispatched.kind === "denied") {
      return {
        kind: "denied",
        result: dispatched.result.ok
          ? { ok: false, code: "execution_failed", message: "Tool call denied." }
          : dispatched.result,
      };
    }
    // Unreachable for `execute` decisions, but fail closed.
    return {
      kind: "denied",
      result: { ok: false, code: "forbidden", message: "Action requires confirmation." },
    };
  }

  // Tier 3 (`external_action`): preflight first, then persist UnifyPendingAction.
  const { tool, input } = decision;
  let actionSummary = decision.summary;

  if (tool.preflight) {
    try {
      const preflight = await tool.preflight(ctx, input);
      if (!preflight.ok) {
        return { kind: "denied", result: preflight };
      }
      if (preflight.summary) {
        actionSummary = preflight.summary;
      }
    } catch (error) {
      console.error(`[unify] preflight failed for ${tool.name}`, error);
      return {
        kind: "denied",
        result: {
          ok: false,
          code: "execution_failed",
          message: `Preflight check for ${tool.name} failed.`,
        },
      };
    }
  }

  if (!ctx.threadId) {
    return {
      kind: "denied",
      result: {
        ok: false,
        code: "invalid_input",
        message: "A threadId is required to stage approval-gated actions.",
      },
    };
  }

  const expiresAt = new Date(Date.now() + PENDING_ACTION_TTL_MS);

  const created = await prisma.unifyPendingAction.create({
    data: {
      threadId: ctx.threadId,
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      toolName: tool.name,
      argsJson: JSON.stringify(input),
      summary: actionSummary.summary,
      previewJson: JSON.stringify(actionSummary.preview),
      status: "PENDING",
      expiresAt,
    },
  });

  const expiresIso = created.expiresAt.toISOString();

  return {
    kind: "approval_required",
    action: {
      id: created.id,
      threadId: created.threadId,
      toolName: created.toolName,
      summary: created.summary,
      status: created.status,
      expiresAt: created.expiresAt,
    },
    modelResult: {
      ok: true,
      pendingApproval: true,
      actionId: created.id,
      toolName: created.toolName,
      summary: created.summary,
      preview: actionSummary.preview,
      expiresAt: expiresIso,
    },
    sseEvent: {
      type: "approval_required",
      actionId: created.id,
      toolName: created.toolName,
      summary: created.summary,
      preview: actionSummary.preview,
      expiresAt: expiresIso,
    },
  };
}

export type ConfirmActionResponse =
  | {
      ok: true;
      httpStatus: 200;
      status: "EXECUTED";
      actionId: string;
      toolName: string;
      summary: string;
      result: Extract<UnifyToolResult, { ok: true }>;
    }
  | {
      ok: false;
      httpStatus: 400 | 404 | 409 | 410 | 422;
      status?: "FAILED" | "EXPIRED" | "CONFLICT";
      code: string;
      error: string;
      actionUrl?: string;
      result?: UnifyToolResult;
    };

/**
 * Confirm and execute a staged `UnifyPendingAction`.
 *
 * Uses an atomic `updateMany` guard (`status: "PENDING"`, `expiresAt > now`)
 * transitioning to `"EXECUTING"` so double-clicks or replays can NEVER
 * double-execute an external action. Supports optional user-edited payload
 * overrides re-validated against the tool's Zod schema.
 */
export async function confirmPendingAction(
  actionId: string,
  ctx: UnifyContext,
  overrides?: Record<string, unknown>,
  registry: UnifyToolRegistry = unifyToolRegistry
): Promise<ConfirmActionResponse> {
  const existing = await prisma.unifyPendingAction.findUnique({
    where: { id: actionId },
  });

  if (
    !existing ||
    existing.workspaceId !== ctx.workspaceId ||
    existing.userId !== ctx.prismaUserId
  ) {
    return {
      ok: false,
      httpStatus: 404,
      code: "NOT_FOUND",
      error: "Pending action not found.",
    };
  }

  const now = new Date();

  if (
    existing.status === "EXPIRED" ||
    (existing.status === "PENDING" && existing.expiresAt <= now)
  ) {
    if (existing.status === "PENDING") {
      await prisma.unifyPendingAction.updateMany({
        where: { id: actionId, status: "PENDING" },
        data: { status: "EXPIRED", resolvedAt: now },
      });
    }
    return {
      ok: false,
      httpStatus: 410,
      status: "EXPIRED",
      code: "EXPIRED",
      error: "This approval request has expired. Ask Unify to propose the action again.",
    };
  }

  if (existing.status !== "PENDING") {
    return {
      ok: false,
      httpStatus: 409,
      status: "CONFLICT",
      code: "CONFLICT",
      error: `This action has already been processed (status: ${existing.status}).`,
    };
  }

  const tool = registry.get(existing.toolName);
  if (!tool) {
    return {
      ok: false,
      httpStatus: 404,
      code: "unknown_tool",
      error: `Tool "${existing.toolName}" is no longer registered.`,
    };
  }

  let storedArgs: Record<string, unknown>;
  try {
    const parsed = JSON.parse(existing.argsJson);
    storedArgs =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
  } catch {
    return {
      ok: false,
      httpStatus: 400,
      code: "invalid_input",
      error: "Stored action arguments are corrupted.",
    };
  }

  const hasOverrides = Boolean(overrides && Object.keys(overrides).length > 0);
  const mergedArgs = hasOverrides ? { ...storedArgs, ...overrides } : storedArgs;

  // Validate merged arguments BEFORE claiming `PENDING -> EXECUTING` so a typo
  // in an edited field returns 400 and lets the user fix it without losing the action.
  const validated = tool.inputSchema.safeParse(mergedArgs);
  if (!validated.success) {
    const detail = validated.error.issues
      .slice(0, 5)
      .map(
        (i: { path: PropertyKey[]; message: string }) =>
          `${i.path.map(String).join(".") || "(root)"}: ${i.message}`
      )
      .join("; ");
    return {
      ok: false,
      httpStatus: 400,
      code: "invalid_input",
      error: `Invalid action parameters: ${detail}`,
    };
  }

  // Atomic idempotency guard: only ONE caller can ever claim PENDING -> EXECUTING.
  const claimed = await prisma.unifyPendingAction.updateMany({
    where: {
      id: actionId,
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      status: "PENDING",
      expiresAt: { gt: now },
    },
    data: { status: "EXECUTING" },
  });

  if (claimed.count === 0) {
    const latest = await prisma.unifyPendingAction.findUnique({
      where: { id: actionId },
    });
    if (latest && (latest.status === "EXPIRED" || latest.expiresAt <= now)) {
      return {
        ok: false,
        httpStatus: 410,
        status: "EXPIRED",
        code: "EXPIRED",
        error: "This approval request has expired.",
      };
    }
    return {
      ok: false,
      httpStatus: 409,
      status: "CONFLICT",
      code: "CONFLICT",
      error: "This action is already executing or has already been confirmed.",
    };
  }

  const execCtx: UnifyContext = { ...ctx, threadId: existing.threadId };
  const result = await registry.executeApproved(
    existing.toolName,
    validated.data,
    execCtx
  );
  const resolvedAt = new Date();

  await prisma.unifyPendingAction.update({
    where: { id: actionId },
    data: {
      status: result.ok ? "EXECUTED" : "FAILED",
      argsJson: JSON.stringify(validated.data),
      resultJson: JSON.stringify(result),
      error: result.ok ? null : result.message,
      resolvedAt,
    },
  });

  // Append a tool confirmation/failure trace to the thread so the conversation
  // history reflects the outcome on subsequent turns.
  await prisma.unifyMessage
    .create({
      data: {
        threadId: existing.threadId,
        role: "tool",
        toolCallId: existing.id,
        toolName: existing.toolName,
        content: JSON.stringify({
          actionId: existing.id,
          status: result.ok ? "EXECUTED" : "FAILED",
          summary: existing.summary,
          edited: hasOverrides,
          result,
        }),
        uiCardsJson:
          result.ok && result.uiCard ? JSON.stringify([result.uiCard]) : null,
      },
    })
    .catch((err) =>
      console.error("[unify:confirm] failed to append thread message", err)
    );

  await createActivityLog({
    workspaceId: ctx.workspaceId,
    userId: ctx.prismaUserId,
    type: result.ok ? "UNIFY_ACTION_CONFIRMED" : "UNIFY_ACTION_FAILED",
    action: result.ok
      ? `Confirmed Unify action: ${existing.summary}`
      : `Unify action failed: ${existing.summary}`,
    resourceType: "unify_action",
    resourceId: existing.id,
    metadata: {
      source: "unify",
      toolName: existing.toolName,
      edited: hasOverrides,
      ok: result.ok,
      error: result.ok ? null : result.message,
    },
  }).catch((err) =>
    console.error("[unify:confirm] failed to write activity log", err)
  );

  if (!result.ok) {
    return {
      ok: false,
      httpStatus: 422,
      status: "FAILED",
      code: result.code,
      error: result.message,
      actionUrl: result.actionUrl,
      result,
    };
  }

  return {
    ok: true,
    httpStatus: 200,
    status: "EXECUTED",
    actionId: existing.id,
    toolName: existing.toolName,
    summary: existing.summary,
    result,
  };
}

export type RejectActionResponse =
  | {
      ok: true;
      httpStatus: 200;
      status: "REJECTED";
      actionId: string;
      toolName: string;
      reason: string | null;
    }
  | {
      ok: false;
      httpStatus: 404 | 409 | 410;
      code: string;
      error: string;
    };

/** Reject a staged `UnifyPendingAction` so it can never be executed. */
export async function rejectPendingAction(
  actionId: string,
  ctx: UnifyContext,
  reason?: string | null
): Promise<RejectActionResponse> {
  const existing = await prisma.unifyPendingAction.findUnique({
    where: { id: actionId },
  });

  if (
    !existing ||
    existing.workspaceId !== ctx.workspaceId ||
    existing.userId !== ctx.prismaUserId
  ) {
    return {
      ok: false,
      httpStatus: 404,
      code: "NOT_FOUND",
      error: "Pending action not found.",
    };
  }

  const now = new Date();
  if (
    existing.status === "EXPIRED" ||
    (existing.status === "PENDING" && existing.expiresAt <= now)
  ) {
    if (existing.status === "PENDING") {
      await prisma.unifyPendingAction.updateMany({
        where: { id: actionId, status: "PENDING" },
        data: { status: "EXPIRED", resolvedAt: now },
      });
    }
    return {
      ok: false,
      httpStatus: 410,
      code: "EXPIRED",
      error: "This approval request has already expired.",
    };
  }

  const cleanReason = reason?.trim().slice(0, 500) || null;

  const updated = await prisma.unifyPendingAction.updateMany({
    where: {
      id: actionId,
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      status: "PENDING",
      expiresAt: { gt: now },
    },
    data: {
      status: "REJECTED",
      error: cleanReason,
      resolvedAt: now,
    },
  });

  if (updated.count === 0) {
    return {
      ok: false,
      httpStatus: 409,
      code: "CONFLICT",
      error: `This action cannot be rejected because its status is ${existing.status}.`,
    };
  }

  await prisma.unifyMessage
    .create({
      data: {
        threadId: existing.threadId,
        role: "tool",
        toolCallId: existing.id,
        toolName: existing.toolName,
        content: JSON.stringify({
          actionId: existing.id,
          status: "REJECTED",
          summary: existing.summary,
          reason: cleanReason,
        }),
      },
    })
    .catch((err) =>
      console.error("[unify:reject] failed to append thread message", err)
    );

  await createActivityLog({
    workspaceId: ctx.workspaceId,
    userId: ctx.prismaUserId,
    type: "UNIFY_ACTION_REJECTED",
    action: `Rejected Unify action: ${existing.summary}`,
    resourceType: "unify_action",
    resourceId: existing.id,
    metadata: {
      source: "unify",
      toolName: existing.toolName,
      reason: cleanReason,
    },
  }).catch((err) =>
    console.error("[unify:reject] failed to write activity log", err)
  );

  return {
    ok: true,
    httpStatus: 200,
    status: "REJECTED",
    actionId: existing.id,
    toolName: existing.toolName,
    reason: cleanReason,
  };
}

/**
 * Same-origin guard for Unify action endpoints. Blocks cross-site browser
 * requests while remaining compatible with local dev and server-side tests.
 */
export function isAllowedUnifyOrigin(request: NextRequest): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) return true;

  const allowed = new Set<string>([request.nextUrl.origin]);
  for (const envUrl of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
    process.env.OAUTH_REDIRECT_BASE_URL,
  ]) {
    if (!envUrl) continue;
    try {
      allowed.add(new URL(envUrl).origin);
    } catch {
      // ignore malformed env URL
    }
  }

  return allowed.has(origin);
}
