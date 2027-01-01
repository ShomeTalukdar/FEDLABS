import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  isDatabaseConfigured: vi.fn(() => true),
  listConnections: vi.fn(),
  getUsableAccessToken: vi.fn(),
  buildAccountSnapshot: vi.fn(),
  searchPosts: vi.fn(),
  fetchOwnPosts: vi.fn(),
  fetchProfile: vi.fn(),
  fetchKarmaBreakdown: vi.fn(),
  listWatches: vi.fn(),
  listQueue: vi.fn(),
  stuckPosts: vi.fn(),
  rateLimitBlock: vi.fn(),
  fetchChannelOverview: vi.fn(),
  fetchRecentVideos: vi.fn(),
  fetchCategoryNames: vi.fn(),
  getTopicSample: vi.fn(),
  getUsageSummary: vi.fn(),
}));

vi.mock("@/lib/db/client", () => ({
  isDatabaseConfigured: mocks.isDatabaseConfigured,
}));

vi.mock("@/lib/connections/repo", () => ({
  listConnections: mocks.listConnections,
}));

vi.mock("@/lib/connections/tokens", () => {
  class ConnectionNeedsReauthError extends Error {
    constructor(msg = "reauth") {
      super(msg);
      this.name = "ConnectionNeedsReauthError";
    }
  }
  return {
    getUsableAccessToken: mocks.getUsableAccessToken,
    ConnectionNeedsReauthError,
  };
});

vi.mock("@/lib/platforms/snapshot", () => ({
  buildAccountSnapshot: mocks.buildAccountSnapshot,
}));

vi.mock("@/lib/reddit/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/reddit/api")>(
    "@/lib/reddit/api"
  );
  return {
    ...actual,
    searchPosts: mocks.searchPosts,
    fetchOwnPosts: mocks.fetchOwnPosts,
    fetchProfile: mocks.fetchProfile,
    fetchKarmaBreakdown: mocks.fetchKarmaBreakdown,
  };
});

vi.mock("@/lib/reddit/watches", () => ({
  listWatches: mocks.listWatches,
}));

vi.mock("@/lib/reddit/queue", () => ({
  RATE_LIMITS: {
    minMinutesBetweenPosts: 10,
    minMinutesPerSubreddit: 180,
    maxPerDay: 10,
  },
  listQueue: mocks.listQueue,
  stuckPosts: mocks.stuckPosts,
  rateLimitBlock: mocks.rateLimitBlock,
}));

vi.mock("@/lib/youtube/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/youtube/api")>(
    "@/lib/youtube/api"
  );
  return {
    ...actual,
    fetchChannelOverview: mocks.fetchChannelOverview,
    fetchRecentVideos: mocks.fetchRecentVideos,
    fetchCategoryNames: mocks.fetchCategoryNames,
  };
});

vi.mock("@/lib/youtube/sample", () => ({
  getTopicSample: mocks.getTopicSample,
}));

vi.mock("@/lib/youtube/usage", async () => {
  const actual = await vi.importActual<typeof import("@/lib/youtube/usage")>(
    "@/lib/youtube/usage"
  );
  return {
    ...actual,
    getUsageSummary: mocks.getUsageSummary,
  };
});

import { prisma } from "@/lib/prisma";
import { QuotaBudgetError } from "@/lib/youtube/usage";
import type { Connection } from "@/types/connections";

import type { UnifyContext } from "../types";
import {
  getWorkspaceAnalyticsTool,
  getYoutubeChannelAnalyticsTool,
} from "./analytics-tools";
import { getEcosystemStatusTool } from "./connections-tools";
import {
  getRedditOverviewTool,
  listRedditQueueTool,
  listRedditWatchesTool,
  searchRedditTrendsTool,
} from "./reddit-tools";
import {
  listCalendarEventsTool,
  listRecentActivityTool,
  listTeamMembersTool,
  listWorkspacePostsTool,
} from "./workspace-tools";
import { searchYoutubeTrendsTool } from "./youtube-tools";

