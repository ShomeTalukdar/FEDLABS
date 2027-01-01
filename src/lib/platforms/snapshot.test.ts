import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  getUsableAccessTokenMock,
  fetchProfileMock,
  fetchOwnPostsMock,
} = vi.hoisted(() => ({
  getUsableAccessTokenMock: vi.fn(),
  fetchProfileMock: vi.fn(),
  fetchOwnPostsMock: vi.fn(),
}));

vi.mock("@/lib/connections/tokens", () => ({
  getUsableAccessToken: getUsableAccessTokenMock,
  ConnectionNeedsReauthError: class ConnectionNeedsReauthError extends Error {
    constructor(message = "Needs reauth") {
      super(message);
      this.name = "ConnectionNeedsReauthError";
    }
  },
}));

vi.mock("@/lib/reddit/api", () => {
  class MockRedditApiError extends Error {
    constructor(
      message: string,
      public readonly status: number,
      public readonly retryAfterSeconds: number | null = null
    ) {
      super(message);
      this.name = "RedditApiError";
    }
  }
  return {
    fetchProfile: fetchProfileMock,
    fetchOwnPosts: fetchOwnPostsMock,
    RedditApiError: MockRedditApiError,
  };
});

vi.mock("@/lib/youtube/api", () => ({
  fetchChannelOverview: vi.fn(),
  fetchRecentVideos: vi.fn(),
  YouTubeApiError: class YouTubeApiError extends Error {},
}));

import { RedditApiError } from "@/lib/reddit/api";
import type { Connection } from "@/types/connections";
import { buildAccountSnapshot } from "./snapshot";

function makeRedditConnection(overrides: Partial<Connection> = {}): Connection {
  return {
    id: "conn-reddit-1",
    platform: "reddit",
    handle: "u/founder_dev",
    displayName: "founder_dev",
    avatarUrl: null,
    accountType: "personal",
    ownedBy: "You",
    isPrimary: true,
    status: "connected",
    grantedScopes: ["identity", "history", "read"],
    connectedAt: "2026-01-01T00:00:00.000Z",
    lastSyncedAt: "2026-01-01T00:00:00.000Z",
    tokenExpiresAt: null,
    canAutoRenew: true,
    rateLimitResetAt: null,
    statusDetail: null,
    ...overrides,
  };
}

describe("buildAccountSnapshot (Reddit integration)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUsableAccessTokenMock.mockResolvedValue("reddit-access-token");
  });

  it("returns karma metrics and recent posts when identity and history scopes are granted", async () => {
    fetchProfileMock.mockResolvedValue({
      profile: {
        username: "founder_dev",
        totalKarma: 1420,
        linkKarma: 540,
        commentKarma: 880,
        accountCreatedAt: "2023-05-01T00:00:00.000Z",
      },
    });
    fetchOwnPostsMock.mockResolvedValue({
      posts: [
        {
          id: "p1",
          title: "How we unified marketing approvals",
          body: "",
          subreddit: "SaaS",
          author: "founder_dev",
          permalink: "https://www.reddit.com/r/SaaS/comments/p1/how_we_unified/",
          score: 87,
          comments: 19,
          upvoteRatio: 0.94,
          createdAt: "2026-03-10T10:00:00.000Z",
          flair: null,
          isSelfPost: true,
          stickied: false,
          nsfw: false,
        },
        {
          id: "p2",
          title: "Lessons from launching v1",
          body: "",
          subreddit: "startups",
          author: "founder_dev",
          permalink: "https://www.reddit.com/r/startups/comments/p2/lessons/",
          score: 42,
          comments: 8,
          upvoteRatio: 0.9,
          createdAt: "2026-03-08T12:00:00.000Z",
          flair: null,
          isSelfPost: true,
          stickied: false,
          nsfw: false,
        },
      ],
    });

    const snapshot = await buildAccountSnapshot("user-1", makeRedditConnection());

    expect(snapshot.state).toBe("ok");
    expect(snapshot.platform).toBe("reddit");
    expect(snapshot.handle).toBe("u/founder_dev");
    expect(snapshot.reason).toBeNull();
    expect(snapshot.metrics).toEqual([
      { key: "total_karma", label: "Total karma", value: 1420, kind: "count", note: null },
      { key: "link_karma", label: "Post karma", value: 540, kind: "count", note: null },
      { key: "comment_karma", label: "Comment karma", value: 880, kind: "count", note: null },
      {
        key: "recent_posts",
        label: "Recent posts",
        value: 2,
        kind: "count",
        note: "in last 25 submissions",
      },
    ]);
    expect(snapshot.recent).toHaveLength(2);
    expect(snapshot.recent[0]).toEqual({
      id: "p1",
      title: "How we unified marketing approvals",
      publishedAt: "2026-03-10T10:00:00.000Z",
      url: "https://www.reddit.com/r/SaaS/comments/p1/how_we_unified/",
      primaryMetric: 87,
      primaryMetricLabel: "score",
    });
  });

  it("degrades gracefully when history scope is missing while still reporting karma", async () => {
    fetchProfileMock.mockResolvedValue({
      profile: {
        username: "founder_dev",
        totalKarma: 310,
        linkKarma: 100,
        commentKarma: 210,
        accountCreatedAt: "2023-05-01T00:00:00.000Z",
      },
    });

    const snapshot = await buildAccountSnapshot(
      "user-1",
      makeRedditConnection({ grantedScopes: ["identity"] })
    );

    expect(fetchOwnPostsMock).not.toHaveBeenCalled();
    expect(snapshot.state).toBe("ok");
    expect(snapshot.reason).toMatch(/history scope/i);
    expect(snapshot.remedy).toMatch(/Reconnect Reddit/i);
    expect(snapshot.metrics.find((m) => m.key === "total_karma")?.value).toBe(310);
    expect(snapshot.metrics.find((m) => m.key === "recent_posts")?.value).toBeNull();
    expect(snapshot.recent).toEqual([]);
  });

  it("returns no_analytics honestly when identity scope was not granted", async () => {
    const snapshot = await buildAccountSnapshot(
      "user-1",
      makeRedditConnection({ grantedScopes: ["read"] })
    );

    expect(getUsableAccessTokenMock).not.toHaveBeenCalled();
    expect(snapshot.state).toBe("no_analytics");
    expect(snapshot.reason).toMatch(/identity/i);
    expect(snapshot.metrics).toEqual([]);
  });

  it("captures Reddit 429 rate limits cleanly without throwing", async () => {
    fetchProfileMock.mockRejectedValue(
      new RedditApiError("Rate limited", 429, 45)
    );

    const snapshot = await buildAccountSnapshot("user-1", makeRedditConnection());

    expect(snapshot.state).toBe("error");
    expect(snapshot.reason).toMatch(/rate limit/i);
    expect(snapshot.reason).toMatch(/45s/);
  });

  it("marks Reddit 401 failures as needs_reauth", async () => {
    fetchProfileMock.mockRejectedValue(new RedditApiError("Unauthorized", 401));

    const snapshot = await buildAccountSnapshot("user-1", makeRedditConnection());

    expect(snapshot.state).toBe("needs_reauth");
    expect(snapshot.remedy).toMatch(/Reconnect Reddit/i);
  });
});
