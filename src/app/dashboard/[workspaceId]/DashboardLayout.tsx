"use client";

import { UnifyShell } from "@/components/unify-shell/UnifyShell";

interface DashboardLayoutProps {
  children: React.ReactNode;
  workspace: {
    id: string;
    name: string;
    slug: string;
    userRole: string;
  };
  user: {
    id: string;
    name: string | null | undefined;
    email: string;
    image: string | null | undefined;
  };
}

/**
 * Thin adapter keeping every `/dashboard/[workspaceId]/*` server page wired
 * into the single persistent UnifyShell without duplicating chrome.
 */
export default function DashboardLayout({
  children,
  workspace,
}: DashboardLayoutProps) {
  return (
    <UnifyShell mode="workspace" workspaceId={workspace.id}>
      {children}
    </UnifyShell>
  );
}
