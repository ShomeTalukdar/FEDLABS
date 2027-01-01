"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarBlank,
  ChartLineUp,
  ChatCircleDots,
  FileText,
  Gear,
  Key,
  PlugsConnected,
  SquaresFour,
  TrendUp,
  UsersThree,
  type Icon,
} from "@phosphor-icons/react";

type NavItem = {
  label: string;
  href: string;
  icon: Icon;
};

const GROWTH_NAV: NavItem[] = [
  { label: "Connections & Reddit", href: "/dashboard/connections", icon: PlugsConnected },
  { label: "Trends", href: "/dashboard/trends", icon: TrendUp },
  { label: "Analytics", href: "/dashboard/analytics", icon: ChartLineUp },
  { label: "Agent Chat", href: "/chat", icon: ChatCircleDots },
  { label: "App Credentials", href: "/dashboard/settings", icon: Key },
];

export function AppSidebar() {
  const pathname = usePathname();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/user/workspaces", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.workspaces?.length > 0) {
          setWorkspaceId(data.workspaces[0].id);
          setWorkspaceName(data.workspaces[0].name);
        }
      })
      .catch(() => {
        // Fallback links still route cleanly to /dashboard
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const workspaceBase = workspaceId ? `/dashboard/${workspaceId}` : "/dashboard";
  const workspaceNav: NavItem[] = [
    { label: "Overview", href: workspaceBase, icon: SquaresFour },
    {
      label: "Content",
      href: workspaceId ? `${workspaceBase}/content` : "/dashboard",
      icon: FileText,
    },
    {
      label: "Calendar",
      href: workspaceId ? `${workspaceBase}/calendar` : "/dashboard",
      icon: CalendarBlank,
    },
    {
      label: "Team",
      href: workspaceId ? `${workspaceBase}/team` : "/dashboard",
      icon: UsersThree,
    },
    {
      label: "Workspace Settings",
      href: workspaceId ? `${workspaceBase}/settings` : "/dashboard",
      icon: Gear,
    },
  ];

  return (
    <nav aria-label="Dashboard" className="dash-card dash-card--flush flex flex-col gap-3 p-2">
      <div>
        <p className="dash-label px-3 pb-1.5 pt-1">Growth Engine</p>
        <ul className="flex flex-col gap-1">
          {GROWTH_NAV.map((item) => {
            const active = pathname === item.href;
            const ItemIcon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`dash-nav-item ${active ? "dash-nav-item--active" : ""}`}
                >
                  <ItemIcon
                    weight="fill"
                    size={18}
                    className="dash-nav-icon shrink-0"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t border-[var(--dash-border)] pt-2.5">
        <p className="dash-label truncate px-3 pb-1.5" title={workspaceName ?? "Workspace"}>
          {workspaceName ? `Workspace · ${workspaceName}` : "Workspace"}
        </p>
        <ul className="flex flex-col gap-1">
          {workspaceNav.map((item) => {
            const ItemIcon = item.icon;
            return (
              <li key={item.label}>
                <Link href={item.href} className="dash-nav-item">
                  <ItemIcon
                    weight="fill"
                    size={18}
                    className="dash-nav-icon shrink-0"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
