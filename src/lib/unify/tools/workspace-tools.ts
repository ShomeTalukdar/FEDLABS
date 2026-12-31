import "server-only";

import { z } from "zod";

import {
  dateTimeString,
  EVENT_CATEGORIES,
  eventInclude,
} from "@/lib/calendar-events";
import { prisma } from "@/lib/prisma";
import { safeParseJson } from "@/lib/rbac";

import { defineUnifyTool } from "../types";
import { stripSensitiveKeys, truncateText } from "./helpers";

const POST_STATUS_ENUM = z.enum([
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "SCHEDULED",
  "PUBLISHED",
  "REJECTED",
]);

const WORKSPACE_PLATFORM_ENUM = z.enum([
  "INSTAGRAM",
  "FACEBOOK",
  "LINKEDIN",
  "X",
]);

export const listWorkspacePostsTool = defineUnifyTool({
  name: "list_workspace_posts",
  description:
    "List content posts in the current FED Labs workspace, optionally filtered by status, target platform, or search query. Includes direct links to open each post.",
  category: "workspace",
  riskTier: "read",
  requiresPostgres: false,
  inputSchema: z.object({
    status: POST_STATUS_ENUM.optional().describe("Filter by post workflow status"),
    platform: WORKSPACE_PLATFORM_ENUM.optional().describe("Filter by target social platform"),
    q: z
      .string()
      .trim()
      .max(120)
      .optional()
      .describe("Substring search across post name and caption"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(25)
      .default(10)
      .describe("Maximum posts to return (default 10, max 25)"),
  }),
  async execute(ctx, input) {
    const where: Record<string, unknown> = { workspaceId: ctx.workspaceId };
    if (input.status) where.status = input.status;
    if (input.q && input.q.trim().length > 0) {
      const term = input.q.trim();
      where.OR = [
        { caption: { contains: term } },
        { name: { contains: term } },
      ];
    }

    const rows = await prisma.contentPost.findMany({
      where,
      select: {
        id: true,
        name: true,
        caption: true,
        platforms: true,
        mediaUrls: true,
        status: true,
        scheduledAt: true,
        publishedAt: true,
        rejectedAt: true,
        rejectionReason: true,
        createdAt: true,
        updatedAt: true,
        creator: { select: { id: true, name: true, email: true } },
        reviewer: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      // Fetch extra when post-filtering JSON platforms in JS.
      take: input.platform ? 100 : Math.min(input.limit, 25),
    });

    const parsed = rows.map((row) => ({
      ...row,
      platformsList: safeParseJson<string[]>(row.platforms, []),
      mediaCount: safeParseJson<string[]>(row.mediaUrls, []).length,
    }));

    const matching = input.platform
      ? parsed.filter((p) => p.platformsList.includes(input.platform!))
      : parsed;

    const limited = matching.slice(0, Math.min(input.limit, 25)).map((post) => ({
      id: post.id,
      name: post.name ?? null,
      captionExcerpt: truncateText(post.caption, 300),
      platforms: post.platformsList,
      mediaCount: post.mediaCount,
      status: post.status,
      scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
      publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
      rejectionReason: post.rejectionReason
        ? truncateText(post.rejectionReason, 200)
        : null,
      creator: post.creator
        ? { id: post.creator.id, name: post.creator.name, email: post.creator.email }
        : null,
      reviewer: post.reviewer
        ? { id: post.reviewer.id, name: post.reviewer.name, email: post.reviewer.email }
        : null,
      createdAt: post.createdAt.toISOString(),
      href: `/dashboard/${ctx.workspaceId}/content/${post.id}`,
    }));

    const data = {
      workspaceId: ctx.workspaceId,
      filters: {
        status: input.status ?? null,
        platform: input.platform ?? null,
        q: input.q ?? null,
      },
      totalMatching: matching.length,
      posts: limited,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "posts_list",
        title: "Workspace Posts",
        subtitle: `${limited.length} post${limited.length === 1 ? "" : "s"}${input.status ? ` · ${input.status}` : ""}${input.platform ? ` · ${input.platform}` : ""}`,
        data,
      },
      deepLink: {
        label: "Open Content Library",
        href: `/dashboard/${ctx.workspaceId}/content`,
      },
    };
  },
});

export const listCalendarEventsTool = defineUnifyTool({
  name: "list_calendar_events",
  description:
    "List upcoming or ranged workspace calendar events merged with scheduled content posts so the founder gets a complete view of meetings, deadlines, and scheduled launches.",
  category: "calendar",
  riskTier: "read",
  requiresPostgres: false,
  inputSchema: z.object({
    from: dateTimeString
      .optional()
      .describe("Range start (ISO 8601 date/time). Defaults to start of today."),
    to: dateTimeString
      .optional()
      .describe("Range end (ISO 8601 date/time). Defaults to 30 days after `from`."),
    category: z
      .enum(EVENT_CATEGORIES)
      .optional()
      .describe("Optional calendar event category filter (MEETING, TASK, REMINDER, DEADLINE, CALL, OTHER)"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(25)
      .default(20)
      .describe("Max merged schedule items to return (default 20, max 25)"),
  }),
  async execute(ctx, input) {
    const startDate = input.from
      ? new Date(input.from)
      : (() => {
          const d = new Date();
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();

    const endDate = input.to
      ? new Date(input.to)
      : new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);

    if (endDate < startDate) {
      return {
        ok: false,
        code: "invalid_input",
        message: "The `to` date must be on or after `from`.",
      };
    }

    const eventWhere: Record<string, unknown> = {
      workspaceId: ctx.workspaceId,
      startTime: { lte: endDate },
      endTime: { gte: startDate },
    };
    if (input.category) eventWhere.category = input.category;

    const [events, scheduledPosts] = await Promise.all([
      prisma.calendarEvent.findMany({
        where: eventWhere,
        include: eventInclude,
        orderBy: [{ startTime: "asc" }, { createdAt: "asc" }],
        take: 25,
      }),
      // Only include scheduled content posts when not filtering strictly to an event category.
      input.category
        ? Promise.resolve([])
        : prisma.contentPost.findMany({
            where: {
              workspaceId: ctx.workspaceId,
              scheduledAt: { gte: startDate, lte: endDate },
              status: { notIn: ["CANCELLED", "REJECTED"] },
            },
            select: {
              id: true,
              name: true,
              caption: true,
              platforms: true,
              status: true,
              scheduledAt: true,
              creator: { select: { id: true, name: true, email: true } },
            },
            orderBy: { scheduledAt: "asc" },
            take: 25,
          }),
    ]);

    const mappedEvents = events.map((ev) => ({
      kind: "event" as const,
      id: ev.id,
      title: ev.title,
      description: ev.description ? truncateText(ev.description, 240) : null,
      startTime: ev.startTime.toISOString(),
      endTime: ev.endTime.toISOString(),
      isAllDay: ev.isAllDay,
      category: ev.category,
      meetingUrl: ev.meetingUrl ?? null,
      creator: ev.creator
        ? { id: ev.creator.id, name: ev.creator.name, email: ev.creator.email }
        : null,
      attendees: (ev.attendees ?? []).map((a) => ({
        id: a.user.id,
        name: a.user.name,
        email: a.user.email,
      })),
      href: `/dashboard/${ctx.workspaceId}/calendar`,
    }));

    const mappedPosts = scheduledPosts
      .filter((p) => p.scheduledAt !== null)
      .map((post) => {
        const at = post.scheduledAt!.toISOString();
        return {
          kind: "scheduled_post" as const,
          id: post.id,
          title: post.name?.trim() || truncateText(post.caption, 80) || "Scheduled post",
          description: truncateText(post.caption, 240),
          startTime: at,
          endTime: at,
          isAllDay: false,
          category: "SCHEDULED_POST" as const,
          status: post.status,
          platforms: safeParseJson<string[]>(post.platforms, []),
          creator: post.creator
            ? { id: post.creator.id, name: post.creator.name, email: post.creator.email }
            : null,
          href: `/dashboard/${ctx.workspaceId}/content/${post.id}`,
        };
      });

    const merged = [...mappedEvents, ...mappedPosts]
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))
      .slice(0, Math.min(input.limit, 25));

    const data = {
      workspaceId: ctx.workspaceId,
      range: {
        from: startDate.toISOString(),
        to: endDate.toISOString(),
      },
      categoryFilter: input.category ?? null,
      eventCount: mappedEvents.length,
      scheduledPostCount: mappedPosts.length,
      items: merged,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "calendar_events",
        title: "Workspace Schedule",
        subtitle: `${mappedEvents.length} event${mappedEvents.length === 1 ? "" : "s"} · ${mappedPosts.length} scheduled post${mappedPosts.length === 1 ? "" : "s"}`,
        data,
      },
      deepLink: {
        label: "Open Calendar",
        href: `/dashboard/${ctx.workspaceId}/calendar`,
      },
    };
  },
});

