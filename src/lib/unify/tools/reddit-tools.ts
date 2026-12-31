import "server-only";

import { z } from "zod";

import {
  ConnectionNeedsReauthError,
  getUsableAccessToken,
} from "@/lib/connections/tokens";
import {
  fetchKarmaBreakdown,
  fetchOwnPosts,
  fetchProfile,
  normaliseSubreddits,
  RedditApiError,
  searchPosts,
  type RedditPost,
  type SubredditKarma,
} from "@/lib/reddit/api";
import { DEFAULT_SUBREDDITS, presetById } from "@/lib/reddit/communities";
import {
  buildRedditBenchmark,
  buildRedditSnapshot,
  findPainSignals,
  sentimentBreakdown,
  topKeywords,
} from "@/lib/reddit/insights";
import {
  listQueue,
  RATE_LIMITS,
  rateLimitBlock,
  stuckPosts,
} from "@/lib/reddit/queue";
import { listWatches } from "@/lib/reddit/watches";

import { defineUnifyTool } from "../types";
import {
  checkPostgresReady,
  findConnectedPlatform,
  needsReauthResult,
  needsScopeResult,
  notConnectedResult,
  truncateText,
  UNTRUSTED_CONTENT_NOTICE,
} from "./helpers";

const MAX_REDDIT_POSTS = 15;
const MAX_EXCERPT_CHARS = 300;

function mapRedditError(error: unknown) {
  if (error instanceof ConnectionNeedsReauthError) {
    return needsReauthResult("Reddit");
  }
  if (error instanceof RedditApiError) {
    return {
      ok: false as const,
      code: error.status === 429 ? "RATE_LIMITED" : "UPSTREAM_ERROR",
      message: error.retryAfterSeconds
        ? `${error.message} (retry after ${error.retryAfterSeconds}s)`
        : error.message,
      actionUrl: "/dashboard/trends",
    };
  }
  return null;
}

