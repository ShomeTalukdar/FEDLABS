import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isAllowedUnifyOrigin } from "@/lib/unify/actions";
import { resolveUnifyContext } from "@/lib/unify/context";
import { ALLOWED_UNIFY_MODELS } from "@/lib/unify/system-prompt";
import { createUnifyThread, listUnifyThreads } from "@/lib/unify/threads";

export const dynamic = "force-dynamic";

const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  model: z.enum(ALLOWED_UNIFY_MODELS).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveUnifyContext();
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? 50);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
    const threads = await listUnifyThreads(ctx, limit);

    return NextResponse.json(
      { threads },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:unify:threads:GET]", error);
    return NextResponse.json(
      { error: "Could not list Unify threads." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAllowedUnifyOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-site request blocked." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let input: z.infer<typeof createThreadSchema> = {};
  const rawText = await request.text();
  if (rawText.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const parsed = createThreadSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    input = parsed.data;
  }

  try {
    const ctx = await resolveUnifyContext();
    const thread = await createUnifyThread(ctx, input);
    return NextResponse.json(
      { thread },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:unify:threads:POST]", error);
    return NextResponse.json(
      { error: "Could not create Unify thread." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
