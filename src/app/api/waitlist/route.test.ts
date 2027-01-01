import { beforeEach, describe, expect, it, vi } from "vitest";

const { storedEmails, findUniqueMock, createMock } = vi.hoisted(() => {
  const map = new Map<string, { id: string; email: string; source: string | null }>();
  const findUnique = vi.fn(async ({ where }: { where: { email: string } }) => {
    return map.get(where.email) ?? null;
  });
  const create = vi.fn(
    async ({ data }: { data: { email: string; source?: string } }) => {
      if (map.has(data.email)) {
        const err = Object.assign(new Error("Unique constraint failed"), {
          code: "P2002",
        });
        throw err;
      }
      const row = {
        id: `wl_${map.size + 1}`,
        email: data.email,
        source: data.source ?? null,
      };
      map.set(data.email, row);
      return row;
    }
  );
  return { storedEmails: map, findUniqueMock: findUnique, createMock: create };
});

vi.mock("@/lib/prisma", () => ({
  prisma: {
    waitlistEntry: {
      findUnique: findUniqueMock,
      create: createMock,
    },
  },
}));

import { POST } from "./route";

function makeRequest(body: unknown) {
  return new Request("http://localhost:3001/api/waitlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/waitlist", () => {
  beforeEach(() => {
    storedEmails.clear();
    findUniqueMock.mockClear();
    createMock.mockClear();
  });

  it("rejects malformed JSON with 400", async () => {
    const res = await POST(makeRequest("{invalid-json"));
    const data = await res.json();
    expect(res.status).toBe(400);
    expect(data.ok).toBe(false);
    expect(data.error).toBeTruthy();
    expect(createMock).not.toHaveBeenCalled();
  });

  it("rejects empty or invalid email addresses with 400", async () => {
    const emptyRes = await POST(makeRequest({ email: "   " }));
    expect(emptyRes.status).toBe(400);
    const emptyData = await emptyRes.json();
    expect(emptyData.ok).toBe(false);

    const invalidRes = await POST(makeRequest({ email: "not-an-email" }));
    expect(invalidRes.status).toBe(400);
    const invalidData = await invalidRes.json();
    expect(invalidData.ok).toBe(false);
    expect(invalidData.error).toMatch(/valid email/i);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("persists a normalized email in Prisma and handles duplicate signups idempotently", async () => {
    const uniqueEmail = "Founder+Sync@Example.com";
    const firstRes = await POST(
      makeRequest({ email: `  ${uniqueEmail}  `, source: "vitest" })
    );
    const firstData = await firstRes.json();
    expect(firstRes.status).toBe(201);
    expect(firstData.ok).toBe(true);
    expect(firstData.alreadyJoined).toBe(false);
    expect(firstData.email).toBe("founder+sync@example.com");
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith({
      data: { email: "founder+sync@example.com", source: "vitest" },
    });

    const dupRes = await POST(makeRequest({ email: "FOUNDER+SYNC@EXAMPLE.COM" }));
    const dupData = await dupRes.json();
    expect(dupRes.status).toBe(200);
    expect(dupData.ok).toBe(true);
    expect(dupData.alreadyJoined).toBe(true);
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it("treats concurrent Prisma P2002 unique constraint races as alreadyJoined", async () => {
    findUniqueMock.mockResolvedValueOnce(null);
    createMock.mockRejectedValueOnce(
      Object.assign(new Error("Unique constraint failed"), { code: "P2002" })
    );

    const res = await POST(makeRequest({ email: "race@example.com" }));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.ok).toBe(true);
    expect(data.alreadyJoined).toBe(true);
  });
});