export const searchRedditTrendsTool = defineUnifyTool({
  name: "search_reddit_trends",
  description:
    "Search Reddit discussions for a topic across founder or custom subreddits and run FedLabs' deterministic pain-signal, sentiment, keyword, and personal-benchmark analysis. Returns real Reddit permalinks and bounded excerpts.",
  category: "reddit",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    topic: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .describe("Topic, problem phrase, or competitor to research on Reddit"),
    subreddits: z
      .array(z.string().trim().min(1).max(50))
      .max(12)
      .optional()
      .describe("Optional subreddit list (e.g. ['SaaS', 'startups']). Defaults to founder subreddits."),
    preset: z
      .enum(["founders", "building", "marketing", "india", "students"])
      .optional()
      .describe("Optional curated subreddit preset when subreddits is omitted"),
    sort: z
      .enum(["relevance", "hot", "top", "new", "comments"])
      .default("relevance"),
    timeframe: z
      .enum(["hour", "day", "week", "month", "year", "all"])
      .default("month"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_REDDIT_POSTS)
      .default(10)
      .describe(`Maximum top posts to return (default 10, max ${MAX_REDDIT_POSTS})`),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Reddit trend search");
    if (pgError) return pgError;

    const reddit = await findConnectedPlatform(ctx.userId, "reddit");
    if (!reddit) {
      return notConnectedResult("Reddit");
    }

    if (!reddit.grantedScopes.includes("read")) {
      return needsScopeResult(
        "Reddit",
        "read",
        'Searching Reddit requires the "read" permission, which was not granted on this connection.'
      );
    }

    const rawSubs =
      input.subreddits && input.subreddits.length > 0
        ? input.subreddits
        : input.preset
          ? (presetById(input.preset) ?? [...DEFAULT_SUBREDDITS])
          : [...DEFAULT_SUBREDDITS];

    const multi = normaliseSubreddits(rawSubs);
    if (!multi) {
      return {
        ok: false,
        code: "invalid_input",
        message: "No valid subreddit names were provided.",
      };
    }
    const subList = multi.split("+");

    try {
      const accessToken = await getUsableAccessToken(ctx.userId, reddit.id);
      const { posts, rateLimit } = await searchPosts(accessToken, {
        query: input.topic,
        subreddits: subList,
        sort: input.sort,
        time: input.timeframe,
        limit: 75,
      });

      if (posts.length === 0) {
        const emptyData = {
          topic: input.topic,
          subreddits: subList,
          sort: input.sort,
          timeframe: input.timeframe,
          sampleSize: 0,
          totals: { posts: 0, score: 0, comments: 0 },
          medians: { score: 0, comments: 0 },
          sentiment: [],
          keywords: [],
          painSignals: [],
          topPosts: [],
          benchmark: null,
          rateLimit,
        };
        return {
          ok: true,
          data: emptyData,
          uiCard: {
            type: "reddit_evidence",
            title: `Reddit Research: "${input.topic}"`,
            subtitle: `No matching posts found across r/${subList.join(", r/")}`,
            data: emptyData,
          },
          deepLink: {
            label: "Explore Reddit Trends",
            href: "/dashboard/trends",
          },
        };
      }

      let ownPosts: RedditPost[] = [];
      if (reddit.grantedScopes.includes("history")) {
        try {
          const own = await fetchOwnPosts(accessToken, reddit.handle, 50);
          ownPosts = own.posts;
        } catch (error) {
          console.error("[unify:search_reddit_trends] own-history read failed", error);
        }
      }

      const snapshot = buildRedditSnapshot(posts);
      const keywords = topKeywords(posts, 15);
      const painSignals = findPainSignals(posts, 4)
        .slice(0, 6)
        .map((sig) => ({
          label: sig.label,
          count: sig.posts.length,
          posts: sig.posts.map((p) => ({
            id: p.id,
            title: truncateText(p.title, 180),
            subreddit: p.subreddit,
            permalink: p.permalink,
            score: p.score,
            comments: p.comments,
            excerpt: truncateText(p.excerpt, MAX_EXCERPT_CHARS),
          })),
        }));
      const sentiment = sentimentBreakdown(posts);
      const benchmark = buildRedditBenchmark({
        yourPosts: ownPosts,
        referencePosts: posts,
        basis: `${posts.length} posts about "${input.topic}" (${input.timeframe}) across r/${subList.join(", r/")}`,
      });

      const cappedLimit = Math.min(input.limit, MAX_REDDIT_POSTS);
      const topPosts = [...posts]
        .sort((a, b) => b.score - a.score)
        .slice(0, cappedLimit)
        .map((p) => ({
          id: p.id,
          title: truncateText(p.title, 200),
          subreddit: p.subreddit,
          author: p.author,
          permalink: p.permalink,
          score: p.score,
          comments: p.comments,
          createdAt: p.createdAt,
          flair: p.flair,
          excerpt: truncateText(p.body, MAX_EXCERPT_CHARS),
        }));

      const data = {
        topic: input.topic,
        subreddits: subList,
        sort: input.sort,
        timeframe: input.timeframe,
        sampleSize: posts.length,
        thinSample: posts.length < 5,
        totals: snapshot.totals,
        medians: snapshot.medians,
        engagementRatio: snapshot.engagementRatio,
        selfPostShare: Number(snapshot.selfPostShare.toFixed(2)),
        averageUpvoteRatio: snapshot.averageUpvoteRatio,
        subredditShare: snapshot.subreddits.slice(0, 10),
        flairs: snapshot.flairs.slice(0, 8),
        sentiment: sentiment.map((s) => ({
          sentiment: s.sentiment,
          posts: s.posts,
          share: Number(s.share.toFixed(3)),
        })),
        keywords,
        painSignals,
        topPosts,
        benchmark,
        rateLimit,
        untrustedContentNotice: UNTRUSTED_CONTENT_NOTICE,
      };

      const totalPainHits = painSignals.reduce((sum, s) => sum + s.count, 0);

      return {
        ok: true,
        data,
        uiCard: {
          type: "reddit_evidence",
          title: `Reddit Evidence: "${input.topic}"`,
          subtitle: `${posts.length} posts scanned across ${subList.length} subreddit${subList.length === 1 ? "" : "s"} · ${totalPainHits} pain signal${totalPainHits === 1 ? "" : "s"}`,
          data,
        },
        deepLink: {
          label: "Explore Reddit Trends",
          href: "/dashboard/trends",
        },
      };
    } catch (error) {
      const mapped = mapRedditError(error);
      if (mapped) return mapped;
      throw error;
    }
  },
});

