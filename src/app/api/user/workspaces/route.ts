import { NextResponse } from "next/server";
import { getUserWorkspaces } from "@/lib/auth-utils";
import { getOrCreateDefaultWorkspace } from "@/lib/local-founder";

export async function GET() {
  const { user } = await getOrCreateDefaultWorkspace();
  const workspaces = await getUserWorkspaces(user.id);
  const workspaceData = workspaces.map((wm) => ({
    id: wm.workspace.id,
    name: wm.workspace.name,
    slug: wm.workspace.slug,
    role: wm.role,
    ownerId: wm.workspace.ownerId,
  }));

  return NextResponse.json({ workspaces: workspaceData });
}
