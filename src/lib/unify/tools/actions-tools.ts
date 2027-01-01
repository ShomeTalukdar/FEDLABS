import "server-only";

import { z } from "zod";

import {
  createActivityLog,
  createNotification,
  getWorkspaceMember,
} from "@/lib/auth-utils";
import {
  dateTimeString,
  EVENT_CATEGORIES,
  eventInclude,
  meetingUrlSchema,
  resolveWorkspaceAttendees,
  validateEventRange,
} from "@/lib/calendar-events";
import {
  createAndSendWorkspaceInvitation,
  normalizeInvitationRole,
} from "@/lib/invitations";
import { prisma } from "@/lib/prisma";
import {
  canAccessSocialAccount,
  getEffectivePermissions,
  hasWorkspacePermission,
} from "@/lib/rbac";
import { normaliseSubreddits } from "@/lib/reddit/api";
import { enqueuePost, RATE_LIMITS, rateLimitBlock } from "@/lib/reddit/queue";
import { createWatch } from "@/lib/reddit/watches";

import { defineUnifyTool } from "../types";
import {
  checkPostgresReady,
  findConnectedPlatform,
  needsScopeResult,
  notConnectedResult,
  truncateText,
} from "./helpers";

const WORKSPACE_PLATFORMS = z.enum(["INSTAGRAM", "FACEBOOK", "LINKEDIN", "X"]);
const INVITE_ROLES = z.enum([
  "ADMIN",
  "MARKETING_MANAGER",
  "CONTENT_CREATOR",
  "REVIEWER",
]);

/* ============================================================================
 * TIER 2 — Internal, reversible workspace writes (`riskTier: "draft_write"`)
 * Auto-executed after server-side permission checks; logged to ActivityLog.
 * ========================================================================== */

export const createContentDraftTool = defineUnifyTool({
  name: "create_content_draft",
  description:
    "Create a real content post draft (or submit it for internal team review as PENDING_APPROVAL) inside the current FED Labs workspace. Never publishes externally.",
  category: "workspace",
  riskTier: "draft_write",
  requiresPostgres: false,
  inputSchema: z.object({
    name: z
      .string()
      .trim()
      .max(255)
      .optional()
      .describe("Optional short title for the post inside the workspace"),
    caption: z
      .string()
      .trim()
      .min(1, "Caption is required")
      .max(10000)
      .describe("The post body/caption copy"),
    platforms: z
      .array(WORKSPACE_PLATFORMS)
      .min(1, "Select at least one target platform")
      .describe("Target social platforms (X, LINKEDIN, INSTAGRAM, FACEBOOK)"),
    selectedAccounts: z
      .array(z.string().min(1))
      .optional()
      .default([])
      .describe("Optional workspace SocialAccount IDs to attach to the draft"),
    status: z
      .enum(["DRAFT", "PENDING_APPROVAL"])
      .default("DRAFT")
      .describe("DRAFT (default) or PENDING_APPROVAL to route for review"),
    scheduledAt: dateTimeString
      .optional()
      .nullable()
      .describe("Optional target schedule timestamp (advisory until approved & scheduled)"),
    reviewerId: z
      .string()
      .min(1)
      .optional()
      .nullable()
      .describe("Optional workspace member User ID to assign as reviewer"),
  }),
  async execute(ctx, input) {
    const permCheck = await hasWorkspacePermission(
      ctx.workspaceId,
      ctx.prismaUserId,
      "createContent"
    );
    if (!permCheck.member) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Workspace membership not found.",
      };
    }
    if (!permCheck.allowed) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to create content drafts.",
      };
    }

    if (
      input.status === "PENDING_APPROVAL" &&
      !permCheck.permissions?.submitForApproval
    ) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to submit posts for approval.",
      };
    }

    const uniquePlatforms = Array.from(new Set(input.platforms));
    const uniqueAccounts = Array.from(new Set(input.selectedAccounts ?? []));

    for (const accountId of uniqueAccounts) {
      const accountCheck = await canAccessSocialAccount(
        ctx.workspaceId,
        ctx.prismaUserId,
        permCheck.member,
        accountId,
        "canWrite"
      );
      if (!accountCheck.account) {
        return {
          ok: false,
          code: "NOT_CONNECTED",
          message: `Social account ${accountId} was not found in this workspace.`,
          actionUrl: `/dashboard/${ctx.workspaceId}/settings?tab=accounts`,
        };
      }
      if (!accountCheck.allowed) {
        return {
          ok: false,
          code: "forbidden",
          message: `No write permission for account ${accountCheck.account.accountName}.`,
        };
      }
    }

    let validReviewerId: string | null = null;
    if (input.reviewerId) {
      const reviewerMember = await prisma.workspaceMember.findUnique({
        where: {
          workspaceId_userId: {
            workspaceId: ctx.workspaceId,
            userId: input.reviewerId,
          },
        },
      });
      if (!reviewerMember) {
        return {
          ok: false,
          code: "invalid_input",
          message: "Assigned reviewer is not a member of this workspace.",
        };
      }
      validReviewerId = input.reviewerId;
    }

    const scheduledAtDate = input.scheduledAt ? new Date(input.scheduledAt) : null;

    const post = await prisma.contentPost.create({
      data: {
        workspaceId: ctx.workspaceId,
        creatorId: ctx.prismaUserId,
        reviewerId: validReviewerId,
        name: input.name?.trim() || null,
        caption: input.caption,
        mediaUrls: JSON.stringify([]),
        platforms: JSON.stringify(uniquePlatforms),
        selectedAccounts: JSON.stringify(uniqueAccounts),
        status: input.status,
        scheduledAt: scheduledAtDate,
      },
    });

    await createActivityLog({
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      type: "POST_CREATED",
      action: `Created post (${input.status}) via Unify`,
      resourceType: "post",
      resourceId: post.id,
      metadata: {
        source: "unify",
        platforms: uniquePlatforms,
        status: input.status,
        name: post.name,
      },
    });

    if (input.status === "PENDING_APPROVAL") {
      try {
        if (validReviewerId && validReviewerId !== ctx.prismaUserId) {
          await createNotification({
            workspaceId: ctx.workspaceId,
            userId: validReviewerId,
            type: "POST_SUBMITTED_FOR_REVIEW",
            title: "Post Submitted for Review",
            message: `A post${post.name ? ` ("${post.name}")` : ""} was submitted for your review via Unify`,
            data: { postId: post.id },
            sendEmailNotification: false,
          });
        } else {
          const reviewers = await prisma.workspaceMember.findMany({
            where: {
              workspaceId: ctx.workspaceId,
              role: { in: ["ADMIN", "REVIEWER"] },
              userId: { not: ctx.prismaUserId },
            },
            select: { userId: true },
          });
          await Promise.all(
            reviewers.map((r) =>
              createNotification({
                workspaceId: ctx.workspaceId,
                userId: r.userId,
                type: "POST_SUBMITTED_FOR_REVIEW",
                title: "Post Submitted for Review",
                message: `A post${post.name ? ` ("${post.name}")` : ""} was submitted for review via Unify`,
                data: { postId: post.id },
                sendEmailNotification: false,
              })
            )
          );
        }
      } catch (err) {
        console.error("[unify:create_content_draft] notification failed", err);
      }
    }

    const href = `/dashboard/${ctx.workspaceId}/content/${post.id}`;
    const data = {
      postId: post.id,
      name: post.name,
      captionExcerpt: truncateText(post.caption, 300),
      platforms: uniquePlatforms,
      selectedAccounts: uniqueAccounts,
      status: post.status,
      scheduledAt: post.scheduledAt ? post.scheduledAt.toISOString() : null,
      createdAt: post.createdAt.toISOString(),
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "draft_created",
        title: post.name || "New Content Draft",
        subtitle: `${post.status} · ${uniquePlatforms.join(", ")}`,
        data,
      },
      deepLink: {
        label: "Open Draft",
        href,
      },
    };
  },
});

