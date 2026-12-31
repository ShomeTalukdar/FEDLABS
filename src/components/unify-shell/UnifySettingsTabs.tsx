"use client";

import { Gear, Key, PlugsConnected } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

type SettingsTabId = "credentials" | "connections" | "workspace";

interface UnifySettingsTabsProps {
  active: SettingsTabId;
  workspaceId?: string | null;
}

export function UnifySettingsTabs({
  active,
  workspaceId: providedWorkspaceId,
}: UnifySettingsTabsProps) {
  const [fetchedWorkspaceId, setFetchedWorkspaceId] = useState<string | null>(
    null
  );

  useEffect(() => {
    if (providedWorkspaceId) return;
    let cancelled = false;
    fetch("/api/user/workspaces", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const firstId = data?.workspaces?.[0]?.id;
        if (!cancelled && typeof firstId === "string" && firstId.length > 0) {
          setFetchedWorkspaceId(firstId);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [providedWorkspaceId]);

  const workspaceId = providedWorkspaceId ?? fetchedWorkspaceId;

  const workspaceSettingsHref = workspaceId
    ? `/dashboard/${workspaceId}/settings`
    : "/dashboard";

  const tabs = [
    {
      id: "credentials" as const,
      label: "AI & Credentials",
      href: "/dashboard/settings",
      icon: Key,
    },
    {
      id: "connections" as const,
      label: "Connected Accounts",
      href: "/dashboard/connections",
      icon: PlugsConnected,
    },
    {
      id: "workspace" as const,
      label: "Workspace Settings",
      href: workspaceSettingsHref,
      icon: Gear,
    },
  ];

  return (
    <nav
      aria-label="Settings sections"
      className="mb-6 flex flex-wrap items-center gap-1.5 border-b border-white/[0.08] pb-3"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        const Icon = tab.icon;
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[34px] items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
              isActive
                ? "border-white/[0.12] bg-white/[0.08] text-[#f5f5f4]"
                : "border-transparent text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
            )}
          >
            <Icon
              size={14}
              weight={isActive ? "fill" : "regular"}
              className={isActive ? "text-[#ff8a00]" : "text-[#71717a]"}
            />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
