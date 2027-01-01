import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const waitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .max(254, "Email address is too long.")
    .email("Please enter a valid email address."),
  source: z.string().trim().max(64).optional(),
});

function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = waitlistSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Please enter a valid email address.";
    return NextResponse.json(
      { ok: false, error: firstIssue },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const source = parsed.data.source ?? "homepage-waitlist";

  try {
    const existing = await prisma.waitlistEntry.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    let alreadyJoined = Boolean(existing);

    if (!alreadyJoined) {
      try {
        await prisma.waitlistEntry.create({
          data: {
            email: normalizedEmail,
            source,
          },
        });
        console.info(
          `[waitlist] Early-access signup persisted (${source}): ${normalizedEmail}`
        );
      } catch (err) {
        if (isPrismaUniqueViolation(err)) {
          alreadyJoined = true;
        } else {
          throw err;
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        email: normalizedEmail,
        alreadyJoined,
        message: alreadyJoined
          ? "You're already on the Unify early-access waitlist."
          : "You're on the Unify early-access waitlist. We'll reach out soon.",
      },
      { status: alreadyJoined ? 200 : 201 }
    );
  } catch (error) {
    console.error("[waitlist] Failed to persist early-access signup:", error);
    return NextResponse.json(
      { ok: false, error: "Could not save your email right now. Please try again." },
      { status: 500 }
    );
  }
}