export const addPostCommentTool = defineUnifyTool({
  name: "add_post_comment",
  description:
    "Add an internal review comment or feedback note to an existing workspace content post.",
  category: "workspace",
  riskTier: "draft_write",
  requiresPostgres: false,
  inputSchema: z.object({
    postId: z.string().min(1).describe("Workspace ContentPost ID"),
    content: z
      .string()
      .trim()
      .min(1, "Comment cannot be empty")
      .max(5000)
      .describe("Comment text"),
  }),
  async execute(ctx, input) {
    const member = await getWorkspaceMember(ctx.workspaceId, ctx.prismaUserId);
    if (!member) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Workspace membership not found.",
      };
    }

    const effectivePerms = await getEffectivePermissions(ctx.workspaceId, member);
    if (!effectivePerms.addFeedback && member.role !== "ADMIN") {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to add comments to posts.",
      };
    }

    const post = await prisma.contentPost.findUnique({
      where: { id: input.postId },
      select: { id: true, workspaceId: true, creatorId: true, name: true },
    });

    if (!post || post.workspaceId !== ctx.workspaceId) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: `Post ${input.postId} was not found in this workspace.`,
      };
    }

    const comment = await prisma.postComment.create({
      data: {
        postId: post.id,
        userId: ctx.prismaUserId,
        content: input.content,
      },
    });

    await createActivityLog({
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      type: "COMMENT_ADDED",
      action: "Added comment to post via Unify",
      resourceType: "post",
      resourceId: post.id,
      metadata: { source: "unify", commentId: comment.id },
    });

    if (post.creatorId !== ctx.prismaUserId) {
      await createNotification({
        workspaceId: ctx.workspaceId,
        userId: post.creatorId,
        type: "COMMENT_ADDED",
        title: "New Comment on Your Post",
        message: `New comment added to ${post.name ? `"${post.name}"` : "your post"} via Unify`,
        data: { postId: post.id, commentId: comment.id },
        sendEmailNotification: false,
      }).catch((err) =>
        console.error("[unify:add_post_comment] notification failed", err)
      );
    }

    const href = `/dashboard/${ctx.workspaceId}/content/${post.id}`;
    const data = {
      commentId: comment.id,
      postId: post.id,
      postName: post.name ?? null,
      content: truncateText(comment.content, 300),
      createdAt: comment.createdAt.toISOString(),
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "comment_added",
        title: "Comment Added",
        subtitle: post.name || `Post ${post.id}`,
        data,
      },
      deepLink: {
        label: "View Post",
        href,
      },
    };
  },
});

