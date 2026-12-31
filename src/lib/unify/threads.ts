import "server-only";

import { prisma } from "@/lib/prisma";

import { DEFAULT_OPENROUTER_MODEL } from "./openrouter";
import { isAllowedUnifyModel } from "./system-prompt";
import { truncateText } from "./tools/helpers";
import type { UnifyContext, UnifyUiCard } from "./types";

function parseJsonSafe<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface ThreadListItem {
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

export async function listUnifyThreads(
  ctx: UnifyContext,
  limit = 50
): Promise<ThreadListItem[]> {
  const threads = await prisma.unifyThread.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
    },
    orderBy: { updatedAt: "desc" },
    take: Math.min(Math.max(limit, 1), 100),
    include: {
      messages: {
        where: { role: { in: ["user", "assistant"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { role: true, content: true },
      },
      _count: {
        select: { messages: true, pendingActions: true },
      },
    },
  });

  return threads.map((t) => {
    const last = t.messages[0] ?? null;
    return {
      id: t.id,
      title: t.title,
      model: t.model,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
      lastMessagePreview: last ? truncateText(last.content, 160) : null,
      lastMessageRole: last?.role ?? null,
      messageCount: t._count.messages,
      pendingActionCount: t._count.pendingActions,
    };
  });
}

export async function createUnifyThread(
  ctx: UnifyContext,
  input: { title?: string; model?: string } = {}
) {
  const title = input.title?.trim().slice(0, 120) || "New chat";
  const model =
    input.model && isAllowedUnifyModel(input.model)
      ? input.model
      : DEFAULT_OPENROUTER_MODEL;

  const created = await prisma.unifyThread.create({
    data: {
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      title,
      model,
    },
  });

  return {
    id: created.id,
    title: created.title,
    model: created.model,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };
}

export interface HydratedToolTrace {
  id: string;
  toolCallId: string | null;
  toolName: string;
  ok: boolean;
  summary: string;
  pendingApproval?: boolean;
  actionId?: string;
  createdAt: string;
}

export interface HydratedThreadMessage {
  id: string;
  role: string;
  content: string;
  model: string | null;
  toolCallId: string | null;
  toolName: string | null;
  toolCalls: unknown[] | null;
  uiCards: UnifyUiCard[];
  toolTraces: HydratedToolTrace[];
  createdAt: string;
}

export interface HydratedPendingAction {
  id: string;
  threadId: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  preview: Record<string, unknown>;
  status: string;
  result: unknown;
  error: string | null;
  expiresAt: string;
  resolvedAt: string | null;
  createdAt: string;
}

export async function getUnifyThreadDetail(ctx: UnifyContext, threadId: string) {
  const thread = await prisma.unifyThread.findUnique({
    where: { id: threadId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      pendingActions: { orderBy: { createdAt: "asc" } },
    },
  });

  if (
    !thread ||
    thread.workspaceId !== ctx.workspaceId ||
    thread.userId !== ctx.prismaUserId
  ) {
    return null;
  }

  const now = new Date();
  const expiredIds = thread.pendingActions
    .filter((a) => a.status === "PENDING" && a.expiresAt <= now)
    .map((a) => a.id);

  if (expiredIds.length > 0) {
    await prisma.unifyPendingAction
      .updateMany({
        where: { id: { in: expiredIds }, status: "PENDING" },
        data: { status: "EXPIRED", resolvedAt: now },
      })
      .catch(() => {});
  }

  const expiredSet = new Set(expiredIds);

  const pendingActions: HydratedPendingAction[] = thread.pendingActions.map((a) => ({
    id: a.id,
    threadId: a.threadId,
    toolName: a.toolName,
    summary: a.summary,
    args: parseJsonSafe<Record<string, unknown>>(a.argsJson, {}),
    preview: parseJsonSafe<Record<string, unknown>>(a.previewJson, {}),
    status: expiredSet.has(a.id) ? "EXPIRED" : a.status,
    result: a.resultJson ? parseJsonSafe<unknown>(a.resultJson, null) : null,
    error: a.error ?? null,
    expiresAt: a.expiresAt.toISOString(),
    resolvedAt: a.resolvedAt
      ? a.resolvedAt.toISOString()
      : expiredSet.has(a.id)
        ? now.toISOString()
        : null,
    createdAt: a.createdAt.toISOString(),
  }));

  // Group tool traces onto the final assistant message that immediately follows
  // them, while preserving every raw message for full fidelity.
  let bufferedTraces: HydratedToolTrace[] = [];

  const messages: HydratedThreadMessage[] = thread.messages.map((m) => {
    const uiCards = parseJsonSafe<UnifyUiCard[]>(m.uiCardsJson, []);
    const toolCalls = m.toolCallsJson
      ? parseJsonSafe<unknown[] | null>(m.toolCallsJson, null)
      : null;

    if (m.role === "tool") {
      const parsed = parseJsonSafe<Record<string, unknown> | null>(m.content, null);
      const ok = parsed ? parsed.ok !== false : true;
      const pendingApproval = Boolean(parsed?.pendingApproval);
      const summary =
        typeof parsed?.summary === "string"
          ? parsed.summary
          : typeof parsed?.message === "string"
            ? parsed.message
            : uiCards[0]?.subtitle || uiCards[0]?.title || m.toolName || "Tool executed";

      bufferedTraces.push({
        id: m.id,
        toolCallId: m.toolCallId,
        toolName: m.toolName ?? "tool",
        ok,
        summary,
        pendingApproval: pendingApproval || undefined,
        actionId: typeof parsed?.actionId === "string" ? parsed.actionId : undefined,
        createdAt: m.createdAt.toISOString(),
      });
    }

    let attachedTraces: HydratedToolTrace[] = [];
    if (m.role === "assistant" && (!toolCalls || toolCalls.length === 0)) {
      attachedTraces = bufferedTraces;
      bufferedTraces = [];
    } else if (m.role === "user") {
      bufferedTraces = [];
    }

    return {
      id: m.id,
      role: m.role,
      content: m.content,
      model: m.model ?? null,
      toolCallId: m.toolCallId ?? null,
      toolName: m.toolName ?? null,
      toolCalls,
      uiCards,
      toolTraces: attachedTraces,
      createdAt: m.createdAt.toISOString(),
    };
  });

  return {
    thread: {
      id: thread.id,
      title: thread.title,
      model: thread.model,
      createdAt: thread.createdAt.toISOString(),
      updatedAt: thread.updatedAt.toISOString(),
    },
    messages,
    pendingActions,
  };
}

export async function renameUnifyThread(
  ctx: UnifyContext,
  threadId: string,
  title: string
) {
  const existing = await prisma.unifyThread.findUnique({
    where: { id: threadId },
    select: { id: true, workspaceId: true, userId: true },
  });

  if (
    !existing ||
    existing.workspaceId !== ctx.workspaceId ||
    existing.userId !== ctx.prismaUserId
  ) {
    return null;
  }

  const updated = await prisma.unifyThread.update({
    where: { id: threadId },
    data: { title: title.trim().slice(0, 120) },
  });

  return {
    id: updated.id,
    title: updated.title,
    model: updated.model,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function deleteUnifyThread(
  ctx: UnifyContext,
  threadId: string
): Promise<boolean> {
  const existing = await prisma.unifyThread.findUnique({
    where: { id: threadId },
    select: { id: true, workspaceId: true, userId: true },
  });

  if (
    !existing ||
    existing.workspaceId !== ctx.workspaceId ||
    existing.userId !== ctx.prismaUserId
  ) {
    return false;
  }

  await prisma.unifyThread.delete({ where: { id: threadId } });
  return true;
}
