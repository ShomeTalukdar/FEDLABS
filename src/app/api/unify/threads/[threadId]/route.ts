import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { isAllowedUnifyOrigin } from "@/lib/unify/actions";
import { resolveUnifyContext } from "@/lib/unify/context";
import {
  deleteUnifyThread,
  getUnifyThreadDetail,
  renameUnifyThread,
} from "@/lib/unify/threads";

export const dynamic = "force-dynamic";

const renameSchema = z.object({
  title: z.string().trim().min(1, "Title cannot be empty.").max(120),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  try {
    const { threadId } = await params;
    const ctx = await resolveUnifyContext({ threadId });
    const detail = await getUnifyThreadDetail(ctx, threadId);

    if (!detail) {
      return NextResponse.json(
        { error: "Thread not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(detail, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[api:unify:threads:id:GET]", error);
    return NextResponse.json(
      { error: "Could not load thread." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  if (!isAllowedUnifyOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-site request blocked." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid title." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { threadId } = await params;
    const ctx = await resolveUnifyContext({ threadId });
    const updated = await renameUnifyThread(ctx, threadId, parsed.data.title);

    if (!updated) {
      return NextResponse.json(
        { error: "Thread not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { thread: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:unify:threads:id:PATCH]", error);
    return NextResponse.json(
      { error: "Could not rename thread." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ threadId: string }> }
) {
  if (!isAllowedUnifyOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-site request blocked." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { threadId } = await params;
    const ctx = await resolveUnifyContext({ threadId });
    const deleted = await deleteUnifyThread(ctx, threadId);

    if (!deleted) {
      return NextResponse.json(
        { error: "Thread not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: true, deletedId: threadId },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:unify:threads:id:DELETE]", error);
    return NextResponse.json(
      { error: "Could not delete thread." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
