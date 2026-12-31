import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getOrCreateDefaultWorkspaceMock,
  socialAccountUpsertMock,
  accountPermissionUpsertMock,
} = vi.hoisted(() => ({
  getOrCreateDefaultWorkspaceMock: vi.fn(),
  socialAccountUpsertMock: vi.fn(),
  accountPermissionUpsertMock: vi.fn(),
}));

vi.mock("@/lib/local-founder", () => ({
  getOrCreateDefaultWorkspace: getOrCreateDefaultWorkspaceMock,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    socialAccount: {
      upsert: socialAccountUpsertMock,
    },
    accountPermission: {
      upsert: accountPermissionUpsertMock,
    },
  },
}));

import { decryptToken } from "@/lib/crypto";
import { syncConnectionToWorkspaceSocialAccount } from "./prisma-sync";

describe("syncConnectionToWorkspaceSocialAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TOKEN_ENCRYPTION_KEY = "unit-test-encryption-secret-key-32b";
    getOrCreateDefaultWorkspaceMock.mockResolvedValue({
      user: { id: "user_founder_1", email: "founder@fedlabs.local" },
      workspace: { id: "ws_default_1", name: "FED Labs Workspace" },
    });
    socialAccountUpsertMock.mockResolvedValue({ id: "sa_x_1" });
    accountPermissionUpsertMock.mockResolvedValue({ id: "perm_1" });
  });

  it("mirrors X, LinkedIn, Instagram, and Facebook into Prisma SocialAccount with encrypted tokens and owner permissions", async () => {
    const expiresAt = new Date("2027-01-01T00:00:00.000Z");

    const result = await syncConnectionToWorkspaceSocialAccount({
      platform: "x",
      identity: {
        providerAccountId: "x-user-99",
        handle: "@founder_x",
        displayName: "Founder X",
        avatarUrl: null,
        accountType: "personal",
      },
      tokens: {
        accessToken: "plain-access-secret",
        refreshToken: "plain-refresh-secret",
        tokenType: "Bearer",
        scopes: ["tweet.read", "tweet.write", "users.read"],
        expiresAt,
        refreshTokenExpiresAt: null,
      },
      status: "connected",
    });

    expect(result).toEqual({
      synced: true,
      socialAccountId: "sa_x_1",
      workspaceId: "ws_default_1",
    });

    expect(socialAccountUpsertMock).toHaveBeenCalledTimes(1);
    const upsertArg = socialAccountUpsertMock.mock.calls[0][0];
    expect(upsertArg.where).toEqual({
      workspaceId_platform_platformAccountId: {
        workspaceId: "ws_default_1",
        platform: "X",
        platformAccountId: "x-user-99",
      },
    });
    expect(upsertArg.create.accessToken).toMatch(/^enc:v1:/);
    expect(decryptToken(upsertArg.create.accessToken)).toBe("plain-access-secret");
    expect(upsertArg.create.refreshToken).toMatch(/^enc:v1:/);
    expect(decryptToken(upsertArg.create.refreshToken)).toBe("plain-refresh-secret");
    expect(upsertArg.create.scope).toBe("tweet.read tweet.write users.read");
    expect(upsertArg.create.ownerId).toBe("user_founder_1");
    expect(upsertArg.create.status).toBe("CONNECTED");

    expect(accountPermissionUpsertMock).toHaveBeenCalledWith({
      where: {
        socialAccountId_userId: {
          socialAccountId: "sa_x_1",
          userId: "user_founder_1",
        },
      },
      update: {
        canRead: true,
        canWrite: true,
        canPublish: true,
        canManage: true,
      },
      create: {
        socialAccountId: "sa_x_1",
        userId: "user_founder_1",
        canRead: true,
        canWrite: true,
        canPublish: true,
        canManage: true,
      },
    });
  });

  it("skips platforms not represented in Prisma SocialAccount (reddit, youtube)", async () => {
    const redditRes = await syncConnectionToWorkspaceSocialAccount({
      platform: "reddit",
      identity: {
        providerAccountId: "reddit-1",
        handle: "u/founder",
        displayName: "founder",
        avatarUrl: null,
        accountType: "personal",
      },
      tokens: {
        accessToken: "tok",
        refreshToken: null,
        tokenType: "Bearer",
        scopes: ["identity"],
        expiresAt: null,
        refreshTokenExpiresAt: null,
      },
      status: "connected",
    });

    expect(redditRes).toEqual({
      synced: false,
      reason: "unsupported_workspace_platform",
    });
    expect(getOrCreateDefaultWorkspaceMock).not.toHaveBeenCalled();
    expect(socialAccountUpsertMock).not.toHaveBeenCalled();
  });

  it("does not overwrite an existing refresh token when the provider omits one on reconnect", async () => {
    await syncConnectionToWorkspaceSocialAccount({
      platform: "linkedin",
      identity: {
        providerAccountId: "li-42",
        handle: "founder-li",
        displayName: "Founder LI",
        avatarUrl: null,
        accountType: "personal",
      },
      tokens: {
        accessToken: "new-access",
        refreshToken: null,
        tokenType: "Bearer",
        scopes: ["w_member_social"],
        expiresAt: null,
        refreshTokenExpiresAt: null,
      },
      status: "connected",
    });

    const upsertArg = socialAccountUpsertMock.mock.calls[0][0];
    expect(upsertArg.update.refreshToken).toBeUndefined();
    expect(upsertArg.create.refreshToken).toBeNull();
  });

  it("logs a structured warning and never throws if Prisma sync fails", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    socialAccountUpsertMock.mockRejectedValueOnce(new Error("SQLITE_BUSY"));

    const result = await syncConnectionToWorkspaceSocialAccount({
      platform: "instagram",
      identity: {
        providerAccountId: "ig-7",
        handle: "@founder_ig",
        displayName: "Founder IG",
        avatarUrl: null,
        accountType: "business",
      },
      tokens: {
        accessToken: "ig-token",
        refreshToken: null,
        tokenType: "Bearer",
        scopes: ["instagram_basic"],
        expiresAt: null,
        refreshTokenExpiresAt: null,
      },
      status: "connected",
    });

    expect(result).toEqual({ synced: false, reason: "SQLITE_BUSY" });
    expect(warnSpy).toHaveBeenCalledWith(
      "[oauth:prisma-sync] Failed to mirror connection to workspace SocialAccount",
      expect.objectContaining({
        platform: "instagram",
        workspacePlatform: "INSTAGRAM",
        providerAccountId: "ig-7",
        error: "SQLITE_BUSY",
      })
    );
    warnSpy.mockRestore();
  });
});
