import "server-only";

import { z } from "zod";

import { listConnections } from "@/lib/connections/repo";
import {
  ConnectionNeedsReauthError,
  getUsableAccessToken,
} from "@/lib/connections/tokens";
import { CAPABILITIES } from "@/lib/platforms/capabilities";
import {
  buildAccountSnapshot,
  type AccountSnapshot,
} from "@/lib/platforms/snapshot";
import {
  fetchOwnPosts,
  fetchProfile,
  RedditApiError,
} from "@/lib/reddit/api";
import {
  fetchChannelOverview,
  fetchRecentVideos,
  YouTubeApiError,
} from "@/lib/youtube/api";
import { bucketOf, formatMix, median } from "@/lib/youtube/insights";
import { getUsageSummary } from "@/lib/youtube/usage";
import type { Connection } from "@/types/connections";

import { defineUnifyTool } from "../types";
import {
  checkPostgresReady,
  findConnectedPlatform,
  needsReauthResult,
  notConnectedResult,
  truncateText,
} from "./helpers";

interface RedditOverviewSummary {
  connectionId: string;
  username: string;
  totalKarma: number;
  linkKarma: number;
  commentKarma: number;
  profileUrl: string;
  recentPostsCount: number;
  recentPosts: {
    id: string;
    title: string;
    subreddit: string;
    score: number;
    comments: number;
    permalink: string;
    createdAt: string;
  }[];
  missingScopes: string[];
}

async function buildRedditAnalyticsOverlay(
  userId: string,
  connection: Connection
): Promise<{
  snapshot: AccountSnapshot;
  overview: RedditOverviewSummary | null;
}> {
  const base = {
    connectionId: connection.id,
    platform: connection.platform,
    handle: connection.handle,
    displayName: connection.displayName,
    avatarUrl: connection.avatarUrl,
    isPrimary: connection.isPrimary,
  };

  if (connection.status !== "connected") {
    return {
      snapshot: {
        ...base,
        state: connection.status === "expired" || connection.status === "revoked" ? "needs_reauth" : "error",
        reason: connection.statusDetail ?? `Reddit connection is currently ${connection.status}.`,
        remedy: "Reconnect Reddit from Connections.",
        metrics: [],
        recent: [],
      },
      overview: null,
    };
  }

  if (!connection.grantedScopes.includes("identity")) {
    return {
      snapshot: {
        ...base,
        state: "no_analytics",
        reason: 'Reading Reddit karma and profile requires the "identity" OAuth scope, which was not granted.',
        remedy: "Reconnect Reddit with identity and history permissions.",
        metrics: [],
        recent: [],
      },
      overview: null,
    };
  }

  try {
    const accessToken = await getUsableAccessToken(userId, connection.id);
    const { profile } = await fetchProfile(accessToken);

    const missingScopes: string[] = [];
    let recentPosts: RedditOverviewSummary["recentPosts"] = [];

    if (connection.grantedScopes.includes("history")) {
      try {
        const own = await fetchOwnPosts(accessToken, profile.username, 15);
        recentPosts = own.posts.slice(0, 5).map((p) => ({
          id: p.id,
          title: truncateText(p.title, 160),
          subreddit: p.subreddit,
          score: p.score,
          comments: p.comments,
          permalink: p.permalink,
          createdAt: p.createdAt,
        }));
      } catch (error) {
        console.error("[unify:analytics] reddit history fetch failed", error);
      }
    } else {
      missingScopes.push("history");
    }

    const overview: RedditOverviewSummary = {
      connectionId: connection.id,
      username: profile.username,
      totalKarma: profile.totalKarma,
      linkKarma: profile.linkKarma,
      commentKarma: profile.commentKarma,
      profileUrl: `https://www.reddit.com/user/${encodeURIComponent(profile.username)}`,
      recentPostsCount: recentPosts.length,
      recentPosts,
      missingScopes,
    };

    const snapshot: AccountSnapshot = {
      ...base,
      handle: `u/${profile.username}`,
      displayName: `u/${profile.username}`,
      state: "ok",
      reason:
        "Reddit exposes karma and your submission history, but does not provide reach/impressions via API.",
      remedy: null,
      metrics: [
        {
          key: "total_karma",
          label: "Total karma",
          value: profile.totalKarma,
          kind: "count",
          note: null,
        },
        {
          key: "link_karma",
          label: "Post karma",
          value: profile.linkKarma,
          kind: "count",
          note: null,
        },
        {
          key: "comment_karma",
          label: "Comment karma",
          value: profile.commentKarma,
          kind: "count",
          note: null,
        },
      ],
      recent: recentPosts.map((p) => ({
        id: p.id,
        title: p.title,
        publishedAt: p.createdAt,
        url: p.permalink,
        primaryMetric: p.score,
        primaryMetricLabel: "upvotes",
      })),
    };

    return { snapshot, overview };
  } catch (error) {
    if (error instanceof ConnectionNeedsReauthError) {
      return {
        snapshot: {
          ...base,
          state: "needs_reauth",
          reason: "The stored Reddit credentials no longer work.",
          remedy: "Reconnect Reddit from Connections.",
          metrics: [],
          recent: [],
        },
        overview: null,
      };
    }

    const reason =
      error instanceof RedditApiError
        ? error.message
        : "Reddit overview could not be loaded.";
    return {
      snapshot: {
        ...base,
        state: "error",
        reason,
        remedy: null,
        metrics: [],
        recent: [],
      },
      overview: null,
    };
  }
}

