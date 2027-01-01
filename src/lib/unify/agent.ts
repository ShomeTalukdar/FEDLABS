import "server-only";

import { prisma } from "@/lib/prisma";

import {
  gateAndDispatchToolCall,
  type GateDispatchOutcome,
} from "./actions";
import {
  DEFAULT_OPENROUTER_MODEL,
  getOpenRouterConfig,
  streamChatCompletion,
  UnifyProviderError,
  type ChatCompletionResult,
  type OpenRouterMessage,
  type OpenRouterToolCall,
  type OpenRouterUsage,
} from "./openrouter";
import { unifyToolRegistry, type UnifyToolRegistry } from "./registry";
import {
  buildUnifySystemPrompt,
  isAllowedUnifyModel,
  wrapToolOutputForModel,
} from "./system-prompt";
import type {
  UnifyContext,
  UnifyDeepLink,
  UnifyToolResult,
  UnifyUiCard,
} from "./types";

export const MAX_TOOL_ROUNDS = 6;
export const RECENT_MESSAGES_WINDOW = 24;

export type UnifySseEvent =
  | { event: "thread"; data: { threadId: string; title: string } }
  | { event: "status"; data: { phase: "thinking" | "running_tools" | "synthesizing" } }
  | { event: "tool_start"; data: { callId: string; toolName: string; label: string } }
  | {
      event: "tool_result";
      data: {
        callId: string;
        toolName: string;
        ok: boolean;
        summary: string;
        uiCard?: UnifyUiCard;
        deepLink?: UnifyDeepLink;
      };
    }
  | {
      event: "approval_required";
      data: {
        actionId: string;
        toolName: string;
        summary: string;
        preview: Record<string, unknown>;
        expiresAt: string;
      };
    }
  | { event: "delta"; data: { text: string } }
  | {
      event: "done";
      data: {
        messageId: string;
        model: string;
        usage?: OpenRouterUsage | null;
      };
    }
  | {
      event: "error";
      data: {
        code: string;
        message: string;
        actionUrl?: string;
      };
    };

