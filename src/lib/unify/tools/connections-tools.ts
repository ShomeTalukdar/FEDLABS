import "server-only";

import { z } from "zod";

import { listConnections } from "@/lib/connections/repo";
import { isDatabaseConfigured } from "@/lib/db/client";
import { CAPABILITIES, hasOwnAnalytics, hasTrends } from "@/lib/platforms/capabilities";
import { prisma } from "@/lib/prisma";
import type { Connection, PlatformId } from "@/types/connections";

import { defineUnifyTool } from "../types";

function summarizeGrowthConnection(connection: Connection) {
  const cap = CAPABILITIES[connection.platform];
  return {
    id: connection.id,
    platform: connection.platform,
    handle: connection.handle,
    displayName: connection.displayName,
    accountType: connection.accountType,
    isPrimary: connection.isPrimary,
    status: connection.status,
    statusDetail: connection.statusDetail ?? null,
    grantedScopes: connection.grantedScopes,
    canAutoRenew: connection.canAutoRenew,
    connectedAt: connection.connectedAt,
    lastSyncedAt: connection.lastSyncedAt,
    store: "growth_engine" as const,
    capabilities: {
      role: "research_and_analytics" as const,
      research: hasTrends(connection.platform),
      analytics: hasOwnAnalytics(connection.platform) || cap.audience === "available",
      audience: cap.audience,
      ownContent: cap.ownContent,
      trends: cap.trends,
      publishing: cap.publishing,
      reason: cap.reason,
      remedy: cap.remedy,
    },
  };
}

export const getEcosystemStatusTool = defineUnifyTool({
  name: "get_ecosystem_status",
  description:
    "Inspect all connected social platforms across both the Growth Engine (PostgreSQL OAuth connections for research & analytics) and the Workspace Engine (Prisma SQLite social accounts for team content scheduling). Never returns OAuth tokens.",
  category: "connections",
  riskTier: "read",
  requiresPostgres: false,
  inputSchema: z.object({}),
  async execute(ctx) {
    const postgresActive = ctx.postgresReady && isDatabaseConfigured();

    let growthConnections: ReturnType<typeof summarizeGrowthConnection>[] = [];
    let postgresWarning: string | null = null;

    if (postgresActive) {
      try {
        const connections = await listConnections(ctx.userId);
        growthConnections = connections.map(summarizeGrowthConnection);
      } catch (error) {
        console.error("[unify:get_ecosystem_status] postgres read failed", error);
        postgresWarning =
          "PostgreSQL is configured, but growth connections could not be read. Verify migrations have run.";
      }
    }

    // Explicit select: NEVER read accessToken or refreshToken from Prisma.
    const workspaceAccountsRaw = await prisma.socialAccount.findMany({
      where: { workspaceId: ctx.workspaceId },
      select: {
        id: true,
        platform: true,
        platformAccountId: true,
        accountName: true,
        accountUsername: true,
        status: true,
        scope: true,
        tokenExpiresAt: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 25,
    });

    const workspaceAccounts = workspaceAccountsRaw.map((acc) => ({
      id: acc.id,
      platform: acc.platform.toLowerCase(),
      accountName: acc.accountName,
      handle: acc.accountUsername ?? acc.accountName,
      status: acc.status,
      scope: acc.scope ?? null,
      tokenExpiresAt: acc.tokenExpiresAt ? acc.tokenExpiresAt.toISOString() : null,
      connectedAt: acc.createdAt.toISOString(),
      store: "workspace_engine" as const,
      capabilities: {
        role: "workspace_scheduling" as const,
        research: false,
        analytics: false,
        workspaceScheduling: true,
      },
    }));

    const connectedGrowthPlatforms = [
      ...new Set(
        growthConnections
          .filter((c) => c.status === "connected")
          .map((c) => c.platform)
      ),
    ] as PlatformId[];

    const connectedWorkspacePlatforms = [
      ...new Set(
        workspaceAccounts
          .filter((a) => a.status === "CONNECTED")
          .map((a) => a.platform)
      ),
    ];

    const summary = {
      workspaceId: ctx.workspaceId,
      workspaceName: ctx.workspaceName,
      postgresActive,
      postgresWarning,
      growthConnectedCount: growthConnections.filter((c) => c.status === "connected").length,
      growthTotalCount: growthConnections.length,
      workspaceConnectedCount: workspaceAccounts.filter((a) => a.status === "CONNECTED").length,
      workspaceTotalCount: workspaceAccounts.length,
      connectedGrowthPlatforms,
      connectedWorkspacePlatforms,
    };

    const data = {
      summary,
      growthConnections,
      workspaceAccounts,
    };

    const totalConnected =
      summary.growthConnectedCount + summary.workspaceConnectedCount;

    return {
      ok: true,
      data,
      uiCard: {
        type: "ecosystem_status",
        title: "Connected Ecosystem",
        subtitle: postgresActive
          ? `${totalConnected} active connection${totalConnected === 1 ? "" : "s"} · PostgreSQL active`
          : `${summary.workspaceConnectedCount} workspace account${summary.workspaceConnectedCount === 1 ? "" : "s"} · PostgreSQL not configured`,
        data,
      },
      deepLink: {
        label: "Manage Connections",
        href: "/dashboard/connections",
      },
    };
  },
});

export const CONNECTIONS_TOOLS = [getEcosystemStatusTool];