export const getWorkspaceAnalyticsTool = defineUnifyTool({
  name: "get_workspace_analytics",
  description:
    "Fetch live cross-platform analytics snapshots for connected Growth Engine accounts (YouTube channel metrics, X public audience metrics, Reddit karma & recent posts) while honestly preserving platform API-tier caveats (e.g. no_analytics for LinkedIn, Facebook, Instagram).",
  category: "analytics",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    platform: z
      .enum(["youtube", "reddit", "x", "linkedin", "instagram", "facebook"])
      .optional()
      .describe("Optional single platform to inspect"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Workspace analytics");
    if (pgError) return pgError;

    const allConnections = await listConnections(ctx.userId);
    const connections = input.platform
      ? allConnections.filter((c) => c.platform === input.platform)
      : allConnections;

    if (connections.length === 0) {
      return notConnectedResult(
        input.platform ?? "social platform",
        input.platform
          ? `No ${input.platform} account is connected yet.`
          : "No social accounts are connected in the Growth Engine yet. Connect YouTube, Reddit, or X to see live analytics."
      );
    }

    const settled = await Promise.allSettled(
      connections.map(async (connection) => {
        if (connection.platform === "reddit") {
          return buildRedditAnalyticsOverlay(ctx.userId, connection);
        }
        const snapshot = await buildAccountSnapshot(ctx.userId, connection);
        return { snapshot, overview: null as RedditOverviewSummary | null };
      })
    );

    const accounts: AccountSnapshot[] = [];
    let redditOverview: RedditOverviewSummary | null = null;

    for (const [index, result] of settled.entries()) {
      const connection = connections[index];
      if (result.status === "fulfilled") {
        const snap = result.value.snapshot;
        accounts.push({
          ...snap,
          recent: snap.recent.slice(0, 5).map((item) => ({
            ...item,
            title: truncateText(item.title, 160),
          })),
        });
        if (result.value.overview && !redditOverview) {
          redditOverview = result.value.overview;
        }
        continue;
      }

      console.error(
        `[unify:get_workspace_analytics] snapshot failed for ${connection.platform}`,
        result.reason
      );
      accounts.push({
        connectionId: connection.id,
        platform: connection.platform,
        handle: connection.handle,
        displayName: connection.displayName,
        avatarUrl: connection.avatarUrl,
        isPrimary: connection.isPrimary,
        state: "error",
        reason: "Could not read metrics for this account.",
        remedy: null,
        metrics: [],
        recent: [],
      });
    }

    const reportingAccounts = accounts.filter((a) => a.state === "ok");
    const audienceMetrics = reportingAccounts
      .map((a) =>
        a.metrics.find((m) => m.key === "subscribers" || m.key === "followers")
      )
      .filter((m): m is NonNullable<typeof m> => m !== undefined && m.value !== null);

    const totals = {
      connectedAccounts: accounts.length,
      reportingAccounts: reportingAccounts.length,
      noAnalyticsAccounts: accounts.filter((a) => a.state === "no_analytics").length,
      needsReauthAccounts: accounts.filter((a) => a.state === "needs_reauth").length,
      audience: audienceMetrics.reduce((sum, m) => sum + (m.value ?? 0), 0),
      audienceFrom: audienceMetrics.length,
      redditKarma: redditOverview?.totalKarma ?? null,
    };

    const platformCaveats = Object.fromEntries(
      [...new Set(accounts.map((a) => a.platform))].map((platform) => [
        platform,
        {
          audience: CAPABILITIES[platform].audience,
          ownContent: CAPABILITIES[platform].ownContent,
          reach: CAPABILITIES[platform].reach,
          reason: CAPABILITIES[platform].reason,
          remedy: CAPABILITIES[platform].remedy,
        },
      ])
    );

    const data = {
      accounts,
      totals,
      redditOverview,
      platformCaveats,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "analytics_snapshot",
        title: "Workspace Analytics Snapshot",
        subtitle: `${totals.reportingAccounts} of ${totals.connectedAccounts} connected account${totals.connectedAccounts === 1 ? "" : "s"} reporting live numbers`,
        data,
      },
      deepLink: {
        label: "Open Analytics",
        href: "/dashboard/analytics",
      },
    };
  },
});