export function formatSseEvent(ev: UnifySseEvent): string {
  return `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
}

const TOOL_LABELS: Record<string, string> = {
  get_ecosystem_status: "Checking connected platforms",
  get_workspace_analytics: "Loading cross-platform analytics",
  get_youtube_channel_analytics: "Loading YouTube channel metrics",
  search_reddit_trends: "Searching Reddit discussions & pain signals",
  get_reddit_overview: "Reading Reddit account overview",
  list_reddit_watches: "Listing Reddit topic watches",
  list_reddit_queue: "Inspecting Reddit posting queue",
  search_youtube_trends: "Searching YouTube trends",
  list_workspace_posts: "Reading workspace posts",
  list_calendar_events: "Checking workspace calendar",
  list_team_members: "Listing workspace team",
  list_recent_activity: "Reading recent workspace activity",
  create_content_draft: "Saving content draft",
  add_post_comment: "Adding post comment",
  create_calendar_event: "Creating calendar event",
  create_reddit_watch: "Creating Reddit topic watch",
  approve_or_reject_post: "Preparing post review approval",
  schedule_workspace_post: "Preparing post schedule confirmation",
  queue_reddit_post: "Preparing Reddit queue confirmation",
  invite_team_member: "Preparing team invitation confirmation",
};

export function getToolDisplayLabel(toolName: string): string {
  return TOOL_LABELS[toolName] ?? `Running ${toolName.replace(/_/g, " ")}`;
}

export function deriveThreadTitle(message: string): string {
  const cleaned = message.replace(/\s+/g, " ").trim();
  if (!cleaned) return "New chat";
  if (cleaned.length <= 60) return cleaned;
  const sliced = cleaned.slice(0, 57);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

function summarizeToolResult(toolName: string, result: UnifyToolResult): string {
  if (!result.ok) {
    return result.message;
  }
  if (result.uiCard?.subtitle) {
    return `${result.uiCard.title} — ${result.uiCard.subtitle}`;
  }
  if (result.uiCard?.title) {
    return result.uiCard.title;
  }
  return `Completed ${toolName.replace(/_/g, " ")}`;
}

interface PersistedMessageRow {
  id: string;
  role: string;
  content: string;
  toolCallsJson: string | null;
  toolCallId: string | null;
  toolName: string | null;
}

/**
 * Convert the recent persisted Prisma message window into a strictly valid
 * OpenRouter message sequence. Drops orphaned `tool` rows whose assistant
 * `tool_call` is outside the window (or came from `/confirm`/`/reject`, which
 * are already summarized in the system prompt) so providers never reject the
 * conversation with a 400 tool_call_id mismatch.
 */
export function buildOpenRouterHistory(
  systemPrompt: string,
  rows: PersistedMessageRow[]
): OpenRouterMessage[] {
  const messages: OpenRouterMessage[] = [
    { role: "system", content: systemPrompt },
  ];

  // Collect all tool_call IDs declared by assistant messages in this window.
  const declaredToolCallIds = new Set<string>();
  const parsedCallsByMsg = new Map<string, OpenRouterToolCall[]>();

  for (const row of rows) {
    if (row.role === "assistant" && row.toolCallsJson) {
      try {
        const parsed = JSON.parse(row.toolCallsJson) as OpenRouterToolCall[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          parsedCallsByMsg.set(row.id, parsed);
          for (const call of parsed) {
            if (call.id) declaredToolCallIds.add(call.id);
          }
        }
      } catch {
        // ignore malformed json
      }
    }
  }

  // Only keep assistant tool_calls if EVERY tool_call_id has a matching tool
  // result in the window (prevents incomplete tool turns from breaking Anthropic).
  const answeredToolCallIds = new Set<string>();
  for (const row of rows) {
    if (row.role === "tool" && row.toolCallId && declaredToolCallIds.has(row.toolCallId)) {
      answeredToolCallIds.add(row.toolCallId);
    }
  }

  const validToolCallIds = new Set<string>();
  for (const row of rows) {
    if (row.role === "user") {
      messages.push({ role: "user", content: row.content });
      continue;
    }

    if (row.role === "assistant") {
      const calls = parsedCallsByMsg.get(row.id);
      if (calls && calls.every((c) => answeredToolCallIds.has(c.id))) {
        for (const c of calls) validToolCallIds.add(c.id);
        messages.push({
          role: "assistant",
          content: row.content || null,
          tool_calls: calls,
        });
      } else if (row.content) {
        messages.push({ role: "assistant", content: row.content });
      }
      continue;
    }

    if (row.role === "tool" && row.toolCallId && validToolCallIds.has(row.toolCallId)) {
      messages.push({
        role: "tool",
        tool_call_id: row.toolCallId,
        name: row.toolName ?? undefined,
        content: row.toolName
          ? wrapToolOutputForModel(row.toolName, safeParseRaw(row.content))
          : row.content,
      });
    }
  }

  return messages;
}

function safeParseRaw(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export interface RunUnifyChatInput {
  ctx: UnifyContext;
  threadId?: string;
  message: string;
  model?: string;
  signal?: AbortSignal;
  emit: (event: UnifySseEvent) => void;
  /** Optional dependency injection hooks for unit testing. */
  deps?: {
    registry?: UnifyToolRegistry;
    streamCompletion?: typeof streamChatCompletion;
    maxToolRounds?: number;
  };
}

/**
 * Execute one full Unify chat turn:
 * 1. Check OpenRouter configuration
 * 2. Create or validate thread & persist user message
 * 3. Hydrate dynamic system prompt & recent history
 * 4. Stream OpenRouter completions with up to MAX_TOOL_ROUNDS of tool calls
 *    (concurrent `Promise.allSettled` for `read` calls, gatekeeper for Tier 3)
 * 5. Persist all tool messages + final assistant message with `uiCardsJson`
 */
export async function runUnifyChatTurn(input: RunUnifyChatInput): Promise<void> {
  const { ctx, message, emit, signal } = input;
  const registry = input.deps?.registry ?? unifyToolRegistry;
  const runStream = input.deps?.streamCompletion ?? streamChatCompletion;
  const maxRounds = input.deps?.maxToolRounds ?? MAX_TOOL_ROUNDS;

  // 1. Verify OpenRouter key before touching thread state.
  let configuredModel = DEFAULT_OPENROUTER_MODEL;
  try {
    const config = await getOpenRouterConfig();
    configuredModel = config.model;
  } catch (error) {
    if (error instanceof UnifyProviderError && error.code === "not_configured") {
      emit({
        event: "error",
        data: {
          code: "OPENROUTER_NOT_CONFIGURED",
          message:
            "OpenRouter API key is not configured yet. Add OPENROUTER_API_KEY in Settings or .env.local to chat with Unify.",
          actionUrl: "/dashboard/settings",
        },
      });
      return;
    }
    emit({
      event: "error",
      data: {
        code: "PROVIDER_CONFIG_ERROR",
        message: "Could not load OpenRouter configuration.",
        actionUrl: "/dashboard/settings",
      },
    });
    return;
  }

  const activeModel =
    input.model && isAllowedUnifyModel(input.model)
      ? input.model
      : isAllowedUnifyModel(configuredModel)
        ? configuredModel
        : configuredModel || DEFAULT_OPENROUTER_MODEL;

  try {
    // 2. Resolve or create UnifyThread.
    let thread: { id: string; title: string; model: string };
    if (input.threadId) {
      const existing = await prisma.unifyThread.findUnique({
        where: { id: input.threadId },
        select: {
          id: true,
          title: true,
          model: true,
          workspaceId: true,
          userId: true,
        },
      });

      if (
        !existing ||
        existing.workspaceId !== ctx.workspaceId ||
        existing.userId !== ctx.prismaUserId
      ) {
        emit({
          event: "error",
          data: {
            code: "THREAD_NOT_FOUND",
            message: "Conversation thread was not found in this workspace.",
          },
        });
        return;
      }
      thread = { id: existing.id, title: existing.title, model: existing.model };
    } else {
      const created = await prisma.unifyThread.create({
        data: {
          workspaceId: ctx.workspaceId,
          userId: ctx.prismaUserId,
          title: deriveThreadTitle(message),
          model: activeModel,
        },
        select: { id: true, title: true, model: true },
      });
      thread = created;
    }

    const threadCtx: UnifyContext = { ...ctx, threadId: thread.id };

    emit({
      event: "thread",
      data: { threadId: thread.id, title: thread.title },
    });

    // 3. Persist the user's message immediately.
    await prisma.unifyMessage.create({
      data: {
        threadId: thread.id,
        role: "user",
        content: message,
      },
    });

    // 4. Load recent conversation window (last 24 messages) + pending actions.
    const [recentDesc, pendingActions] = await Promise.all([
      prisma.unifyMessage.findMany({
        where: { threadId: thread.id },
        orderBy: { createdAt: "desc" },
        take: RECENT_MESSAGES_WINDOW,
        select: {
          id: true,
          role: true,
          content: true,
          toolCallsJson: true,
          toolCallId: true,
          toolName: true,
        },
      }),
      prisma.unifyPendingAction.findMany({
        where: { threadId: thread.id },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          toolName: true,
          summary: true,
          status: true,
          expiresAt: true,
          error: true,
        },
      }),
    ]);

    const recentChronological = [...recentDesc].reverse();
    const systemPrompt = await buildUnifySystemPrompt(threadCtx, {
      pendingActions: [...pendingActions].reverse(),
    });

    const messages: OpenRouterMessage[] = buildOpenRouterHistory(
      systemPrompt,
      recentChronological
    );
    const openRouterTools = registry.toOpenRouterTools({
      postgresReady: threadCtx.postgresReady,
    });

    const collectedCards: UnifyUiCard[] = [];
    let finalModel = activeModel;
    let totalUsage: OpenRouterUsage | null = null;
    let finalText = "";
    let completed = false;

    // Helper to consume one streamed completion.
    const runModelRound = async (
      allowTools: boolean,
      phase: "thinking" | "synthesizing"
    ): Promise<ChatCompletionResult> => {
      emit({ event: "status", data: { phase } });

      let doneResult: ChatCompletionResult | null = null;
      for await (const ev of runStream({
        messages,
        tools: allowTools && openRouterTools.length > 0 ? openRouterTools : undefined,
        model: activeModel,
        parallelToolCalls: true,
        signal,
      })) {
        if (ev.type === "text_delta" && ev.text) {
          emit({ event: "delta", data: { text: ev.text } });
        } else if (ev.type === "done") {
          doneResult = ev.result;
        }
      }

      if (!doneResult) {
        throw new UnifyProviderError(
          "invalid_response",
          "Model stream ended without a completion result.",
          502
        );
      }
      if (doneResult.model) finalModel = doneResult.model;
      if (doneResult.usage) totalUsage = doneResult.usage;
      return doneResult;
    };

    // 5. Multi-round tool orchestration loop (capped at MAX_TOOL_ROUNDS).
    for (let round = 0; round < maxRounds; round++) {
      const roundResult = await runModelRound(
        true,
        round === 0 ? "thinking" : "synthesizing"
      );

      if (roundResult.toolCalls.length === 0) {
        finalText = roundResult.content;
        completed = true;
        break;
      }

      // Persist the intermediate assistant message requesting tool calls.
      await prisma.unifyMessage.create({
        data: {
          threadId: thread.id,
          role: "assistant",
          content: roundResult.content,
          toolCallsJson: JSON.stringify(roundResult.toolCalls),
          model: roundResult.model ?? activeModel,
        },
      });

      messages.push({
        role: "assistant",
        content: roundResult.content || null,
        tool_calls: roundResult.toolCalls,
      });

      emit({ event: "status", data: { phase: "running_tools" } });

      for (const call of roundResult.toolCalls) {
        emit({
          event: "tool_start",
          data: {
            callId: call.id,
            toolName: call.function.name,
            label: getToolDisplayLabel(call.function.name),
          },
        });
      }

      // Execute read-only tools concurrently via Promise.allSettled; run write
      // and approval-gated tools sequentially for deterministic ordering.
      const outcomes = new Array<GateDispatchOutcome>(roundResult.toolCalls.length);
      const readIndices: number[] = [];
      const sequentialIndices: number[] = [];

      roundResult.toolCalls.forEach((call, index) => {
        const registered = registry.get(call.function.name);
        if (registered?.riskTier === "read") {
          readIndices.push(index);
        } else {
          sequentialIndices.push(index);
        }
      });

      if (readIndices.length > 0) {
        const settled = await Promise.allSettled(
          readIndices.map((idx) => {
            const call = roundResult.toolCalls[idx];
            return gateAndDispatchToolCall(
              call.function.name,
              call.function.arguments,
              threadCtx,
              registry
            );
          })
        );

        settled.forEach((res, pos) => {
          const idx = readIndices[pos];
          const call = roundResult.toolCalls[idx];
          if (res.status === "fulfilled") {
            outcomes[idx] = res.value;
          } else {
            console.error(
              `[unify:agent] parallel read tool ${call.function.name} rejected`,
              res.reason
            );
            outcomes[idx] = {
              kind: "denied",
              result: {
                ok: false,
                code: "execution_failed",
                message: `The ${call.function.name} tool failed unexpectedly.`,
              },
            };
          }
        });
      }

      for (const idx of sequentialIndices) {
        const call = roundResult.toolCalls[idx];
        try {
          outcomes[idx] = await gateAndDispatchToolCall(
            call.function.name,
            call.function.arguments,
            threadCtx,
            registry
          );
        } catch (error) {
          console.error(
            `[unify:agent] sequential tool ${call.function.name} threw`,
            error
          );
          outcomes[idx] = {
            kind: "denied",
            result: {
              ok: false,
              code: "execution_failed",
              message: `The ${call.function.name} tool failed unexpectedly.`,
            },
          };
        }
      }

      // Emit SSE results, persist role="tool" traces, and feed back into messages.
      for (let i = 0; i < roundResult.toolCalls.length; i++) {
        const call = roundResult.toolCalls[i];
        const outcome = outcomes[i];
        const toolName = call.function.name;

        if (outcome.kind === "approval_required") {
          emit({
            event: "approval_required",
            data: {
              actionId: outcome.sseEvent.actionId,
              toolName: outcome.sseEvent.toolName,
              summary: outcome.sseEvent.summary,
              preview: outcome.sseEvent.preview,
              expiresAt: outcome.sseEvent.expiresAt,
            },
          });

          emit({
            event: "tool_result",
            data: {
              callId: call.id,
              toolName,
              ok: true,
              summary: `Awaiting confirmation: ${outcome.action.summary}`,
            },
          });

          const serialized = JSON.stringify(outcome.modelResult);
          await prisma.unifyMessage.create({
            data: {
              threadId: thread.id,
              role: "tool",
              toolCallId: call.id,
              toolName,
              content: serialized,
            },
          });

          messages.push({
            role: "tool",
            tool_call_id: call.id,
            name: toolName,
            content: serialized,
          });
          continue;
        }

        const toolResult = outcome.result;
        if (toolResult.ok && toolResult.uiCard) {
          collectedCards.push(toolResult.uiCard);
        }

        emit({
          event: "tool_result",
          data: {
            callId: call.id,
            toolName,
            ok: toolResult.ok,
            summary: summarizeToolResult(toolName, toolResult),
            uiCard: toolResult.ok ? toolResult.uiCard : undefined,
            deepLink: toolResult.ok ? toolResult.deepLink : undefined,
          },
        });

        await prisma.unifyMessage.create({
          data: {
            threadId: thread.id,
            role: "tool",
            toolCallId: call.id,
            toolName,
            content: JSON.stringify(toolResult),
            uiCardsJson:
              toolResult.ok && toolResult.uiCard
                ? JSON.stringify([toolResult.uiCard])
                : null,
          },
        });

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          name: toolName,
          content: wrapToolOutputForModel(toolName, toolResult),
        });
      }
    }

    // 6. If MAX_TOOL_ROUNDS was hit, run one final synthesis pass with no tools.
    if (!completed) {
      messages.push({
        role: "system",
        content:
          "You have reached the maximum number of tool calls for this turn. Synthesize the best possible response for the founder using the tool results already collected.",
      });
      const synthesis = await runModelRound(false, "synthesizing");
      finalText =
        synthesis.content.trim() ||
        "I reached the maximum tool steps for this turn. Review the tool results above and let me know what to inspect next.";
    }

    // 7. Persist the final assistant message (including all UI cards from this turn).
    const savedAssistant = await prisma.unifyMessage.create({
      data: {
        threadId: thread.id,
        role: "assistant",
        content: finalText,
        uiCardsJson:
          collectedCards.length > 0 ? JSON.stringify(collectedCards) : null,
        model: finalModel,
      },
      select: { id: true },
    });

    await prisma.unifyThread.update({
      where: { id: thread.id },
      data: {
        updatedAt: new Date(),
        model: finalModel,
      },
    });

    emit({
      event: "done",
      data: {
        messageId: savedAssistant.id,
        model: finalModel,
        usage: totalUsage,
      },
    });
  } catch (error) {
    if (error instanceof UnifyProviderError) {
      const code =
        error.code === "not_configured"
          ? "OPENROUTER_NOT_CONFIGURED"
          : error.code.toUpperCase();
      const actionUrl =
        error.code === "not_configured" ||
        error.code === "unauthorized" ||
        error.code === "payment_required"
          ? "/dashboard/settings"
          : undefined;
      emit({
        event: "error",
        data: { code, message: error.message, actionUrl },
      });
      return;
    }

    console.error("[unify:agent] unexpected failure", error);
    emit({
      event: "error",
      data: {
        code: "INTERNAL_ERROR",
        message: "Unify encountered an unexpected error. Please try again.",
      },
    });
  }
}