const ctx: UnifyContext = {
  workspaceId: "ws_founder",
  workspaceName: "FED Labs Workspace",
  prismaUserId: "user_prisma_1",
  userId: "00000000-0000-5000-8000-000000000001",
  postgresReady: true,
};

const redditConn: Connection = {
  id: "conn_reddit",
  platform: "reddit",
  handle: "u/founder_dev",
  displayName: "u/founder_dev",
  avatarUrl: null,
  accountType: "personal",
  ownedBy: "You",
  isPrimary: true,
  status: "connected",
  grantedScopes: ["identity", "read", "history", "mysubreddits", "submit"],
  connectedAt: "2026-12-01T00:00:00.000Z",
  lastSyncedAt: "2026-12-30T00:00:00.000Z",
  tokenExpiresAt: null,
  canAutoRenew: true,
};

const youtubeConn: Connection = {
  id: "conn_yt",
  platform: "youtube",
  handle: "@fedlabs",
  displayName: "FED Labs",
  avatarUrl: null,
  accountType: "youtube_channel",
  ownedBy: "You",
  isPrimary: true,
  status: "connected",
  grantedScopes: ["https://www.googleapis.com/auth/youtube.readonly"],
  connectedAt: "2026-12-01T00:00:00.000Z",
  lastSyncedAt: "2026-12-30T00:00:00.000Z",
  tokenExpiresAt: null,
  canAutoRenew: true,
};

const linkedinConn: Connection = {
  id: "conn_li",
  platform: "linkedin",
  handle: "founder-dev",
  displayName: "Founder Dev",
  avatarUrl: null,
  accountType: "personal",
  ownedBy: "You",
  isPrimary: true,
  status: "connected",
  grantedScopes: ["openid", "profile", "w_member_social"],
  connectedAt: "2026-12-01T00:00:00.000Z",
  lastSyncedAt: null,
  tokenExpiresAt: null,
  canAutoRenew: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isDatabaseConfigured.mockReturnValue(true);
  mocks.listConnections.mockResolvedValue([]);
  mocks.getUsableAccessToken.mockResolvedValue("secret_access_token_xyz");
  mocks.getUsageSummary.mockResolvedValue({
    todayUnits: 120,
    dailyLimit: 10000,
    callsToday: 10,
    cacheHitsToday: 4,
    unitsSavedToday: 200,
    byEndpoint: [],
    last7Days: [],
  });
});

describe("DB_UNCONFIGURED graceful envelopes", () => {
  it("returns DB_UNCONFIGURED with settings actionUrl across all Postgres-backed tools", async () => {
    mocks.isDatabaseConfigured.mockReturnValue(false);
    const offlineCtx: UnifyContext = { ...ctx, postgresReady: false };

    const results = await Promise.all([
      getWorkspaceAnalyticsTool.execute(offlineCtx, {}),
      getYoutubeChannelAnalyticsTool.execute(offlineCtx, { limit: 10 }),
      searchRedditTrendsTool.execute(offlineCtx, {
        topic: "saas pricing",
        sort: "relevance",
        timeframe: "month",
        limit: 10,
      }),
      getRedditOverviewTool.execute(offlineCtx, { limit: 10 }),
      listRedditWatchesTool.execute(offlineCtx, { status: "all" }),
      listRedditQueueTool.execute(offlineCtx, { status: "all", limit: 15 }),
      searchYoutubeTrendsTool.execute(offlineCtx, { region: "IN", limit: 10 }),
    ]);

    for (const res of results) {
      expect(res.ok).toBe(false);
      if (res.ok) continue;
      expect(res.code).toBe("DB_UNCONFIGURED");
      expect(res.actionUrl).toBe("/dashboard/settings");
    }
    expect(mocks.listConnections).not.toHaveBeenCalled();
  });
});