export const getYoutubeChannelAnalyticsTool = defineUnifyTool({
  name: "get_youtube_channel_analytics",
  description:
    "Fetch live YouTube channel statistics (subscribers, lifetime views, video count), format mix (Shorts vs Mid vs Long), median views, recent uploads, and current daily YouTube API quota usage.",
  category: "youtube",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(20)
      .default(12)
      .describe("Number of recent uploads to analyze (default 12, max 20)"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "YouTube channel analytics");
    if (pgError) return pgError;

    const youtube = await findConnectedPlatform(ctx.userId, "youtube");
    if (!youtube) {
      return notConnectedResult("YouTube");
    }

    const usageBefore = await getUsageSummary();
    if (usageBefore && usageBefore.todayUnits >= usageBefore.dailyLimit) {
      return {
        ok: false,
        code: "QUOTA_EXCEEDED",
        message: `Daily YouTube API quota is exhausted (${usageBefore.todayUnits.toLocaleString()}/${usageBefore.dailyLimit.toLocaleString()} units used). Quota resets at midnight Pacific.`,
        actionUrl: "/dashboard/analytics",
      };
    }

    try {
      const accessToken = await getUsableAccessToken(ctx.userId, youtube.id);
      const channel = await fetchChannelOverview(accessToken);

      if (!channel) {
        return {
          ok: false,
          code: "NO_CHANNEL",
          message:
            "The connected Google account has no YouTube channel. Create a channel or connect a different Google account.",
          actionUrl: "/dashboard/connections",
        };
      }

      const videos = channel.uploadsPlaylistId
        ? await fetchRecentVideos(accessToken, channel.uploadsPlaylistId, input.limit)
        : [];

      const formats = formatMix(videos);
      const medianViews = median(videos.map((v) => v.views));
      const usage = (await getUsageSummary()) ?? usageBefore;

      const recentVideos = videos.map((v) => ({
        id: v.id,
        title: truncateText(v.title, 160),
        url: `https://www.youtube.com/watch?v=${v.id}`,
        publishedAt: v.publishedAt,
        views: v.views,
        likes: v.likes,
        comments: v.comments,
        durationSeconds: v.durationSeconds,
        format: bucketOf(v),
      }));

      const data = {
        channel: {
          id: channel.id,
          title: channel.title,
          customUrl: channel.customUrl,
          createdAt: channel.createdAt,
          subscribers: channel.subscribers,
          views: channel.views,
          videos: channel.videos,
        },
        sampleSize: recentVideos.length,
        medianViews,
        formats,
        recentVideos,
        quota: usage
          ? {
              todayUnits: usage.todayUnits,
              dailyLimit: usage.dailyLimit,
              remainingUnits: Math.max(0, usage.dailyLimit - usage.todayUnits),
              cacheHitsToday: usage.cacheHitsToday,
            }
          : null,
      };

      return {
        ok: true,
        data,
        uiCard: {
          type: "youtube_analytics",
          title: channel.title,
          subtitle: `${channel.subscribers.toLocaleString()} subscribers · ${channel.views.toLocaleString()} lifetime views`,
          data,
        },
        deepLink: {
          label: "Open YouTube Analytics",
          href: "/dashboard/analytics",
        },
      };
    } catch (error) {
      if (error instanceof ConnectionNeedsReauthError) {
        return needsReauthResult("YouTube");
      }
      if (error instanceof YouTubeApiError) {
        return {
          ok: false,
          code: error.reason === "quotaExceeded" ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
          message: error.message,
          actionUrl: "/dashboard/analytics",
        };
      }
      throw error;
    }
  },
});

export const ANALYTICS_TOOLS = [
  getWorkspaceAnalyticsTool,
  getYoutubeChannelAnalyticsTool,
];
