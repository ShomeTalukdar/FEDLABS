import { encryptToken } from "@/lib/crypto";
import { getOrCreateDefaultWorkspace } from "@/lib/local-founder";
import type { ProviderIdentity, TokenSet } from "@/lib/oauth/types";
import { prisma } from "@/lib/prisma";
import { normalizePlatform } from "@/lib/social/oauth";
import type { ConnectionStatus, PlatformId } from "@/types/connections";

export interface SyncConnectionInput {
  platform: PlatformId;
  identity: ProviderIdentity;
  tokens: TokenSet;
  status: ConnectionStatus;
}

export interface SyncConnectionResult {
  synced: boolean;
  socialAccountId?: string;
  workspaceId?: string;
  reason?: string;
}

/**
 * Mirrors a Growth Engine PostgreSQL OAuth connection (X, LinkedIn, Instagram,
 * or Facebook) into the active default Prisma workspace's `SocialAccount` and
 * grants full owner `AccountPermission` so workspace scheduling & Unify both
 * see the account immediately after connecting once.
 *
 * Non-fatal by design: any Prisma or encryption failure is logged as a
 * structured warning and never breaks the primary Postgres OAuth callback.
 */
export async function syncConnectionToWorkspaceSocialAccount(
  input: SyncConnectionInput
): Promise<SyncConnectionResult> {
  const workspacePlatform = normalizePlatform(input.platform);
  if (!workspacePlatform) {
    return { synced: false, reason: "unsupported_workspace_platform" };
  }

  try {
    const { user, workspace } = await getOrCreateDefaultWorkspace();

    const encryptedAccessToken = encryptToken(input.tokens.accessToken);
    const encryptedRefreshToken = input.tokens.refreshToken
      ? encryptToken(input.tokens.refreshToken)
      : null;

    const accountName =
      input.identity.displayName?.trim() ||
      input.identity.handle?.trim() ||
      `${workspacePlatform} Account`;
    const accountUsername = input.identity.handle?.trim() || null;
    const scope = input.tokens.scopes.length > 0 ? input.tokens.scopes.join(" ") : null;
    const tokenExpiresAt = input.tokens.expiresAt ?? null;
    const accountStatus =
      input.status === "connected" || input.status === "scope_insufficient"
        ? "CONNECTED"
        : "EXPIRED";

    const account = await prisma.socialAccount.upsert({
      where: {
        workspaceId_platform_platformAccountId: {
          workspaceId: workspace.id,
          platform: workspacePlatform,
          platformAccountId: input.identity.providerAccountId,
        },
      },
      update: {
        accountName,
        accountUsername,
        accessToken: encryptedAccessToken,
        // Preserve existing refresh token when the provider does not issue a new one.
        refreshToken: encryptedRefreshToken ?? undefined,
        tokenExpiresAt,
        scope,
        status: accountStatus,
      },
      create: {
        workspaceId: workspace.id,
        platform: workspacePlatform,
        platformAccountId: input.identity.providerAccountId,
        accountName,
        accountUsername,
        accessToken: encryptedAccessToken,
        refreshToken: encryptedRefreshToken,
        tokenExpiresAt,
        scope,
        status: accountStatus,
        ownerId: user.id,
      },
    });

    await prisma.accountPermission.upsert({
      where: {
        socialAccountId_userId: {
          socialAccountId: account.id,
          userId: user.id,
        },
      },
      update: {
        canRead: true,
        canWrite: true,
        canPublish: true,
        canManage: true,
      },
      create: {
        socialAccountId: account.id,
        userId: user.id,
        canRead: true,
        canWrite: true,
        canPublish: true,
        canManage: true,
      },
    });

    return {
      synced: true,
      socialAccountId: account.id,
      workspaceId: workspace.id,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn("[oauth:prisma-sync] Failed to mirror connection to workspace SocialAccount", {
      platform: input.platform,
      workspacePlatform,
      providerAccountId: input.identity.providerAccountId,
      error: message,
    });
    return { synced: false, reason: message };
  }
}