export const listTeamMembersTool = defineUnifyTool({
  name: "list_team_members",
  description:
    "List team members in the current workspace with their roles, departments, and availability status. Never exposes password hashes or tokens.",
  category: "team",
  riskTier: "read",
  requiresPostgres: false,
  inputSchema: z.object({
    role: z
      .enum(["ADMIN", "MARKETING_MANAGER", "CONTENT_CREATOR", "REVIEWER"])
      .optional()
      .describe("Optional workspace role filter"),
    availability: z
      .enum(["AVAILABLE", "BUSY", "AWAY", "ON_LEAVE"])
      .optional()
      .describe("Optional availability filter"),
  }),
  async execute(ctx, input) {
    const where: Record<string, unknown> = { workspaceId: ctx.workspaceId };
    if (input.role) where.role = input.role;
    if (input.availability) where.availability = input.availability;

    const rows = await prisma.workspaceMember.findMany({
      where,
      select: {
        id: true,
        userId: true,
        role: true,
        department: true,
        availability: true,
        joinedAt: true,
        // Explicit select: NEVER read passwordHash or accounts/sessions.
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
          },
        },
      },
      orderBy: { joinedAt: "asc" },
      take: 50,
    });

    const members = rows.map((m) => ({
      memberId: m.id,
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      image: m.user.image,
      role: m.role,
      department: m.department ?? null,
      availability: m.availability,
      joinedAt: m.joinedAt.toISOString(),
    }));

    const data = {
      workspaceId: ctx.workspaceId,
      total: members.length,
      members,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "team_members",
        title: "Workspace Team",
        subtitle: `${members.length} team member${members.length === 1 ? "" : "s"}`,
        data,
      },
      deepLink: {
        label: "Manage Team",
        href: `/dashboard/${ctx.workspaceId}/team`,
      },
    };
  },
});