export const createCalendarEventTool = defineUnifyTool({
  name: "create_calendar_event",
  description:
    "Create an internal workspace calendar event (meeting, task, reminder, deadline, or call) and optionally assign workspace teammates.",
  category: "calendar",
  riskTier: "draft_write",
  requiresPostgres: false,
  inputSchema: z.object({
    title: z.string().trim().min(1, "Title is required").max(255),
    description: z.string().max(5000).optional().nullable(),
    startTime: dateTimeString.describe("ISO 8601 start date/time"),
    endTime: dateTimeString.describe("ISO 8601 end date/time"),
    category: z.enum(EVENT_CATEGORIES).default("MEETING"),
    color: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/, "Color must be a 6-digit hex code")
      .optional(),
    isAllDay: z.boolean().default(false),
    meetingUrl: meetingUrlSchema,
    attendeeIds: z.array(z.string().min(1)).max(100).optional().default([]),
  }),
  async execute(ctx, input) {
    const member = await getWorkspaceMember(ctx.workspaceId, ctx.prismaUserId);
    if (!member) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Workspace membership not found.",
      };
    }

    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);
    const rangeError = validateEventRange(startTime, endTime, input.isAllDay);
    if (rangeError) {
      return { ok: false, code: "invalid_input", message: rangeError };
    }

    const attendees = await resolveWorkspaceAttendees(
      ctx.workspaceId,
      input.attendeeIds ?? []
    );
    if (!attendees.ok) {
      return {
        ok: false,
        code: "invalid_input",
        message: `Some attendee IDs do not belong to this workspace: ${attendees.invalid.join(", ")}`,
      };
    }

    const event = await prisma.calendarEvent.create({
      data: {
        workspaceId: ctx.workspaceId,
        creatorId: ctx.prismaUserId,
        title: input.title,
        description: input.description || null,
        startTime,
        endTime,
        category: input.category,
        color: input.color || "#FF6B35",
        isAllDay: input.isAllDay,
        meetingUrl: input.meetingUrl || null,
        attendees: {
          create: attendees.userIds.map((userId) => ({ userId })),
        },
      },
      include: eventInclude,
    });

    await createActivityLog({
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      type: "EVENT_CREATED",
      action: `Created event "${event.title}" via Unify`,
      resourceType: "event",
      resourceId: event.id,
      metadata: {
        source: "unify",
        title: event.title,
        startTime: startTime.toISOString(),
        category: event.category,
        meetingUrl: event.meetingUrl ?? null,
        attendeeCount: attendees.userIds.length,
      },
    });

    await Promise.all(
      attendees.userIds
        .filter((uid) => uid !== ctx.prismaUserId)
        .map((uid) =>
          createNotification({
            workspaceId: ctx.workspaceId,
            userId: uid,
            type: "EVENT_ASSIGNED",
            title: "You were added to an event",
            message: `You were assigned to "${event.title}" on ${startTime.toUTCString()}`,
            data: { eventId: event.id },
            sendEmailNotification: false,
          }).catch((err) =>
            console.error("[unify:create_calendar_event] notify failed", err)
          )
        )
    );

    const href = `/dashboard/${ctx.workspaceId}/calendar`;
    const data = {
      eventId: event.id,
      title: event.title,
      description: event.description ? truncateText(event.description, 240) : null,
      startTime: event.startTime.toISOString(),
      endTime: event.endTime.toISOString(),
      category: event.category,
      isAllDay: event.isAllDay,
      meetingUrl: event.meetingUrl ?? null,
      attendeeCount: attendees.userIds.length,
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "calendar_event",
        title: event.title,
        subtitle: `${event.category} · ${event.startTime.toISOString()}`,
        data,
      },
      deepLink: {
        label: "Open Calendar",
        href,
      },
    };
  },
});

export const createRedditWatchTool = defineUnifyTool({
  name: "create_reddit_watch",
  description:
    "Create a read-only scheduled Reddit topic watch in PostgreSQL that periodically checks specific subreddits for a required topic.",
  category: "reddit",
  riskTier: "draft_write",
  requiresPostgres: true,
  inputSchema: z.object({
    label: z
      .string()
      .trim()
      .min(1, "Label is required")
      .max(80)
      .describe("Short human-readable name for this watch"),
    topic: z
      .string()
      .trim()
      .min(2, "A specific non-empty topic is required")
      .max(120)
      .describe("Required topic query this watch monitors (cannot be blank)"),
    subreddits: z
      .array(z.string().trim().min(1).max(50))
      .min(1)
      .max(12)
      .describe("Subreddits to watch (e.g. ['SaaS', 'startups'])"),
    intervalMinutes: z
      .number()
      .int()
      .min(15)
      .max(10080)
      .default(60)
      .describe("Polling interval in minutes (15 to 10080, default 60)"),
  }),
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Creating a Reddit watch");
    if (pgError) return pgError;

    const cleanTopic = input.topic.trim();
    if (!cleanTopic) {
      return {
        ok: false,
        code: "invalid_input",
        message: "A non-empty topic is required for a Reddit watch.",
      };
    }

    const normalized = normaliseSubreddits(input.subreddits);
    if (!normalized) {
      return {
        ok: false,
        code: "invalid_input",
        message: "No valid subreddit names were provided.",
      };
    }

    try {
      const watch = await createWatch(ctx.userId, {
        label: input.label,
        topic: cleanTopic,
        subreddits: normalized.split("+"),
        intervalMinutes: input.intervalMinutes,
      });

      await createActivityLog({
        workspaceId: ctx.workspaceId,
        userId: ctx.prismaUserId,
        type: "REDDIT_WATCH_CREATED",
        action: `Created Reddit watch "${watch.label}" for "${watch.topic}"`,
        resourceType: "reddit_watch",
        resourceId: watch.id,
        metadata: {
          source: "unify",
          topic: watch.topic,
          subreddits: watch.subreddits,
          intervalMinutes: watch.intervalMinutes,
        },
      }).catch((err) =>
        console.error("[unify:create_reddit_watch] activity log failed", err)
      );

      const data = {
        watchId: watch.id,
        label: watch.label,
        topic: watch.topic,
        subreddits: watch.subreddits,
        intervalMinutes: watch.intervalMinutes,
        enabled: watch.enabled,
      };

      return {
        ok: true,
        data,
        uiCard: {
          type: "reddit_watch_created",
          title: `Watch: ${watch.label}`,
          subtitle: `Topic "${watch.topic}" · r/${watch.subreddits.join(", r/")} · every ${watch.intervalMinutes}m`,
          data,
        },
        deepLink: {
          label: "Manage Reddit Watches",
          href: "/dashboard/trends",
        },
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Could not create watch.";
      const isDuplicate =
        msg.includes("reddit_watches_user_id_label_key") ||
        msg.includes("reddit_watches_no_dupe_question");
      if (isDuplicate) {
        return {
          ok: false,
          code: "CONFLICT",
          message: "You already have a Reddit watch for that label or topic in those subreddits.",
          actionUrl: "/dashboard/trends",
        };
      }
      throw error;
    }
  },
});

