import { Metadata } from "next";
import { getActiveSession } from '@/lib/local-founder';
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getWorkspaceMember } from "@/lib/auth-utils";
import { getEffectivePermissions } from "@/lib/rbac";
import DashboardLayout from "../DashboardLayout";
import { SettingsContent } from "./settings-content";

interface PageProps {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{
    tab?: string;
    oauthSuccess?: string;
    oauthError?: string;
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { workspaceId } = await params;
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { name: true },
  });
  return {
    title: workspace ? `Settings | ${workspace.name} | Unify` : "Settings | Unify",
  };
}

export default async function SettingsPage({ params, searchParams }: PageProps) {
  const session = await getActiveSession();

  const [{ workspaceId }, query] = await Promise.all([params, searchParams]);

  const member = await getWorkspaceMember(workspaceId, session.user.id);
  if (!member) {
    redirect("/dashboard");
  }

  const [socialAccountsRaw, membersRaw, workspace, effectivePermissions] = await Promise.all([
    prisma.socialAccount.findMany({
      where: { workspaceId },
      include: {
        owner: { select: { id: true, name: true, email: true, image: true } },
        permissions: {
          include: {
            user: { select: { id: true, name: true, email: true, image: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.workspaceMember.findMany({
      where: { workspaceId },
      include: { user: { select: { id: true, name: true, email: true, image: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, slug: true, description: true, ownerId: true },
    }),
    getEffectivePermissions(workspaceId, member),
  ]);

  if (!workspace) {
    redirect("/dashboard");
  }

  const socialAccounts = socialAccountsRaw.map((a) => ({
    id: a.id,
    platform: a.platform,
    platformAccountId: a.platformAccountId,
    accountName: a.accountName,
    accountUsername: a.accountUsername,
    tokenExpiresAt: a.tokenExpiresAt?.toISOString() || null,
    scope: a.scope,
    status: a.status,
    ownerId: a.ownerId,
    owner: a.owner,
    permissions: a.permissions.map((p) => ({
      id: p.id,
      userId: p.userId,
      canRead: p.canRead,
      canWrite: p.canWrite,
      canPublish: p.canPublish,
      canManage: p.canManage,
      user: p.user,
    })),
  }));

  const members = membersRaw.map((m) => ({
    id: m.id,
    userId: m.userId,
    role: m.role,
    permissions: typeof m.permissions === "string" ? JSON.parse(m.permissions) : m.permissions,
    joinedAt: m.joinedAt.toISOString(),
    user: m.user,
  }));

  const isOwner = workspace.ownerId === session.user.id;
  const initialTab =
    query.tab === "accounts" || query.tab === "members" || query.tab === "general"
      ? query.tab
      : "general";

  return (
    <DashboardLayout
      workspace={{
        id: workspaceId,
        name: workspace.name || "Workspace",
        slug: workspace.slug || "",
        userRole: member.role,
      }}
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        image: session.user.image,
      }}
    >
      <SettingsContent
        socialAccounts={socialAccounts}
        members={members}
        workspace={workspace}
        currentUserId={session.user.id}
        workspaceId={workspaceId}
        canManageMembers={isOwner || member.role === "ADMIN" || Boolean(effectivePermissions.manageMembers)}
        canManageSettings={isOwner || member.role === "ADMIN" || Boolean(effectivePermissions.manageSettings)}
        canManageSocialAccounts={isOwner || member.role === "ADMIN" || Boolean(effectivePermissions.manageSocialAccounts)}
        initialTab={initialTab}
        oauthSuccess={query.oauthSuccess ?? null}
        oauthError={query.oauthError ?? null}
      />
    </DashboardLayout>
  );
}
