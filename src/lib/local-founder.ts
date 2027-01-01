import { prisma } from "@/lib/prisma";
import { DEFAULT_ROLE_PERMISSIONS, ensurePermissionCatalog } from "@/lib/rbac";

const DEFAULT_FOUNDER_EMAIL = (
  process.env.LOCAL_USER_EMAIL?.trim() || "founder@fedlabs.local"
).toLowerCase();
const DEFAULT_FOUNDER_NAME =
  process.env.LOCAL_USER_NAME?.trim() || "Founder";
const DEFAULT_WORKSPACE_NAME = "FED Labs Workspace";
const DEFAULT_WORKSPACE_SLUG = "fed-labs-workspace";

export interface LocalFounderUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Resolves the single local founder user in Prisma, creating it automatically
 * on first access so workspace routes work with zero login barrier.
 */
export async function getOrCreateDefaultUser(): Promise<LocalFounderUser> {
  const email = (
    process.env.LOCAL_USER_EMAIL?.trim() || DEFAULT_FOUNDER_EMAIL
  ).toLowerCase();
  const name = process.env.LOCAL_USER_NAME?.trim() || DEFAULT_FOUNDER_NAME;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (existing) return existing;

  return prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name,
      emailVerified: new Date(),
    },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

export async function getActiveSession() {
  const user = await getOrCreateDefaultUser();
  return { user };
}

/**
 * Ensures the default founder has at least one ADMIN workspace in Prisma
 * ("FED Labs Workspace") and returns the active user, workspace, and membership.
 */
export async function getOrCreateDefaultWorkspace() {
  const user = await getOrCreateDefaultUser();

  const existingMembership = await prisma.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: { joinedAt: "asc" },
    include: { workspace: true },
  });

  if (existingMembership) {
    return {
      user,
      workspace: existingMembership.workspace,
      membership: existingMembership,
    };
  }

  await ensurePermissionCatalog();

  const existingBySlug = await prisma.workspace.findUnique({
    where: { slug: DEFAULT_WORKSPACE_SLUG },
  });

  if (existingBySlug) {
    const membership = await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: existingBySlug.id,
          userId: user.id,
        },
      },
      update: {},
      create: {
        workspaceId: existingBySlug.id,
        userId: user.id,
        role: "ADMIN",
        permissions: "{}",
      },
      include: { workspace: true },
    });
    return { user, workspace: existingBySlug, membership };
  }

  const workspace = await prisma.workspace.create({
    data: {
      name: DEFAULT_WORKSPACE_NAME,
      slug: DEFAULT_WORKSPACE_SLUG,
      ownerId: user.id,
      members: {
        create: {
          userId: user.id,
          role: "ADMIN",
          permissions: "{}",
        },
      },
      roles: {
        create: [
          {
            name: "ADMIN",
            description: "Full workspace access",
            permissions: JSON.stringify(DEFAULT_ROLE_PERMISSIONS.ADMIN),
            isSystem: true,
          },
          {
            name: "MARKETING_MANAGER",
            description: "Manage marketing campaigns and content",
            permissions: JSON.stringify(
              DEFAULT_ROLE_PERMISSIONS.MARKETING_MANAGER
            ),
            isSystem: true,
          },
          {
            name: "CONTENT_CREATOR",
            description: "Create and edit content",
            permissions: JSON.stringify(
              DEFAULT_ROLE_PERMISSIONS.CONTENT_CREATOR
            ),
            isSystem: true,
          },
          {
            name: "REVIEWER",
            description: "Review and approve content",
            permissions: JSON.stringify(DEFAULT_ROLE_PERMISSIONS.REVIEWER),
            isSystem: true,
          },
        ],
      },
    },
    include: {
      members: {
        where: { userId: user.id },
        take: 1,
      },
    },
  });

  return {
    user,
    workspace,
    membership: workspace.members[0],
  };
}
