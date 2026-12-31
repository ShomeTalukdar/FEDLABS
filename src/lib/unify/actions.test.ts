import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  isDatabaseConfigured: vi.fn(() => true),
  listConnections: vi.fn(),
  enqueuePost: vi.fn(),
  rateLimitBlock: vi.fn(),
  createWatch: vi.fn(),
  createAndSendWorkspaceInvitation: vi.fn(),
  resolveUnifyContext: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: mocks.isDatabaseConfigured,
}));

vi.mock("@/lib/connections/repo", () => ({
  listConnections: mocks.listConnections,
}));

vi.mock("@/lib/reddit/queue", () => ({
  RATE_LIMITS: {
    minMinutesBetweenPosts: 10,
    minMinutesPerSubreddit: 180,
    maxPerDay: 10,
  },
  enqueuePost: mocks.enqueuePost,
  rateLimitBlock: mocks.rateLimitBlock,
  listQueue: vi.fn(),
  stuckPosts: vi.fn(),
}));

vi.mock("@/lib/reddit/watches", () => ({
  createWatch: mocks.createWatch,
  listWatches: vi.fn(),
}));

vi.mock("@/lib/invitations", async () => {
  const actual = await vi.importActual<typeof import("@/lib/invitations")>(
    "@/lib/invitations"
  );
  return {
    ...actual,
    createAndSendWorkspaceInvitation: mocks.createAndSendWorkspaceInvitation,
  };
});

vi.mock("@/lib/unify/context", () => ({
  resolveUnifyContext: mocks.resolveUnifyContext,
}));

import { POST as confirmRoute } from "@/app/api/unify/actions/[actionId]/confirm/route";
import { POST as rejectRoute } from "@/app/api/unify/actions/[actionId]/reject/route";
import { prisma } from "@/lib/prisma";

import {
  confirmPendingAction,
  gateAndDispatchToolCall,
  rejectPendingAction,
} from "./actions";
import type { UnifyContext } from "./types";

const baseCtx: UnifyContext = {
  workspaceId: "ws_1",
  workspaceName: "FED Labs Workspace",
  prismaUserId: "user_admin",
  userId: "00000000-0000-5000-8000-000000000001",
  postgresReady: true,
  threadId: "thread_1",
};

const adminMember = {
  id: "wm_1",
  workspaceId: "ws_1",
  userId: "user_admin",
  role: "ADMIN",
  permissions: "{}",
  workspace: { id: "ws_1", name: "FED Labs Workspace", ownerId: "user_admin" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isDatabaseConfigured.mockReturnValue(true);
  mocks.resolveUnifyContext.mockResolvedValue(baseCtx);
  mocks.rateLimitBlock.mockResolvedValue(null);
  mocks.listConnections.mockResolvedValue([]);

  vi.mocked(prisma.workspaceMember.findUnique).mockResolvedValue(adminMember as never);
  vi.mocked(prisma.workspaceMember.findMany).mockResolvedValue([] as never);
  vi.mocked(prisma.role.findUnique).mockResolvedValue(null as never);
  vi.mocked(prisma.activityLog.create).mockResolvedValue({ id: "act_1" } as never);
  vi.mocked(prisma.notification.create).mockResolvedValue({ id: "notif_1" } as never);
  vi.mocked(prisma.unifyMessage.create).mockResolvedValue({ id: "msg_1" } as never);
});

