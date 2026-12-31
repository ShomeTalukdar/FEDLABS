import { UnifyShell } from "@/components/unify-shell/UnifyShell";
import { getOrCreateDefaultWorkspace } from "@/lib/local-founder";

export const dynamic = "force-dynamic";

/**
 * Unified app shell for `/dashboard/{connections,trends,analytics,settings}`.
 *
 * Uses the exact same `UnifyShell` as `/chat` and `/dashboard/[workspaceId]/*`,
 * passing the default workspaceId from the server so sidebar links resolve
 * immediately on first paint with zero layout jump.
 */
export default async function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let workspaceId: string | null = null;
  try {
    const { workspace } = await getOrCreateDefaultWorkspace();
    workspaceId = workspace.id;
  } catch {
    workspaceId = null;
  }

  return (
    <UnifyShell mode="workspace" workspaceId={workspaceId}>
      <div className="dash-canvas dash-stack pb-12">{children}</div>
    </UnifyShell>
  );
}
