import "server-only";

import { getCurrentUserId } from "@/lib/auth/current-user";
import { isDatabaseConfigured } from "@/lib/db/client";
import { getOrCreateDefaultWorkspace } from "@/lib/local-founder";

import type { UnifyContext } from "./types";

/**
 * Resolve the Unify request context entirely on the server. Nothing here is
 * taken from the request body, so a client cannot act on another workspace.
 */
export async function resolveUnifyContext(
  options: { threadId?: string } = {}
): Promise<UnifyContext> {
  const postgresReady = isDatabaseConfigured();
  const [{ user, workspace }, userId] = await Promise.all([
    getOrCreateDefaultWorkspace(),
    getCurrentUserId(),
  ]);

  return {
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    prismaUserId: user.id,
    userId,
    postgresReady,
    threadId: options.threadId,
  };
}