/* ============================================================================
 * TIER 3 — Approval-gated external/irreversible actions (`external_action`)
 * NEVER execute directly from an LLM call. Always preflight + stage in
 * UnifyPendingAction, then execute only via POST /api/unify/actions/[id]/confirm.
 * ========================================================================== */

const approveOrRejectInputSchema = z
  .object({
    postId: z.string().min(1).describe("Workspace ContentPost ID to approve or reject"),
    action: z.enum(["approve", "reject"]),
    comment: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .describe("Optional review note (required when action is 'reject')"),
  })
  .superRefine((val, issueCtx) => {
    if (val.action === "reject" && (!val.comment || val.comment.trim().length === 0)) {
      issueCtx.addIssue({
        code: "custom",
        path: ["comment"],
        message: "A rejection reason (comment) is required when rejecting a post.",
      });
    }
  });

export const approveOrRejectPostTool = defineUnifyTool({
  name: "approve_or_reject_post",
  description:
    "Propose approving or rejecting a workspace post currently in PENDING_APPROVAL status. Requires explicit human confirmation before changing status.",
  category: "workspace",
  riskTier: "external_action",
  requiresPostgres: false,
  inputSchema: approveOrRejectInputSchema,
  summarizeAction(input) {
    return {
      summary: `${input.action === "approve" ? "Approve" : "Reject"} post ${input.postId}`,
      preview: {
        postId: input.postId,
        action: input.action,
        comment: input.comment ?? null,
      },
    };
  },
  async preflight(ctx, input) {
    const member = await getWorkspaceMember(ctx.workspaceId, ctx.prismaUserId);
    if (!member) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Workspace membership not found.",
      };
    }

    const post = await prisma.contentPost.findUnique({
      where: { id: input.postId },
      select: {
        id: true,
        workspaceId: true,
        name: true,
        caption: true,
        status: true,
        reviewerId: true,
      },
    });

    if (!post || post.workspaceId !== ctx.workspaceId) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: `Post ${input.postId} was not found in this workspace.`,
      };
    }

    if (post.status !== "PENDING_APPROVAL") {
      return {
        ok: false,
        code: "CONFLICT",
        message: `Post is not pending approval (current status: ${post.status}).`,
        actionUrl: `/dashboard/${ctx.workspaceId}/content/${post.id}`,
      };
    }

    const effectivePerms = await getEffectivePermissions(ctx.workspaceId, member);
    const hasPerm =
      input.action === "approve"
        ? Boolean(effectivePerms.approvePosts) || post.reviewerId === ctx.prismaUserId
        : Boolean(effectivePerms.rejectPosts) || post.reviewerId === ctx.prismaUserId;

    if (!hasPerm) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to review this post.",
      };
    }

    const label = post.name ? `"${post.name}"` : post.id;
    return {
      ok: true,
      summary: {
        summary: `${input.action === "approve" ? "Approve" : "Reject"} post ${label}`,
        preview: {
          postId: post.id,
          postName: post.name ?? null,
          captionExcerpt: truncateText(post.caption, 240),
          currentStatus: post.status,
          action: input.action,
          comment: input.comment ?? null,
        },
      },
    };
  },
  async execute(ctx, input) {
    const member = await getWorkspaceMember(ctx.workspaceId, ctx.prismaUserId);
    if (!member) {
      return { ok: false, code: "NOT_FOUND", message: "Workspace membership not found." };
    }

    const post = await prisma.contentPost.findUnique({
      where: { id: input.postId },
      select: {
        id: true,
        workspaceId: true,
        creatorId: true,
        reviewerId: true,
        name: true,
        status: true,
      },
    });

    if (!post || post.workspaceId !== ctx.workspaceId) {
      return { ok: false, code: "NOT_FOUND", message: "Post not found in workspace." };
    }

    if (post.status !== "PENDING_APPROVAL") {
      return {
        ok: false,
        code: "CONFLICT",
        message: `Post is no longer pending approval (current status: ${post.status}).`,
      };
    }

    const effectivePerms = await getEffectivePermissions(ctx.workspaceId, member);
    const hasPerm =
      input.action === "approve"
        ? Boolean(effectivePerms.approvePosts) || post.reviewerId === ctx.prismaUserId
        : Boolean(effectivePerms.rejectPosts) || post.reviewerId === ctx.prismaUserId;
    if (!hasPerm) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to review this post.",
      };
    }

    const trimmedComment = input.comment?.trim() || null;

    const outcome = await prisma.$transaction(async (tx) => {
      const nextStatus = input.action === "approve" ? "APPROVED" : "REJECTED";
      const updated = await tx.contentPost.updateMany({
        where: {
          id: post.id,
          workspaceId: ctx.workspaceId,
          status: "PENDING_APPROVAL",
        },
        data:
          input.action === "approve"
            ? {
                status: nextStatus,
                reviewerId: ctx.prismaUserId,
                rejectedAt: null,
                rejectionReason: null,
              }
            : {
                status: nextStatus,
                reviewerId: ctx.prismaUserId,
                rejectedAt: new Date(),
                rejectionReason: trimmedComment,
              },
      });

      if (updated.count === 0) {
        return null;
      }

      const approval = await tx.postApproval.create({
        data: {
          postId: post.id,
          reviewerId: ctx.prismaUserId,
          action: input.action,
          comment: trimmedComment,
        },
      });

      return { approval, status: nextStatus };
    });

    if (!outcome) {
      return {
        ok: false,
        code: "CONFLICT",
        message: "Post status changed before approval could complete.",
      };
    }

    if (input.action === "approve") {
      await createActivityLog({
        workspaceId: ctx.workspaceId,
        userId: ctx.prismaUserId,
        type: "POST_APPROVED",
        action: "Approved post via Unify",
        resourceType: "post",
        resourceId: post.id,
        metadata: { source: "unify", comment: trimmedComment },
      });

      await createNotification({
        workspaceId: ctx.workspaceId,
        userId: post.creatorId,
        type: "POST_APPROVED",
        title: "Post Approved",
        message: `Your post${post.name ? ` ("${post.name}")` : ""} was approved via Unify`,
        data: { postId: post.id, approvalId: outcome.approval.id },
        sendEmailNotification: false,
      }).catch((err) =>
        console.error("[unify:approve_or_reject_post] notify failed", err)
      );
    } else {
      await createActivityLog({
        workspaceId: ctx.workspaceId,
        userId: ctx.prismaUserId,
        type: "POST_REJECTED",
        action: "Rejected post via Unify",
        resourceType: "post",
        resourceId: post.id,
        metadata: { source: "unify", reason: trimmedComment },
      });

      await createNotification({
        workspaceId: ctx.workspaceId,
        userId: post.creatorId,
        type: "POST_REJECTED",
        title: "Post Rejected",
        message: `Your post${post.name ? ` ("${post.name}")` : ""} was rejected: ${trimmedComment}`,
        data: { postId: post.id, approvalId: outcome.approval.id, reason: trimmedComment },
        sendEmailNotification: false,
      }).catch((err) =>
        console.error("[unify:approve_or_reject_post] notify failed", err)
      );
    }

    const href = `/dashboard/${ctx.workspaceId}/content/${post.id}`;
    const data = {
      postId: post.id,
      approvalId: outcome.approval.id,
      action: input.action,
      status: outcome.status,
      comment: trimmedComment,
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "action_result",
        title: input.action === "approve" ? "Post Approved" : "Post Rejected",
        subtitle: post.name || post.id,
        data,
      },
      deepLink: {
        label: "Open Post",
        href,
      },
    };
  },
});