export const getRedditOverviewTool = defineUnifyTool({
  name: "get_reddit_overview",
  description:
    "Fetch the connected Reddit account's username, total/post/comment karma, top subreddits by karma, and recent submitted posts.",
  category: "reddit",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_REDDIT_POSTS)
      .default(10)
      .describe(`Recent posts to include (default 10, max ${MAX_REDDIT_POSTS})`),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Reddit account overview");
    if (pgError) return pgError;

    const reddit = await findConnectedPlatform(ctx.userId, "reddit");
    if (!reddit) {
      return notConnectedResult("Reddit");
    }

    if (!reddit.grantedScopes.includes("identity")) {
      return needsScopeResult(
        "Reddit",
        "identity",
        'Reading your Reddit profile requires the "identity" permission, which was not granted.'
      );
    }

    try {
      const accessToken = await getUsableAccessToken(ctx.userId, reddit.id);
      const { profile } = await fetchProfile(accessToken);

      const missingScopes: string[] = [];

      const [karma, own] = await Promise.all([
        reddit.grantedScopes.includes("mysubreddits")
          ? fetchKarmaBreakdown(accessToken)
              .then((r) => r.karma)
              .catch((error) => {
                console.error("[unify:get_reddit_overview] karma read failed", error);
                return [] as SubredditKarma[];
              })
          : (missingScopes.push("mysubreddits"), Promise.resolve([] as SubredditKarma[])),
        reddit.grantedScopes.includes("history")
          ? fetchOwnPosts(accessToken, profile.username, Math.min(input.limit, MAX_REDDIT_POSTS))
              .then((r) => r.posts)
              .catch((error) => {
                console.error("[unify:get_reddit_overview] history read failed", error);
                return [] as RedditPost[];
              })
          : (missingScopes.push("history"), Promise.resolve([] as RedditPost[])),
      ]);

      const cappedLimit = Math.min(input.limit, MAX_REDDIT_POSTS);
      const data = {
        profile: {
          username: profile.username,
          profileUrl: `https://www.reddit.com/user/${encodeURIComponent(profile.username)}`,
          totalKarma: profile.totalKarma,
          linkKarma: profile.linkKarma,
          commentKarma: profile.commentKarma,
          accountCreatedAt: profile.accountCreatedAt,
        },
        karmaBySubreddit: karma.slice(0, 10).map((k) => ({
          subreddit: k.subreddit,
          postKarma: k.postKarma,
          commentKarma: k.commentKarma,
          total: k.postKarma + k.commentKarma,
        })),
        recentPosts: own.slice(0, cappedLimit).map((p) => ({
          id: p.id,
          title: truncateText(p.title, 200),
          subreddit: p.subreddit,
          score: p.score,
          comments: p.comments,
          permalink: p.permalink,
          createdAt: p.createdAt,
          excerpt: truncateText(p.body, MAX_EXCERPT_CHARS),
        })),
        missingScopes,
        untrustedContentNotice: UNTRUSTED_CONTENT_NOTICE,
      };

      return {
        ok: true,
        data,
        uiCard: {
          type: "reddit_overview",
          title: `u/${profile.username}`,
          subtitle: `${profile.totalKarma.toLocaleString()} total karma · ${data.recentPosts.length} recent post${data.recentPosts.length === 1 ? "" : "s"}`,
          data,
        },
        deepLink: {
          label: "Open Reddit Overview",
          href: "/dashboard/trends",
        },
      };
    } catch (error) {
      const mapped = mapRedditError(error);
      if (mapped) return mapped;
      throw error;
    }
  },
});

