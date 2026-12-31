import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import {
  isAllowedUnifyOrigin,
  rejectPendingAction,
} from "@/lib/unify/actions";
import { resolveUnifyContext } from "@/lib/unify/context";

export const dynamic = "force-dynamic";

const rejectBodySchema = z
  .object({
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ actionId: string }> }
) {
  if (!isAllowedUnifyOrigin(request)) {
    return NextResponse.json(
      { ok: false, code: "forbidden", error: "Cross-site request blocked." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { actionId } = await params;
  if (!actionId || actionId.trim().length === 0) {
    return NextResponse.json(
      { ok: false, code: "invalid_input", error: "Missing actionId." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let reason: string | undefined;
  const rawText = await request.text();
  if (rawText.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { ok: false, code: "invalid_input", error: "Invalid JSON body." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const parsed = rejectBodySchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          code: "invalid_input",
          error: parsed.error.issues[0]?.message ?? "Invalid request payload.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    reason = parsed.data.reason;
  }

  try {
    const ctx = await resolveUnifyContext();
    const outcome = await rejectPendingAction(actionId, ctx, reason);

    if (!outcome.ok) {
      return NextResponse.json(
        { ok: false, code: outcome.code, error: outcome.error },
        { status: outcome.httpStatus, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: outcome.status,
        actionId: outcome.actionId,
        toolName: outcome.toolName,
        reason: outcome.reason,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:unify:actions:reject]", error);
    return NextResponse.json(
      { ok: false, code: "execution_failed", error: "Could not reject action." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