export const scheduleWorkspacePostTool = defineUnifyTool({
  name: "schedule_workspace_post",
  description:
    "Propose scheduling an APPROVED workspace post for automatic publishing on one or more connected workspace social accounts. Requires explicit human confirmation.",
  category: "workspace",
  riskTier: "external_action",
  requiresPostgres: false,
  inputSchema: z.object({
    postId: z.string().min(1).describe("ID of an APPROVED workspace ContentPost"),
    scheduledAt: dateTimeString.describe("ISO 8601 timestamp when the post should publish"),
    socialAccountIds: z
      .array(z.string().min(1))
      .min(1, "At least one connected socialAccountId is required")
      .describe("Prisma SocialAccount IDs to publish to"),
  }),
  summarizeAction(input) {
    return {
      summary: `Schedule post ${input.postId} for ${input.scheduledAt}`,
      preview: {
        postId: input.postId,
        scheduledAt: input.scheduledAt,
        socialAccountIds: input.socialAccountIds,
      },
    };
  },
  async preflight(ctx, input) {
    const permCheck = await hasWorkspacePermission(
      ctx.workspaceId,
      ctx.prismaUserId,
      "schedulePosts"
    );
    if (!permCheck.member) {
      return { ok: false, code: "NOT_FOUND", message: "Workspace membership not found." };
    }
    if (!permCheck.allowed) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to schedule posts.",
      };
    }

    const post = await prisma.contentPost.findUnique({
      where: { id: input.postId },
      select: { id: true, workspaceId: true, name: true, caption: true, status: true },
    });

    if (!post || post.workspaceId !== ctx.workspaceId) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: `Post ${input.postId} was not found in this workspace.`,
      };
    }

    if (post.status !== "APPROVED") {
      return {
        ok: false,
        code: "CONFLICT",
        message: `Only APPROVED posts can be scheduled (current status: ${post.status}). Approve the post first.`,
        actionUrl: `/dashboard/${ctx.workspaceId}/content/${post.id}`,
      };
    }

    const accountsUrl = `/dashboard/${ctx.workspaceId}/settings?tab=accounts`;
    const uniqueIds = Array.from(new Set(input.socialAccountIds));
    const resolvedAccounts: { id: string; platform: string; accountName: string }[] = [];

    for (const accountId of uniqueIds) {
      const access = await canAccessSocialAccount(
        ctx.workspaceId,
        ctx.prismaUserId,
        permCheck.member,
        accountId,
        "canPublish"
      );
      if (!access.account) {
        return {
          ok: false,
          code: "NOT_CONNECTED",
          message: `Social account ${accountId} is not connected to this workspace.`,
          actionUrl: accountsUrl,
        };
      }
      if (!access.allowed) {
        return {
          ok: false,
          code: "forbidden",
          message: `No publish permission for account ${access.account.accountName}.`,
        };
      }
      if (access.account.status !== "CONNECTED") {
        return {
          ok: false,
          code: "NOT_CONNECTED",
          message: `Account ${access.account.accountName} is ${access.account.status.toLowerCase()} and must be reconnected before scheduling.`,
          actionUrl: accountsUrl,
        };
      }
      resolvedAccounts.push({
        id: access.account.id,
        platform: access.account.platform,
        accountName: access.account.accountName,
      });
    }

    const label = post.name ? `"${post.name}"` : post.id;
    return {
      ok: true,
      summary: {
        summary: `Schedule post ${label} for ${new Date(input.scheduledAt).toISOString()} across ${resolvedAccounts.length} account${resolvedAccounts.length === 1 ? "" : "s"}`,
        preview: {
          postId: post.id,
          postName: post.name ?? null,
          captionExcerpt: truncateText(post.caption, 240),
          scheduledAt: new Date(input.scheduledAt).toISOString(),
          socialAccountIds: uniqueIds,
          accounts: resolvedAccounts,
        },
      },
    };
  },
  async execute(ctx, input) {
    const permCheck = await hasWorkspacePermission(
      ctx.workspaceId,
      ctx.prismaUserId,
      "schedulePosts"
    );
    if (!permCheck.member || !permCheck.allowed) {
      return {
        ok: false,
        code: "forbidden",
        message: "Insufficient permissions to schedule posts.",
      };
    }

    const post = await prisma.contentPost.findUnique({
      where: { id: input.postId },
      select: { id: true, workspaceId: true, creatorId: true, name: true, status: true },
    });

    if (!post || post.workspaceId !== ctx.workspaceId) {
      return { ok: false, code: "NOT_FOUND", message: "Post not found in workspace." };
    }
    if (post.status !== "APPROVED") {
      return {
        ok: false,
        code: "CONFLICT",
        message: `Only APPROVED posts can be scheduled (current status: ${post.status}).`,
      };
    }

    const accountsUrl = `/dashboard/${ctx.workspaceId}/settings?tab=accounts`;
    const uniqueAccountIds = Array.from(new Set(input.socialAccountIds));
    const accounts: Array<{ id: string; platform: string; accountName: string }> = [];

    for (const accountId of uniqueAccountIds) {
      const access = await canAccessSocialAccount(
        ctx.workspaceId,
        ctx.prismaUserId,
        permCheck.member,
        accountId,
        "canPublish"
      );
      if (!access.account || access.account.status !== "CONNECTED") {
        return {
          ok: false,
          code: "NOT_CONNECTED",
          message: access.account
            ? `Account ${access.account.accountName} is not connected.`
            : `Social account ${accountId} was not found.`,
          actionUrl: accountsUrl,
        };
      }
      if (!access.allowed) {
        return {
          ok: false,
          code: "forbidden",
          message: `No publish permission for account ${access.account.accountName}.`,
        };
      }
      accounts.push({
        id: access.account.id,
        platform: access.account.platform,
        accountName: access.account.accountName,
      });
    }

    const scheduledDate = new Date(input.scheduledAt);

    const scheduledJobs = await prisma.$transaction(async (tx) => {
      const transitioned = await tx.contentPost.updateMany({
        where: { id: post.id, workspaceId: ctx.workspaceId, status: "APPROVED" },
        data: {
          status: "SCHEDULED",
          scheduledAt: scheduledDate,
          selectedAccounts: JSON.stringify(uniqueAccountIds),
        },
      });

      if (transitioned.count === 0) {
        return null;
      }

      const jobs = [];
      for (const account of accounts) {
        const job = await tx.scheduledJob.upsert({
          where: {
            postId_socialAccountId: {
              postId: post.id,
              socialAccountId: account.id,
            },
          },
          update: {
            platform: account.platform,
            scheduledAt: scheduledDate,
            status: "pending",
            attempts: 0,
            nextRetryAt: null,
            lockedAt: null,
            error: null,
          },
          create: {
            workspaceId: ctx.workspaceId,
            postId: post.id,
            platform: account.platform,
            socialAccountId: account.id,
            scheduledAt: scheduledDate,
            status: "pending",
            maxAttempts: 3,
          },
        });
        jobs.push(job);
      }
      return jobs;
    });

    if (!scheduledJobs) {
      return {
        ok: false,
        code: "CONFLICT",
        message: "Post is already scheduled or no longer APPROVED.",
      };
    }

    await createActivityLog({
      workspaceId: ctx.workspaceId,
      userId: ctx.prismaUserId,
      type: "POST_SCHEDULED",
      action: `Scheduled post for ${scheduledDate.toISOString()} via Unify`,
      resourceType: "post",
      resourceId: post.id,
      metadata: {
        source: "unify",
        scheduledAt: scheduledDate.toISOString(),
        accounts: uniqueAccountIds,
      },
    });

    await createNotification({
      workspaceId: ctx.workspaceId,
      userId: post.creatorId,
      type: "POST_SCHEDULED",
      title: "Post Scheduled",
      message: `Your post has been scheduled for ${scheduledDate.toISOString()}`,
      data: { postId: post.id, scheduledAt: scheduledDate.toISOString() },
      sendEmailNotification: false,
    }).catch((err) =>
      console.error("[unify:schedule_workspace_post] notify failed", err)
    );

    const href = `/dashboard/${ctx.workspaceId}/content/${post.id}`;
    const data = {
      postId: post.id,
      scheduledAt: scheduledDate.toISOString(),
      jobCount: scheduledJobs.length,
      jobs: scheduledJobs.map((j) => ({
        id: j.id,
        platform: j.platform,
        socialAccountId: j.socialAccountId,
        status: j.status,
      })),
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "action_result",
        title: "Post Scheduled",
        subtitle: `${scheduledJobs.length} publishing job${scheduledJobs.length === 1 ? "" : "s"} queued for ${scheduledDate.toISOString()}`,
        data,
      },
      deepLink: {
        label: "View Scheduled Post",
        href,
      },
    };
  },
});