export const listRedditWatchesTool = defineUnifyTool({
  name: "list_reddit_watches",
  description:
    "List scheduled Reddit topic watches (active and paused), including monitored topic, subreddits, polling interval, last run status, and failure count.",
  category: "reddit",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    status: z
      .enum(["all", "active", "paused"])
      .default("all")
      .describe("Filter watches by active/paused status"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Reddit watches");
    if (pgError) return pgError;

    const allWatches = await listWatches(ctx.userId);
    const activeCount = allWatches.filter((w) => w.enabled).length;
    const pausedCount = allWatches.length - activeCount;

    const filtered = allWatches
      .filter((w) => {
        if (input.status === "active") return w.enabled;
        if (input.status === "paused") return !w.enabled;
        return true;
      })
      .slice(0, 25);

    const data = {
      filter: input.status,
      totalCount: allWatches.length,
      activeCount,
      pausedCount,
      watches: filtered.map((w) => ({
        id: w.id,
        label: w.label,
        topic: w.topic,
        subreddits: w.subreddits,
        intervalMinutes: w.intervalMinutes,
        enabled: w.enabled,
        lastRunAt: w.lastRunAt,
        lastStatus: w.lastStatus,
        lastError: w.lastError ? truncateText(w.lastError, 200) : null,
        failureCount: w.failureCount,
      })),
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "reddit_watches",
        title: "Reddit Topic Watches",
        subtitle: `${activeCount} active · ${pausedCount} paused`,
        data,
      },
      deepLink: {
        label: "Manage Reddit Watches",
        href: "/dashboard/trends",
      },
    };
  },
});

export const listRedditQueueTool = defineUnifyTool({
  name: "list_reddit_queue",
  description:
    "List queued, published, failed, and stuck Reddit posts along with the current conservative posting rate-limit window status.",
  category: "reddit",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    status: z
      .enum(["all", "queued", "claimed", "posted", "failed", "cancelled"])
      .default("all")
      .describe("Optional queue status filter"),
    subreddit: z
      .string()
      .trim()
      .max(50)
      .optional()
      .describe("Optional subreddit to evaluate the current rate-limit window against"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(25)
      .default(15)
      .describe("Max queue rows to return (default 15, max 25)"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Reddit posting queue");
    if (pgError) return pgError;

    const [queue, stuck, reddit] = await Promise.all([
      listQueue(ctx.userId, 50),
      stuckPosts(ctx.userId),
      findConnectedPlatform(ctx.userId, "reddit"),
    ]);

    const countsByStatus: Record<string, number> = {
      queued: 0,
      claimed: 0,
      posted: 0,
      failed: 0,
      cancelled: 0,
    };
    for (const row of queue) {
      countsByStatus[row.status] = (countsByStatus[row.status] ?? 0) + 1;
    }

    const filtered = queue
      .filter((row) => input.status === "all" || row.status === input.status)
      .slice(0, Math.min(input.limit, 25))
      .map((row) => ({
        id: row.id,
        subreddit: row.subreddit,
        title: truncateText(row.title, 200),
        excerpt: truncateText(row.body, MAX_EXCERPT_CHARS),
        status: row.status,
        scheduledFor: row.scheduledFor,
        attempts: row.attempts,
        providerUrl: row.providerUrl,
        lastError: row.lastError ? truncateText(row.lastError, 200) : null,
        postedAt: row.postedAt,
        createdAt: row.createdAt,
      }));

    const targetSubreddit = (
      input.subreddit?.replace(/^\/?r\//, "").trim() ||
      queue.find((q) => q.status === "queued")?.subreddit ||
      ""
    );

    let activeBlock: string | null = null;
    if (reddit) {
      try {
        activeBlock = await rateLimitBlock(reddit.id, targetSubreddit || "_global");
      } catch (error) {
        console.error("[unify:list_reddit_queue] rate limit check failed", error);
      }
    }

    const data = {
      filter: input.status,
      redditConnected: Boolean(reddit),
      redditHandle: reddit?.handle ?? null,
      countsByStatus,
      stuckCount: stuck.length,
      items: filtered,
      rateLimitWindow: {
        limits: RATE_LIMITS,
        checkedSubreddit: targetSubreddit || null,
        canPostNow: reddit ? activeBlock === null : false,
        activeBlock: reddit
          ? activeBlock
          : "No Reddit account connected.",
      },
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "reddit_queue",
        title: "Reddit Posting Queue",
        subtitle: `${countsByStatus.queued} queued · ${countsByStatus.posted} posted · ${countsByStatus.failed} failed`,
        data,
      },
      deepLink: {
        label: "Open Reddit Queue",
        href: "/dashboard/trends",
      },
    };
  },
});

export const REDDIT_TOOLS = [
  searchRedditTrendsTool,
  getRedditOverviewTool,
  listRedditWatchesTool,
  listRedditQueueTool,
];