describe("NOT_CONNECTED graceful envelopes", () => {
  it("returns NOT_CONNECTED with connections actionUrl when required OAuth platforms are missing", async () => {
    mocks.listConnections.mockResolvedValue([]);

    const results = await Promise.all([
      getWorkspaceAnalyticsTool.execute(ctx, {}),
      getYoutubeChannelAnalyticsTool.execute(ctx, { limit: 10 }),
      searchRedditTrendsTool.execute(ctx, {
        topic: "founder burnout",
        sort: "relevance",
        timeframe: "month",
        limit: 10,
      }),
      getRedditOverviewTool.execute(ctx, { limit: 10 }),
      searchYoutubeTrendsTool.execute(ctx, { region: "IN", limit: 10 }),
    ]);

    for (const res of results) {
      expect(res.ok).toBe(false);
      if (res.ok) continue;
      expect(res.code).toBe("NOT_CONNECTED");
      expect(res.actionUrl).toBe("/dashboard/connections");
    }
  });
});

describe("get_ecosystem_status & secret stripping", () => {
  it("merges Growth Engine and Prisma accounts and never leaks tokens", async () => {
    mocks.listConnections.mockResolvedValue([redditConn, youtubeConn]);
    vi.mocked(prisma.socialAccount.findMany).mockResolvedValue([
      {
        id: "sa_1",
        platform: "LINKEDIN",
        platformAccountId: "urn:li:person:1",
        accountName: "FED Labs",
        accountUsername: "fed-labs",
        status: "CONNECTED",
        scope: "w_member_social",
        tokenExpiresAt: null,
        createdAt: new Date("2026-12-10T00:00:00.000Z"),
        updatedAt: new Date("2026-12-10T00:00:00.000Z"),
        // Even if an unstripped mock returned tokens, our explicit mapper omits them.
        accessToken: "LEAKED_PRISMA_ACCESS_TOKEN",
        refreshToken: "LEAKED_PRISMA_REFRESH_TOKEN",
      } as never,
    ]);

    const res = await getEcosystemStatusTool.execute(ctx, {});
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain("LEAKED_PRISMA_ACCESS_TOKEN");
    expect(serialized).not.toContain("LEAKED_PRISMA_REFRESH_TOKEN");
    expect(serialized).not.toContain("secret_access_token_xyz");
    expect(res.uiCard?.type).toBe("ecosystem_status");
    expect(res.deepLink?.href).toBe("/dashboard/connections");

    const data = res.data as {
      summary: { postgresActive: boolean; growthConnectedCount: number; workspaceConnectedCount: number };
    };
    expect(data.summary.postgresActive).toBe(true);
    expect(data.summary.growthConnectedCount).toBe(2);
    expect(data.summary.workspaceConnectedCount).toBe(1);
  });

  it("still reads Prisma workspace accounts when Postgres is not configured", async () => {
    mocks.isDatabaseConfigured.mockReturnValue(false);
    vi.mocked(prisma.socialAccount.findMany).mockResolvedValue([]);

    const res = await getEcosystemStatusTool.execute(
      { ...ctx, postgresReady: false },
      {}
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(mocks.listConnections).not.toHaveBeenCalled();
    expect((res.data as { summary: { postgresActive: boolean } }).summary.postgresActive).toBe(false);
  });
});

describe("analytics & YouTube tools", () => {
  it("get_workspace_analytics combines buildAccountSnapshot, Reddit overview, and honest platform caveats", async () => {
    mocks.listConnections.mockResolvedValue([youtubeConn, linkedinConn, redditConn]);
    mocks.buildAccountSnapshot.mockImplementation(async (_uid: string, conn: Connection) => {
      if (conn.platform === "youtube") {
        return {
          connectionId: conn.id,
          platform: "youtube",
          handle: conn.handle,
          displayName: "FED Labs",
          avatarUrl: null,
          isPrimary: true,
          state: "ok",
          reason: null,
          remedy: null,
          metrics: [
            { key: "subscribers", label: "Subscribers", value: 4200, kind: "count", note: null },
          ],
          recent: [],
        };
      }
      return {
        connectionId: conn.id,
        platform: "linkedin",
        handle: conn.handle,
        displayName: conn.displayName,
        avatarUrl: null,
        isPrimary: true,
        state: "no_analytics",
        reason: "LinkedIn exposes no analytics to ordinary apps.",
        remedy: "Partner approval required.",
        metrics: [],
        recent: [],
      };
    });
    mocks.fetchProfile.mockResolvedValue({
      profile: {
        username: "founder_dev",
        totalKarma: 1850,
        linkKarma: 600,
        commentKarma: 1250,
        accountCreatedAt: "2022-01-01T00:00:00.000Z",
      },
      rateLimit: { remaining: 59, resetSeconds: 60, used: 1 },
    });
    mocks.fetchOwnPosts.mockResolvedValue({
      posts: [
        {
          id: "r1",
          title: "How we shipped Unify",
          body: "Details",
          subreddit: "SaaS",
          author: "founder_dev",
          permalink: "https://www.reddit.com/r/SaaS/comments/r1/how_we_shipped/",
          score: 84,
          comments: 19,
          upvoteRatio: 0.94,
          createdAt: "2026-12-20T12:00:00.000Z",
          flair: null,
          isSelfPost: true,
          stickied: false,
          nsfw: false,
        },
      ],
      rateLimit: { remaining: 58, resetSeconds: 60, used: 2 },
    });

    const res = await getWorkspaceAnalyticsTool.execute(ctx, {});
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.uiCard?.type).toBe("analytics_snapshot");
    expect(res.deepLink?.href).toBe("/dashboard/analytics");

    const data = res.data as {
      accounts: { platform: string; state: string }[];
      totals: { audience: number; redditKarma: number; noAnalyticsAccounts: number };
      redditOverview: { username: string; totalKarma: number } | null;
    };
    expect(data.totals.audience).toBe(4200);
    expect(data.totals.redditKarma).toBe(1850);
    expect(data.totals.noAnalyticsAccounts).toBe(1);
    expect(data.accounts.find((a) => a.platform === "linkedin")?.state).toBe("no_analytics");
    expect(data.redditOverview?.username).toBe("founder_dev");
    expect(JSON.stringify(res)).not.toContain("secret_access_token_xyz");
  });

  it("search_youtube_trends handles QuotaBudgetError cleanly", async () => {
    mocks.listConnections.mockResolvedValue([youtubeConn]);
    mocks.getTopicSample.mockRejectedValue(new QuotaBudgetError(8200, 2000));

    const res = await searchYoutubeTrendsTool.execute(ctx, {
      topic: "ai agents",
      region: "US",
      limit: 10,
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe("QUOTA_EXCEEDED");
  });
});

describe("Reddit tools", () => {
  it("search_reddit_trends runs pain-signal pipeline, caps posts to 15 and excerpts to 300 chars", async () => {
    mocks.listConnections.mockResolvedValue([redditConn]);
    const longBody = `I wish there was a tool that automates launch prep. ${"x".repeat(600)}`;
    const mockPosts = Array.from({ length: 20 }, (_, i) => ({
      id: `p_${i}`,
      title: `Post ${i}: frustrated with manual workflows`,
      body: longBody,
      subreddit: i % 2 === 0 ? "SaaS" : "startups",
      author: `author_${i}`,
      permalink: `https://www.reddit.com/r/SaaS/comments/p_${i}/post_${i}/`,
      score: 100 - i,
      comments: 15,
      upvoteRatio: 0.92,
      createdAt: "2026-12-28T10:00:00.000Z",
      flair: "Discussion",
      isSelfPost: true,
      stickied: false,
      nsfw: false,
    }));
    mocks.searchPosts.mockResolvedValue({
      posts: mockPosts,
      rateLimit: { remaining: 55, resetSeconds: 45, used: 5 },
    });
    mocks.fetchOwnPosts.mockResolvedValue({
      posts: [],
      rateLimit: { remaining: 54, resetSeconds: 45, used: 6 },
    });

    const res = await searchRedditTrendsTool.execute(ctx, {
      topic: "launch workflow",
      subreddits: ["r/SaaS", "startups"],
      sort: "relevance",
      timeframe: "month",
      limit: 15,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.uiCard?.type).toBe("reddit_evidence");
    expect(res.deepLink?.href).toBe("/dashboard/trends");

    const data = res.data as {
      topPosts: { excerpt: string; permalink: string }[];
      painSignals: { label: string }[];
      untrustedContentNotice: string;
    };
    expect(data.topPosts).toHaveLength(15);
    for (const post of data.topPosts) {
      expect(post.excerpt.length).toBeLessThanOrEqual(300);
      expect(post.permalink).toMatch(/^https:\/\/www\.reddit\.com\//);
    }
    expect(data.painSignals.length).toBeGreaterThan(0);
    expect(data.untrustedContentNotice).toMatch(/untrusted/i);
  });

  it("list_reddit_queue returns queue counts and rate-limit window status", async () => {
    mocks.listConnections.mockResolvedValue([redditConn]);
    mocks.listQueue.mockResolvedValue([
      {
        id: "q1",
        connectionId: "conn_reddit",
        subreddit: "SaaS",
        title: "Launch breakdown",
        body: "Body text",
        flairId: null,
        scheduledFor: "2026-12-31T18:00:00.000Z",
        status: "queued",
        attempts: 0,
        providerUrl: null,
        lastError: null,
        createdAt: "2026-12-31T10:00:00.000Z",
        postedAt: null,
      },
    ]);
    mocks.stuckPosts.mockResolvedValue([]);
    mocks.rateLimitBlock.mockResolvedValue("Posted 3 min ago; waiting 7 more min between posts.");

    const res = await listRedditQueueTool.execute(ctx, { status: "all", limit: 15 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.uiCard?.type).toBe("reddit_queue");
    const data = res.data as {
      rateLimitWindow: { canPostNow: boolean; activeBlock: string | null };
    };
    expect(data.rateLimitWindow.canPostNow).toBe(false);
    expect(data.rateLimitWindow.activeBlock).toContain("waiting 7 more min");
  });
});

describe("Prisma workspace read tools", () => {
  it("list_workspace_posts filters by platform and returns deep links per post", async () => {
    vi.mocked(prisma.contentPost.findMany).mockResolvedValue([
      {
        id: "post_1",
        name: "Launch Thread",
        caption: "We built Unify for founders.",
        platforms: JSON.stringify(["X", "LINKEDIN"]),
        mediaUrls: JSON.stringify(["/uploads/1.png"]),
        status: "DRAFT",
        scheduledAt: null,
        publishedAt: null,
        rejectedAt: null,
        rejectionReason: null,
        createdAt: new Date("2026-12-30T10:00:00.000Z"),
        updatedAt: new Date("2026-12-30T10:00:00.000Z"),
        creator: { id: "u1", name: "Alex", email: "alex@fedlabs.local" },
        reviewer: null,
      },
      {
        id: "post_2",
        name: "IG Carousel",
        caption: "Visual story",
        platforms: JSON.stringify(["INSTAGRAM"]),
        mediaUrls: JSON.stringify([]),
        status: "DRAFT",
        scheduledAt: null,
        publishedAt: null,
        rejectedAt: null,
        rejectionReason: null,
        createdAt: new Date("2026-12-29T10:00:00.000Z"),
        updatedAt: new Date("2026-12-29T10:00:00.000Z"),
        creator: { id: "u1", name: "Alex", email: "alex@fedlabs.local" },
        reviewer: null,
      },
    ] as never);

    const res = await listWorkspacePostsTool.execute(ctx, {
      status: "DRAFT",
      platform: "X",
      limit: 10,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.uiCard?.type).toBe("posts_list");
    const data = res.data as { posts: { id: string; href: string }[] };
    expect(data.posts).toHaveLength(1);
    expect(data.posts[0].id).toBe("post_1");
    expect(data.posts[0].href).toBe("/dashboard/ws_founder/content/post_1");
  });

  it("list_calendar_events merges CalendarEvents and scheduled ContentPosts chronologically", async () => {
    vi.mocked(prisma.calendarEvent.findMany).mockResolvedValue([
      {
        id: "ev_1",
        title: "Launch Sync",
        description: "Review copy",
        startTime: new Date("2027-01-02T14:00:00.000Z"),
        endTime: new Date("2027-01-02T15:00:00.000Z"),
        isAllDay: false,
        category: "MEETING",
        meetingUrl: "https://meet.google.com/abc",
        creator: { id: "u1", name: "Alex", email: "alex@fedlabs.local", image: null },
        attendees: [],
      },
    ] as never);
    vi.mocked(prisma.contentPost.findMany).mockResolvedValue([
      {
        id: "post_sched_1",
        name: "Day-1 Launch Tweet",
        caption: "Live today!",
        platforms: JSON.stringify(["X"]),
        status: "SCHEDULED",
        scheduledAt: new Date("2027-01-01T09:00:00.000Z"),
        creator: { id: "u1", name: "Alex", email: "alex@fedlabs.local" },
      },
    ] as never);

    const res = await listCalendarEventsTool.execute(ctx, {
      from: "2027-01-01T00:00:00.000Z",
      to: "2027-01-10T00:00:00.000Z",
      limit: 20,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const data = res.data as {
      items: { kind: string; id: string }[];
      eventCount: number;
      scheduledPostCount: number;
    };
    expect(data.eventCount).toBe(1);
    expect(data.scheduledPostCount).toBe(1);
    expect(data.items.map((i) => i.id)).toEqual(["post_sched_1", "ev_1"]);
  });

  it("list_team_members and list_recent_activity strip password hashes and secret metadata keys", async () => {
    vi.mocked(prisma.workspaceMember.findMany).mockResolvedValue([
      {
        id: "mem_1",
        userId: "u1",
        role: "ADMIN",
        department: "Growth",
        availability: "AVAILABLE",
        joinedAt: new Date("2026-12-01T00:00:00.000Z"),
        user: {
          id: "u1",
          name: "Alex",
          email: "alex@fedlabs.local",
          image: null,
          passwordHash: "$2b$10$SHOULD_NEVER_LEAK",
        },
      },
    ] as never);

    vi.mocked(prisma.activityLog.findMany).mockResolvedValue([
      {
        id: "act_1",
        type: "SOCIAL_ACCOUNT_CONNECTED",
        action: "Connected X account",
        resourceType: "socialAccount",
        resourceId: "sa_1",
        metadata: JSON.stringify({
          platform: "X",
          accessToken: "LEAKED_META_TOKEN",
          apiKey: "LEAKED_API_KEY",
        }),
        createdAt: new Date("2026-12-30T12:00:00.000Z"),
        user: { id: "u1", name: "Alex", email: "alex@fedlabs.local" },
      },
    ] as never);

    const [teamRes, actRes] = await Promise.all([
      listTeamMembersTool.execute(ctx, {}),
      listRecentActivityTool.execute(ctx, { limit: 10 }),
    ]);

    expect(teamRes.ok).toBe(true);
    expect(actRes.ok).toBe(true);
    expect(JSON.stringify(teamRes)).not.toContain("SHOULD_NEVER_LEAK");
    expect(JSON.stringify(actRes)).not.toContain("LEAKED_META_TOKEN");
    expect(JSON.stringify(actRes)).not.toContain("LEAKED_API_KEY");
  });
});
