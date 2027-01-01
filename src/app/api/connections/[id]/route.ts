import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { deleteConnection } from "@/lib/connections/repo";
import { isDatabaseConfigured } from "@/lib/db/client";
import { isSameOrigin } from "@/lib/http/same-origin";

export const dynamic = "force-dynamic";

/** Disconnect an account. */
export async function DELETE(
  request: NextRequest,
  ctx: RouteContext<"/api/connections/[id]">
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-site request." }, { status: 403 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "PostgreSQL storage is not configured." },
      { status: 409 }
    );
  }

  const { id } = await ctx.params;

  try {
    const removed = await deleteConnection(await getCurrentUserId(), id);
    if (!removed) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    // The repository promotes another account to primary when the deleted one
    // held it, so a platform is never left without a primary.
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[api:connections:delete]", error);
    return NextResponse.json({ error: "Could not disconnect." }, { status: 500 });
  }
}
