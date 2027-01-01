import "server-only";

import { z } from "zod";

import {
  ConnectionNeedsReauthError,
  getUsableAccessToken,
} from "@/lib/connections/tokens";
import { fetchCategoryNames, YouTubeApiError } from "@/lib/youtube/api";
import { buildTrendSnapshot, bucketOf, median } from "@/lib/youtube/insights";
import { getTopicSample } from "@/lib/youtube/sample";
import { getUsageSummary, QuotaBudgetError } from "@/lib/youtube/usage";

import { defineUnifyTool } from "../types";
import {
  checkPostgresReady,
  findConnectedPlatform,
  needsReauthResult,
  notConnectedResult,
  truncateText,
  UNTRUSTED_CONTENT_NOTICE,
} from "./helpers";

export const searchYoutubeTrendsTool = defineUnifyTool({
  name: "search_youtube_trends",
  description:
    "Search YouTube trends by topic (last 90 days ranked by views; uses shared 24h cache and YouTube quota guard) or inspect the regional mostPopular trending board when topic is omitted. Returns format mix, median duration, median views, top tags, and quota usage.",
  category: "youtube",
  riskTier: "read",
  requiresPostgres: true,
  inputSchema: z.object({
    topic: z
      .string()
      .trim()
      .max(120)
      .optional()
      .describe(
        "Optional topic query (e.g. 'SaaS onboarding'). Omit to read the regional mostPopular board."
      ),
    region: z
      .string()
      .trim()
      .length(2)
      .default("IN")
      .describe("2-letter ISO region code (e.g. IN, US, GB). Defaults to IN."),
    category: z
      .string()
      .trim()
      .max(60)
      .optional()
      .describe("Optional YouTube category ID or name filter (e.g. '28' or 'Science & Technology')"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(15)
      .default(10)
      .describe("Maximum top videos to return (default 10, max 15)"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "YouTube trend search");
    if (pgError) return pgError;

    const youtube = await findConnectedPlatform(ctx.userId, "youtube");
    if (!youtube) {
      return notConnectedResult("YouTube");
    }

    const region = input.region.toUpperCase();
    const topic = input.topic?.trim() ?? "";
    const mode = topic ? ("topic" as const) : ("board" as const);

    try {
      const accessToken = await getUsableAccessToken(ctx.userId, youtube.id);
      const sample = await getTopicSample(accessToken, { topic, region });

      let categoryNames = new Map<string, string>();
      try {
        categoryNames = await fetchCategoryNames(accessToken, region);
      } catch (error) {
        console.error("[unify:search_youtube_trends] category fetch failed", error);
      }

      let videos = sample.videos;
      if (input.category) {
        const needle = input.category.toLowerCase();
        videos = videos.filter((v) => {
          if (!v.categoryId) return false;
          if (v.categoryId.toLowerCase() === needle) return true;
          const name = categoryNames.get(v.categoryId)?.toLowerCase();
          return Boolean(name && name.includes(needle));
        });
      }

      const snapshot = buildTrendSnapshot(videos, categoryNames, region);
      const durations = videos
        .map((v) => v.durationSeconds)
        .filter((d): d is number => d !== null);
      const medianViews = median(videos.map((v) => v.views));
      const medianDurationSeconds = durations.length > 0 ? median(durations) : null;

      const topVideos = [...videos]
        .sort((a, b) => b.views - a.views)
        .slice(0, Math.min(input.limit, 15))
        .map((v) => ({
          id: v.id,
          title: truncateText(v.title, 180),
          channelTitle: truncateText(v.channelTitle, 80),
          url: `https://www.youtube.com/watch?v=${v.id}`,
          views: v.views,
          likes: v.likes,
          comments: v.comments,
          durationSeconds: v.durationSeconds,
          format: bucketOf(v),
          category: v.categoryId
            ? (categoryNames.get(v.categoryId) ?? `Category ${v.categoryId}`)
            : null,
          publishedAt: v.publishedAt,
        }));

      const usage = await getUsageSummary();

      const data = {
        mode,
        topic: topic || null,
        region,
        categoryFilter: input.category ?? null,
        cached: sample.cached,
        fetchedAt: sample.fetchedAt,
        quotaCost: sample.quotaCost,
        quota: usage
          ? {
              todayUnits: usage.todayUnits,
              dailyLimit: usage.dailyLimit,
              remainingUnits: Math.max(0, usage.dailyLimit - usage.todayUnits),
            }
          : null,
        sampleSize: videos.length,
        thinSample: videos.length > 0 && videos.length < 5,
        medianViews,
        medianDurationSeconds,
        formats: snapshot.formats,
        topTags: snapshot.tags,
        categories: snapshot.categories,
        topVideos,
        untrustedContentNotice: UNTRUSTED_CONTENT_NOTICE,
      };

      return {
        ok: true,
        data,
        uiCard: {
          type: "youtube_trends",
          title: topic ? `YouTube Trends: "${topic}"` : `YouTube Trending (${region})`,
          subtitle: `${videos.length} video${videos.length === 1 ? "" : "s"} · median ${medianViews.toLocaleString()} views${sample.cached ? " · cached" : ""}`,
          data,
        },
        deepLink: {
          label: "Open YouTube Trends",
          href: "/dashboard/trends",
        },
      };
    } catch (error) {
      if (error instanceof ConnectionNeedsReauthError) {
        return needsReauthResult("YouTube");
      }
      if (error instanceof QuotaBudgetError) {
        return {
          ok: false,
          code: "QUOTA_EXCEEDED",
          message: error.message,
          actionUrl: "/dashboard/trends",
        };
      }
      if (error instanceof YouTubeApiError) {
        return {
          ok: false,
          code: error.reason === "quotaExceeded" ? "QUOTA_EXCEEDED" : "UPSTREAM_ERROR",
          message: error.message,
          actionUrl: "/dashboard/trends",
        };
      }
      throw error;
    }
  },
});

export const YOUTUBE_TOOLS = [searchYoutubeTrendsTool];
