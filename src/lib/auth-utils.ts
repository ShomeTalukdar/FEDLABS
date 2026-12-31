import { prisma } from './prisma';
import { getAppBaseUrl, sendNotificationEmail } from './email';
import { getOrCreateDefaultUser } from './local-founder';

export async function getSession() {
  const user = await getOrCreateDefaultUser();
  return { user };
}

export async function getCurrentUser() {
  return await getOrCreateDefaultUser();
}

export async function requireAuth() {
  return await getOrCreateDefaultUser();
}

export async function getUserWorkspaces(userId: string) {
  return await prisma.workspaceMember.findMany({
    where: { userId },
    include: {
      workspace: {
        include: {
          owner: {
            select: { id: true, name: true, email: true, image: true },
          },
          _count: {
            select: { members: true, posts: true, socialAccounts: true },
          },
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });
}

export async function getWorkspaceMember(workspaceId: string, userId: string) {
  return await prisma.workspaceMember.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId },
    },
    include: {
      workspace: true,
    },
  });
}

export async function checkWorkspacePermission(
  workspaceId: string,
  userId: string,
  requiredRoles?: string[]
) {
  const member = await getWorkspaceMember(workspaceId, userId);
  if (!member) return false;

  if (requiredRoles && !requiredRoles.includes(member.role)) {
    return false;
  }

  return true;
}

export async function checkAccountPermission(
  socialAccountId: string,
  userId: string,
  requiredPermission: 'canRead' | 'canWrite' | 'canPublish' | 'canManage' = 'canRead'
) {
  const permission = await prisma.accountPermission.findUnique({
    where: {
      socialAccountId_userId: { socialAccountId, userId },
    },
  });

  if (!permission) return false;
  return permission[requiredPermission];
}

export async function getWorkspaceWithMembers(workspaceId: string) {
  return await prisma.workspace.findUnique({
    where: { id: workspaceId },
    include: {
      members: {
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
        orderBy: { joinedAt: 'asc' },
      },
      owner: {
        select: { id: true, name: true, email: true, image: true },
      },
    },
  });
}

export async function createActivityLog(data: {
  workspaceId: string;
  userId: string;
  type: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, unknown>;
}) {
  const activityData = {
    ...data,
    metadata: data.metadata ? JSON.stringify(data.metadata) : undefined,
  };
  return await prisma.activityLog.create({ data: activityData });
}

export async function createNotification(data: {
  workspaceId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  sendEmailNotification?: boolean;
}) {
  const notificationData = {
    workspaceId: data.workspaceId,
    userId: data.userId,
    type: data.type,
    title: data.title,
    message: data.message,
    data: data.data ? JSON.stringify(data.data) : undefined,
  };
  const created = await prisma.notification.create({ data: notificationData });

  if (data.sendEmailNotification !== false) {
    try {
      const [recipient, workspace] = await Promise.all([
        prisma.user.findUnique({
          where: { id: data.userId },
          select: { email: true, name: true },
        }),
        prisma.workspace.findUnique({
          where: { id: data.workspaceId },
          select: { name: true },
        }),
      ]);

      if (recipient?.email) {
        const base = getAppBaseUrl();
        const postId = typeof data.data?.postId === 'string' ? data.data.postId : undefined;
        const token = typeof data.data?.token === 'string' ? data.data.token : undefined;
        const actionUrl = token
          ? `${base}/invite/${token}`
          : postId
            ? `${base}/dashboard/${data.workspaceId}/content/${postId}`
            : `${base}/dashboard/${data.workspaceId}`;

        await sendNotificationEmail({
          to: recipient.email,
          recipientName: recipient.name,
          title: data.title,
          message: data.message,
          workspaceName: workspace?.name,
          actionUrl,
        });
      }
    } catch (err) {
      console.error('[Notification] Failed to send email notification:', err);
    }
  }

  return created;
}

export async function notifyWorkspaceMembers(
  workspaceId: string,
  excludeUserId: string,
  notification: Omit<Parameters<typeof createNotification>[0], 'workspaceId' | 'userId'>
) {
  const members = await prisma.workspaceMember.findMany({
    where: {
      workspaceId,
      userId: { not: excludeUserId },
    },
    select: { userId: true },
  });

  await Promise.all(
    members.map((member) =>
      createNotification({
        workspaceId,
        userId: member.userId,
        ...notification,
      })
    )
  );
}