export const listRecentActivityTool = defineUnifyTool({
  name: "list_recent_activity",
  description:
    "List the most recent workspace activity log entries (posts created/approved, events scheduled, members added, social accounts connected) for situational awareness.",
  category: "workspace",
  riskTier: "read",
  requiresPostgres: false,
  inputSchema: z.object({
    limit: z
      .number()
      .int()
      .min(1)
      .max(25)
      .default(15)
      .describe("Number of recent activities to fetch (default 15, max 25)"),
    resourceType: z
      .string()
      .trim()
      .max(40)
      .optional()
      .describe("Optional filter such as 'post', 'event', 'member', 'socialAccount'"),
    type: z
      .string()
      .trim()
      .max(60)
      .optional()
      .describe("Optional activity event type filter (e.g. 'POST_CREATED')"),
  }),
  async execute(ctx, input) {
    const where: Record<string, unknown> = { workspaceId: ctx.workspaceId };
    if (input.resourceType) where.resourceType = input.resourceType;
    if (input.type) where.type = input.type;

    const rows = await prisma.activityLog.findMany({
      where,
      select: {
        id: true,
        type: true,
        action: true,
        resourceType: true,
        resourceId: true,
        metadata: true,
        createdAt: true,
        user: {
          select: { id: true, name: true, email: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: Math.min(input.limit, 25),
    });

    const activities = rows.map((row) => {
      const parsedMeta = row.metadata
        ? safeParseJson<Record<string, unknown> | null>(row.metadata, null)
        : null;
      return {
        id: row.id,
        type: row.type,
        action: truncateText(row.action, 240),
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        metadata: parsedMeta ? stripSensitiveKeys(parsedMeta) : null,
        actor: row.user
          ? { id: row.user.id, name: row.user.name, email: row.user.email }
          : null,
        createdAt: row.createdAt.toISOString(),
      };
    });

    const data = {
      workspaceId: ctx.workspaceId,
      count: activities.length,
      activities,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "activity_feed",
        title: "Recent Workspace Activity",
        subtitle: `Latest ${activities.length} action${activities.length === 1 ? "" : "s"}`,
        data,
      },
      deepLink: {
        label: "View Activity Log",
        href: `/dashboard/${ctx.workspaceId}/activity`,
      },
    };
  },
});

export const WORKSPACE_TOOLS = [
  listWorkspacePostsTool,
  listCalendarEventsTool,
  listTeamMembersTool,
  listRecentActivityTool,
];