describe("Tier-2 draft_write tools (auto-execute + ActivityLog)", () => {
  it("create_content_draft creates a real Prisma ContentPost and logs POST_CREATED with source=unify", async () => {
    const createdAt = new Date("2026-12-31T16:00:00.000Z");
    vi.mocked(prisma.contentPost.create).mockResolvedValue({
      id: "post_draft_1",
      workspaceId: "ws_1",
      creatorId: "user_admin",
      reviewerId: null,
      name: "Unify Launch Draft",
      caption: "We built Unify for founders.",
      mediaUrls: "[]",
      platforms: JSON.stringify(["X", "LINKEDIN"]),
      selectedAccounts: "[]",
      status: "DRAFT",
      scheduledAt: null,
      createdAt,
      updatedAt: createdAt,
    } as never);

    const outcome = await gateAndDispatchToolCall(
      "create_content_draft",
      {
        name: "Unify Launch Draft",
        caption: "We built Unify for founders.",
        platforms: ["X", "LINKEDIN"],
        status: "DRAFT",
      },
      baseCtx
    );

    expect(outcome.kind).toBe("executed");
    if (outcome.kind !== "executed") return;
    expect(outcome.result.ok).toBe(true);
    if (!outcome.result.ok) return;

    expect(outcome.result.uiCard?.type).toBe("draft_created");
    expect(outcome.result.deepLink?.href).toBe("/dashboard/ws_1/content/post_draft_1");

    // Must NOT stage a pending action for Tier 2
    expect(prisma.unifyPendingAction.create).not.toHaveBeenCalled();

    // Must write ContentPost + ActivityLog with source: "unify"
    expect(prisma.contentPost.create).toHaveBeenCalledTimes(1);
    expect(prisma.activityLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          workspaceId: "ws_1",
          userId: "user_admin",
          type: "POST_CREATED",
          resourceType: "post",
          resourceId: "post_draft_1",
        }),
      })
    );
    const metaRaw = vi.mocked(prisma.activityLog.create).mock.calls[0][0].data.metadata;
    expect(JSON.parse(metaRaw as string)).toMatchObject({ source: "unify" });
  });

  it("create_reddit_watch requires non-empty topic and Postgres", async () => {
    const emptyTopicOutcome = await gateAndDispatchToolCall(
      "create_reddit_watch",
      { label: "Watch", topic: "   ", subreddits: ["SaaS"] },
      baseCtx
    );
    expect(emptyTopicOutcome.kind).toBe("denied");
    if (emptyTopicOutcome.kind === "denied") {
      expect(emptyTopicOutcome.result.code).toBe("invalid_input");
    }

    mocks.isDatabaseConfigured.mockReturnValue(false);
    const offlineOutcome = await gateAndDispatchToolCall(
      "create_reddit_watch",
      { label: "SaaS watch", topic: "churn", subreddits: ["SaaS"] },
      { ...baseCtx, postgresReady: false }
    );
    expect(offlineOutcome.kind).toBe("denied");
    if (offlineOutcome.kind === "denied") {
      expect(offlineOutcome.result.code).toBe("DB_UNCONFIGURED");
    }
    expect(mocks.createWatch).not.toHaveBeenCalled();
  });
});

describe("Tier-3 external_action gating (NEVER executes directly)", () => {
  it("approve_or_reject_post creates UnifyPendingAction and never writes PostApproval directly", async () => {
    vi.mocked(prisma.contentPost.findUnique).mockResolvedValue({
      id: "post_pending_1",
      workspaceId: "ws_1",
      name: "Launch Post",
      caption: "Shipping Unify today!",
      status: "PENDING_APPROVAL",
      reviewerId: "user_admin",
    } as never);

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    vi.mocked(prisma.unifyPendingAction.create).mockResolvedValue({
      id: "act_approve_1",
      threadId: "thread_1",
      workspaceId: "ws_1",
      userId: "user_admin",
      toolName: "approve_or_reject_post",
      argsJson: JSON.stringify({ postId: "post_pending_1", action: "approve", comment: "Looks great" }),
      summary: 'Approve post "Launch Post"',
      previewJson: "{}",
      status: "PENDING",
      expiresAt,
      createdAt: new Date(),
    } as never);

    const outcome = await gateAndDispatchToolCall(
      "approve_or_reject_post",
      { postId: "post_pending_1", action: "approve", comment: "Looks great" },
      baseCtx
    );

    expect(outcome.kind).toBe("approval_required");
    if (outcome.kind !== "approval_required") return;

    expect(outcome.modelResult).toMatchObject({
      ok: true,
      pendingApproval: true,
      actionId: "act_approve_1",
    });
    expect(outcome.sseEvent).toMatchObject({
      type: "approval_required",
      actionId: "act_approve_1",
      toolName: "approve_or_reject_post",
    });

    // CRITICAL: Must NEVER execute the underlying write directly.
    expect(prisma.postApproval.create).not.toHaveBeenCalled();
    expect(prisma.contentPost.updateMany).not.toHaveBeenCalled();
    expect(prisma.unifyPendingAction.create).toHaveBeenCalledTimes(1);
  });

  it("schedule_workspace_post preflight rejects non-APPROVED posts and disconnected social accounts", async () => {
    vi.mocked(prisma.contentPost.findUnique).mockResolvedValue({
      id: "post_draft_2",
      workspaceId: "ws_1",
      name: "Still a draft",
      caption: "Not approved yet",
      status: "DRAFT",
    } as never);

    const draftOutcome = await gateAndDispatchToolCall(
      "schedule_workspace_post",
      {
        postId: "post_draft_2",
        scheduledAt: "2027-01-05T10:00:00.000Z",
        socialAccountIds: ["sa_1"],
      },
      baseCtx
    );

    expect(draftOutcome.kind).toBe("denied");
    if (draftOutcome.kind === "denied") {
      expect(draftOutcome.result.code).toBe("CONFLICT");
    }
    expect(prisma.unifyPendingAction.create).not.toHaveBeenCalled();

    // Approved post, but social account is missing -> NOT_CONNECTED with accounts tab URL
    vi.mocked(prisma.contentPost.findUnique).mockResolvedValue({
      id: "post_approved_1",
      workspaceId: "ws_1",
      name: "Approved Post",
      caption: "Ready to schedule",
      status: "APPROVED",
    } as never);
    vi.mocked(prisma.socialAccount.findUnique).mockResolvedValue(null as never);

    const disconnectedOutcome = await gateAndDispatchToolCall(
      "schedule_workspace_post",
      {
        postId: "post_approved_1",
        scheduledAt: "2027-01-05T10:00:00.000Z",
        socialAccountIds: ["sa_missing"],
      },
      baseCtx
    );

    expect(disconnectedOutcome.kind).toBe("denied");
    if (disconnectedOutcome.kind === "denied") {
      expect(disconnectedOutcome.result.code).toBe("NOT_CONNECTED");
      expect(disconnectedOutcome.result.actionUrl).toBe(
        "/dashboard/ws_1/settings?tab=accounts"
      );
    }
    expect(prisma.unifyPendingAction.create).not.toHaveBeenCalled();
  });

  it("queue_reddit_post stages a pending action with rate-limit preview and never calls enqueuePost directly", async () => {
    mocks.listConnections.mockResolvedValue([
      {
        id: "conn_reddit_1",
        platform: "reddit",
        handle: "u/founder_dev",
        displayName: "u/founder_dev",
        avatarUrl: null,
        accountType: "personal",
        ownedBy: "You",
        isPrimary: true,
        status: "connected",
        grantedScopes: ["identity", "read", "submit"],
        connectedAt: "2026-12-01T00:00:00.000Z",
        lastSyncedAt: null,
        tokenExpiresAt: null,
        canAutoRenew: true,
      },
    ]);
    mocks.rateLimitBlock.mockResolvedValue("Waiting 5 more min between posts.");
    vi.mocked(prisma.unifyPendingAction.create).mockResolvedValue({
      id: "act_reddit_1",
      threadId: "thread_1",
      workspaceId: "ws_1",
      userId: "user_admin",
      toolName: "queue_reddit_post",
      argsJson: "{}",
      summary: 'Queue Reddit post "Launch notes" to r/SaaS (u/founder_dev)',
      previewJson: "{}",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      createdAt: new Date(),
    } as never);

    const outcome = await gateAndDispatchToolCall(
      "queue_reddit_post",
      {
        subreddit: "r/SaaS",
        title: "Launch notes",
        body: "Here is what we learned.",
        scheduledFor: "2027-01-02T15:00:00.000Z",
      },
      baseCtx
    );

    expect(outcome.kind).toBe("approval_required");
    expect(mocks.enqueuePost).not.toHaveBeenCalled();
    expect(prisma.unifyPendingAction.create).toHaveBeenCalledTimes(1);
  });
});