export const queueRedditPostTool = defineUnifyTool({
  name: "queue_reddit_post",
  description:
    "Propose adding a self-post to the rate-limited Reddit posting queue (`reddit_post_queue`). Requires explicit human confirmation before enqueueing; never submits directly to Reddit.",
  category: "reddit",
  riskTier: "external_action",
  requiresPostgres: true,
  inputSchema: z.object({
    subreddit: z
      .string()
      .trim()
      .min(1, "Subreddit is required")
      .max(50)
      .describe("Target subreddit name (e.g. 'SaaS' or 'r/SaaS')"),
    title: z.string().trim().min(1, "Title is required").max(300),
    body: z.string().max(40000).default(""),
    scheduledFor: dateTimeString.describe(
      "ISO 8601 timestamp when the Reddit publishing worker may send this post"
    ),
    flairId: z.string().trim().max(80).optional().nullable(),
  }),
  summarizeAction(input) {
    const cleanSub = input.subreddit.replace(/^\/?r\//, "").trim();
    return {
      summary: `Queue Reddit post "${truncateText(input.title, 80)}" to r/${cleanSub}`,
      preview: {
        subreddit: cleanSub,
        title: input.title,
        bodyExcerpt: truncateText(input.body, 300),
        scheduledFor: input.scheduledFor,
        flairId: input.flairId ?? null,
      },
    };
  },
  async preflight(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Queueing a Reddit post");
    if (pgError) return pgError;

    const reddit = await findConnectedPlatform(ctx.userId, "reddit");
    if (!reddit) {
      return notConnectedResult("Reddit");
    }

    if (!reddit.grantedScopes.includes("submit")) {
      return needsScopeResult(
        "Reddit",
        "submit",
        'Posting to Reddit requires the "submit" permission, which was not granted. Reconnect Reddit with posting enabled.'
      );
    }

    const cleanSub = normaliseSubreddits([input.subreddit]).split("+")[0] ?? "";
    if (!cleanSub) {
      return {
        ok: false,
        code: "invalid_input",
        message: "Provide a valid subreddit name (letters, numbers, and underscores only).",
      };
    }

    const willWaitFor = await rateLimitBlock(reddit.id, cleanSub);

    return {
      ok: true,
      summary: {
        summary: `Queue Reddit post "${truncateText(input.title, 80)}" to r/${cleanSub} (${reddit.handle})`,
        preview: {
          subreddit: cleanSub,
          title: input.title,
          body: input.body,
          bodyExcerpt: truncateText(input.body, 300),
          scheduledFor: new Date(input.scheduledFor).toISOString(),
          flairId: input.flairId ?? null,
          accountHandle: reddit.handle,
          rateLimitWindow: {
            willWaitFor,
            limits: RATE_LIMITS,
          },
        },
      },
    };
  },
  async execute(ctx, input) {
    const pgError = checkPostgresReady(ctx, "Queueing a Reddit post");
    if (pgError) return pgError;

    const reddit = await findConnectedPlatform(ctx.userId, "reddit");
    if (!reddit) {
      return notConnectedResult("Reddit");
    }

    if (!reddit.grantedScopes.includes("submit")) {
      return needsScopeResult(
        "Reddit",
        "submit",
        'Posting to Reddit requires the "submit" permission.'
      );
    }

    const cleanSub = normaliseSubreddits([input.subreddit]).split("+")[0] ?? "";
    if (!cleanSub) {
      return {
        ok: false,
        code: "invalid_input",
        message: "Invalid subreddit name.",
      };
    }

    try {
      const queued = await enqueuePost(ctx.userId, {
        connectionId: reddit.id,
        subreddit: cleanSub,
        title: input.title,
        body: input.body,
        flairId: input.flairId ?? null,
        scheduledFor: new Date(input.scheduledFor),
      });

      const willWaitFor = await rateLimitBlock(reddit.id, cleanSub);

      await createActivityLog({
        workspaceId: ctx.workspaceId,
        userId: ctx.prismaUserId,
        type: "REDDIT_POST_QUEUED",
        action: `Queued Reddit post to r/${cleanSub} via Unify`,
        resourceType: "reddit_queue",
        resourceId: queued.id,
        metadata: {
          source: "unify",
          subreddit: cleanSub,
          title: queued.title,
          scheduledFor: queued.scheduledFor,
        },
      }).catch((err) =>
        console.error("[unify:queue_reddit_post] activity log failed", err)
      );

      const data = {
        queueId: queued.id,
        subreddit: queued.subreddit,
        title: queued.title,
        status: queued.status,
        scheduledFor: queued.scheduledFor,
        willWaitFor,
        rateLimits: RATE_LIMITS,
      };

      return {
        ok: true,
        data,
        uiCard: {
          type: "action_result",
          title: "Reddit Post Queued",
          subtitle: `r/${queued.subreddit} · scheduled ${queued.scheduledFor}`,
          data,
        },
        deepLink: {
          label: "View Reddit Queue",
          href: "/dashboard/trends",
        },
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Could not queue Reddit post.";
      if (msg.includes("reddit_post_queue_no_dupes")) {
        return {
          ok: false,
          code: "CONFLICT",
          message: "That exact title is already queued or posted to this subreddit.",
          actionUrl: "/dashboard/trends",
        };
      }
      throw error;
    }
  },
});

export const inviteTeamMemberTool = defineUnifyTool({
  name: "invite_team_member",
  description:
    "Propose inviting a new teammate to the current FED Labs workspace via email. Requires explicit human confirmation before creating the invitation or sending any email.",
  category: "team",
  riskTier: "external_action",
  requiresPostgres: false,
  inputSchema: z.object({
    email: z.string().trim().toLowerCase().email("Valid email address required").max(254),
    role: INVITE_ROLES.default("CONTENT_CREATOR"),
    recipientName: z.string().trim().max(100).optional().nullable(),
    message: z.string().trim().max(1000).optional().nullable(),
  }),
  summarizeAction(input) {
    return {
      summary: `Invite ${input.email} as ${input.role.replace(/_/g, " ")}`,
      preview: {
        email: input.email,
        role: input.role,
        recipientName: input.recipientName ?? null,
        message: input.message ?? null,
      },
    };
  },
  async preflight(ctx, input) {
    const permCheck = await hasWorkspacePermission(
      ctx.workspaceId,
      ctx.prismaUserId,
      "manageMembers"
    );
    if (!permCheck.member) {
      return { ok: false, code: "NOT_FOUND", message: "Workspace membership not found." };
    }
    if (!permCheck.allowed) {
      return {
        ok: false,
        code: "forbidden",
        message: "Only workspace admins with member management access can send invitations.",
      };
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const existingMember = await prisma.workspaceMember.findFirst({
      where: {
        workspaceId: ctx.workspaceId,
        user: { email: normalizedEmail },
      },
      select: { id: true },
    });
    if (existingMember) {
      return {
        ok: false,
        code: "CONFLICT",
        message: `${normalizedEmail} is already a member of this workspace.`,
        actionUrl: `/dashboard/${ctx.workspaceId}/team`,
      };
    }

    const existingPending = await prisma.workspaceInvitation.findFirst({
      where: {
        workspaceId: ctx.workspaceId,
        email: normalizedEmail,
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (existingPending) {
      return {
        ok: false,
        code: "CONFLICT",
        message: `A pending invitation already exists for ${normalizedEmail}.`,
        actionUrl: `/dashboard/${ctx.workspaceId}/team`,
      };
    }

    const canonicalRole = normalizeInvitationRole(input.role);
    return {
      ok: true,
      summary: {
        summary: `Send workspace invitation to ${normalizedEmail} (${canonicalRole.replace(/_/g, " ")})`,
        preview: {
          email: normalizedEmail,
          role: canonicalRole,
          recipientName: input.recipientName ?? null,
          message: input.message ?? null,
          workspaceName: ctx.workspaceName,
        },
      },
    };
  },
  async execute(ctx, input) {
    const permCheck = await hasWorkspacePermission(
      ctx.workspaceId,
      ctx.prismaUserId,
      "manageMembers"
    );
    if (!permCheck.member || !permCheck.allowed) {
      return {
        ok: false,
        code: "forbidden",
        message: "Only admins can send workspace invitations.",
      };
    }

    const sender = await prisma.user.findUnique({
      where: { id: ctx.prismaUserId },
      select: { name: true, email: true },
    });

    const result = await createAndSendWorkspaceInvitation({
      workspaceId: ctx.workspaceId,
      senderId: ctx.prismaUserId,
      inviterName: sender?.name || sender?.email || "Founder",
      inviterEmail: sender?.email ?? null,
      email: input.email,
      recipientName: input.recipientName ?? null,
      role: input.role,
      personalMessage: input.message ?? null,
      strictEmailDelivery: false,
    });

    if (!result.ok) {
      return {
        ok: false,
        code: result.requiresGmailAuth ? "NOT_CONNECTED" : "execution_failed",
        message: result.error,
        actionUrl: `/dashboard/${ctx.workspaceId}/team`,
      };
    }

    const href = `/dashboard/${ctx.workspaceId}/team`;
    const data = {
      invitationId: result.invitation.id,
      email: result.invitation.email,
      role: result.invitation.role,
      status: result.invitation.status,
      emailSent: result.invitation.emailSent,
      sentFromGmail: result.invitation.sentFromGmail ?? null,
      href,
    };

    return {
      ok: true,
      data,
      uiCard: {
        type: "action_result",
        title: "Invitation Sent",
        subtitle: `${result.invitation.email} · ${result.invitation.role}`,
        data,
      },
      deepLink: {
        label: "Manage Team",
        href,
      },
    };
  },
});

export const TIER2_WRITE_TOOLS = [
  createContentDraftTool,
  addPostCommentTool,
  createCalendarEventTool,
  createRedditWatchTool,
];

export const TIER3_EXTERNAL_ACTION_TOOLS = [
  approveOrRejectPostTool,
  scheduleWorkspacePostTool,
  queueRedditPostTool,
  inviteTeamMemberTool,
];

export const ACTION_TOOLS = [
  ...TIER2_WRITE_TOOLS,
  ...TIER3_EXTERNAL_ACTION_TOOLS,
];
