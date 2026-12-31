import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isAllowedUnifyOrigin } from "@/lib/unify/actions";
import { formatSseEvent, runUnifyChatTurn } from "@/lib/unify/agent";
import { resolveUnifyContext } from "@/lib/unify/context";
import { ALLOWED_UNIFY_MODELS } from "@/lib/unify/system-prompt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const chatBodySchema = z.object({
  threadId: z.string().trim().min(1).max(120).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Message cannot be empty.")
    .max(12_000, "Message is too long."),
  model: z.enum(ALLOWED_UNIFY_MODELS).optional(),
});

export async function POST(request: NextRequest) {
  if (!isAllowedUnifyOrigin(request)) {
    return NextResponse.json(
      { ok: false, code: "FORBIDDEN", error: "Cross-site request blocked." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, code: "INVALID_INPUT", error: "Invalid JSON body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = chatBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_INPUT",
        error: parsed.error.issues[0]?.message ?? "Invalid chat request.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const ctx = await resolveUnifyContext({ threadId: parsed.data.threadId });
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const emit: Parameters<typeof runUnifyChatTurn>[0]["emit"] = (ev) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(formatSseEvent(ev)));
        } catch {
          closed = true;
        }
      };

      try {
        await runUnifyChatTurn({
          ctx,
          threadId: parsed.data.threadId,
          message: parsed.data.message,
          model: parsed.data.model,
          signal: request.signal,
          emit,
        });
      } catch (error) {
        console.error("[api:unify:chat] unhandled stream error", error);
        emit({
          event: "error",
          data: {
            code: "INTERNAL_ERROR",
            message: "Unify stream ended unexpectedly.",
          },
        });
      } finally {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // already closed by client abort
          }
        }
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