describe("Confirm & Reject HTTP endpoints (idempotency, overrides, expiration)", () => {
  it("confirming once executes with edited overrides; confirming twice returns 409 Conflict", async () => {
    let currentStatus = "PENDING";
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
    const storedArgs = {
      subreddit: "SaaS",
      title: "Original Title",
      body: "Original Body",
      scheduledFor: "2027-01-02T15:00:00.000Z",
    };

    vi.mocked(prisma.unifyPendingAction.findUnique).mockImplementation(
      (async () => ({
        id: "act_idemp_1",
        threadId: "thread_1",
        workspaceId: "ws_1",
        userId: "user_admin",
        toolName: "queue_reddit_post",
        argsJson: JSON.stringify(storedArgs),
        summary: 'Queue Reddit post "Original Title" to r/SaaS',
        previewJson: "{}",
        status: currentStatus,
        expiresAt,
        createdAt: new Date(),
      })) as never
    );

    vi.mocked(prisma.unifyPendingAction.updateMany).mockImplementation((async (args: {
      where: { status?: string };
      data: { status?: string };
    }) => {
      if (args.where.status === currentStatus) {
        currentStatus = args.data.status ?? currentStatus;
        return { count: 1 };
      }
      return { count: 0 };
    }) as never);

    vi.mocked(prisma.unifyPendingAction.update).mockImplementation((async (args: {
      data: { status?: string };
    }) => {
      if (args.data.status) currentStatus = args.data.status;
      return { id: "act_idemp_1", status: currentStatus };
    }) as never);

    mocks.listConnections.mockResolvedValue([
      {
        id: "conn_reddit_1",
        platform: "reddit",
        handle: "u/founder_dev",
        displayName: "u/founder_dev",
        avatarUrl: null,
        accountType: "personal",
        ownedBy: "You",
        isPrimary: true,
        status: "connected",
        grantedScopes: ["identity", "read", "submit"],
        connectedAt: "2026-12-01T00:00:00.000Z",
        lastSyncedAt: null,
        tokenExpiresAt: null,
        canAutoRenew: true,
      },
    ]);
    mocks.enqueuePost.mockResolvedValue({
      id: "rq_1",
      connectionId: "conn_reddit_1",
      subreddit: "SaaS",
      title: "Edited Title",
      body: "Original Body",
      flairId: null,
      scheduledFor: "2027-01-03T12:00:00.000Z",
      status: "queued",
      attempts: 0,
      providerUrl: null,
      lastError: null,
      createdAt: "2026-12-31T16:00:00.000Z",
      postedAt: null,
    });

    // First confirm with edited overrides -> 200 OK
    const req1 = new NextRequest(
      "http://localhost:3001/api/unify/actions/act_idemp_1/confirm",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          overrides: {
            title: "Edited Title",
            scheduledFor: "2027-01-03T12:00:00.000Z",
          },
        }),
      }
    );
    const res1 = await confirmRoute(req1, {
      params: Promise.resolve({ actionId: "act_idemp_1" }),
    });
    expect(res1.status).toBe(200);
    const json1 = await res1.json();
    expect(json1.ok).toBe(true);
    expect(json1.status).toBe("EXECUTED");
    expect(mocks.enqueuePost).toHaveBeenCalledTimes(1);
    expect(mocks.enqueuePost).toHaveBeenCalledWith(
      baseCtx.userId,
      expect.objectContaining({ title: "Edited Title" })
    );

    // Second confirm (double-click / replay) -> 409 Conflict, NEVER re-executes!
    const req2 = new NextRequest(
      "http://localhost:3001/api/unify/actions/act_idemp_1/confirm",
      { method: "POST" }
    );
    const res2 = await confirmRoute(req2, {
      params: Promise.resolve({ actionId: "act_idemp_1" }),
    });
    expect(res2.status).toBe(409);
    const json2 = await res2.json();
    expect(json2.ok).toBe(false);
    expect(json2.code).toBe("CONFLICT");
    expect(mocks.enqueuePost).toHaveBeenCalledTimes(1);
  });

  it("rejects expired actions cleanly with 410 Gone and never executes", async () => {
    vi.mocked(prisma.unifyPendingAction.findUnique).mockResolvedValue({
      id: "act_expired_1",
      threadId: "thread_1",
      workspaceId: "ws_1",
      userId: "user_admin",
      toolName: "invite_team_member",
      argsJson: JSON.stringify({ email: "teammate@example.com", role: "REVIEWER" }),
      summary: "Invite teammate@example.com",
      previewJson: "{}",
      status: "PENDING",
      expiresAt: new Date(Date.now() - 60_000),
      createdAt: new Date(Date.now() - 16 * 60_000),
    } as never);
    vi.mocked(prisma.unifyPendingAction.updateMany).mockResolvedValue({ count: 1 } as never);

    const confirmRes = await confirmPendingAction("act_expired_1", baseCtx);
    expect(confirmRes.ok).toBe(false);
    if (!confirmRes.ok) {
      expect(confirmRes.httpStatus).toBe(410);
      expect(confirmRes.code).toBe("EXPIRED");
    }
    expect(mocks.createAndSendWorkspaceInvitation).not.toHaveBeenCalled();

    const rejectRes = await rejectPendingAction("act_expired_1", baseCtx, "Too late");
    expect(rejectRes.ok).toBe(false);
    if (!rejectRes.ok) {
      expect(rejectRes.httpStatus).toBe(410);
      expect(rejectRes.code).toBe("EXPIRED");
    }
  });

  it("POST /api/unify/actions/[actionId]/reject marks REJECTED and records optional reason", async () => {
    vi.mocked(prisma.unifyPendingAction.findUnique).mockResolvedValue({
      id: "act_rej_1",
      threadId: "thread_1",
      workspaceId: "ws_1",
      userId: "user_admin",
      toolName: "invite_team_member",
      argsJson: JSON.stringify({ email: "x@example.com", role: "ADMIN" }),
      summary: "Invite x@example.com",
      previewJson: "{}",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      createdAt: new Date(),
    } as never);
    vi.mocked(prisma.unifyPendingAction.updateMany).mockResolvedValue({ count: 1 } as never);

    const req = new NextRequest(
      "http://localhost:3001/api/unify/actions/act_rej_1/reject",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Wrong email address" }),
      }
    );

    const res = await rejectRoute(req, {
      params: Promise.resolve({ actionId: "act_rej_1" }),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toMatchObject({
      ok: true,
      status: "REJECTED",
      actionId: "act_rej_1",
      reason: "Wrong email address",
    });
    expect(prisma.unifyPendingAction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "REJECTED",
          error: "Wrong email address",
        }),
      })
    );
  });
});
