"use client";

import {
  ArrowLeft,
  ArrowsClockwise,
  Bell,
  CalendarBlank,
  ChartLineUp,
  ChatCircleDots,
  Checks,
  CircleNotch,
  FileText,
  Gear,
  List,
  PlugsConnected,
  Plus,
  SidebarSimple,
  Sparkle,
  SquaresFour,
  TrendUp,
  UsersThree,
  X,
  type Icon,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { UnifyLogo } from "@/components/brand/UnifyLogo";
import { LiquidEmberBackground } from "@/components/ui/LiquidEmberBackground";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Toaster } from "@/components/ui/toaster";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const CALM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

// Module-level cache prevents sidebar link flicker across route transitions.
let cachedWorkspaceId: string | null = null;
let cachedConnectedCount: number | null = null;

interface WorkspaceNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface UnifyShellProps {
  /** Active shell mode; inferred from pathname when omitted. */
  mode?: "chat" | "workspace";
  /** Known workspace ID (server-provided on /dashboard/[workspaceId]/*). */
  workspaceId?: string | null;
  /** Concise title shown in the 56px contextual topbar. */
  title?: string;
  /** Chat-mode sidebar content (+ New chat, search, thread list). */
  chatSidebarSlot?: React.ReactNode;
  /** Optional custom controls for the right side of the 56px topbar (used by Chat mode). */
  topbarRightSlot?: React.ReactNode;
  /** Full-height flex container without outer padding (used by /chat). */
  fullBleed?: boolean;
  /** Close mobile drawer callback exposed when chat slot triggers navigation. */
  mobileDrawerOpen?: boolean;
  onMobileDrawerOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}

function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

function inferViewTitle(pathname: string, mode: "chat" | "workspace"): string {
  if (mode === "chat") return "Unify Chat";
  if (pathname === "/dashboard/connections") return "Connections";
  if (pathname === "/dashboard/trends") return "Trends";
  if (pathname === "/dashboard/analytics") return "Analytics";
  if (pathname === "/dashboard/settings") return "Settings";
  if (pathname.endsWith("/content/new")) return "New post";
  if (pathname.includes("/content/")) return "Post";
  if (pathname.endsWith("/content")) return "Content";
  if (pathname.endsWith("/calendar")) return "Calendar";
  if (pathname.endsWith("/team")) return "Team";
  if (pathname.endsWith("/activity")) return "Activity";
  if (pathname.endsWith("/settings")) return "Settings";
  return "Overview";
}

function WorkspaceNotificationsBell({
  workspaceId,
}: {
  workspaceId: string | null;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/notifications?limit=20`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not load notifications.");
      }
      const data = await res.json();
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    fetch(`/api/workspaces/${workspaceId}/notifications?limit=20`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          setUnreadCount(typeof data.unreadCount === "number" ? data.unreadCount : 0);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void fetchNotifications();
  };

  const handleMarkAsRead = async (notificationId: string) => {
    if (!workspaceId) return;
    setMarkingId(notificationId);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notifications`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: [notificationId], read: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to update notification.");
      }
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to update notification.",
        variant: "destructive",
      });
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (!workspaceId || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notifications`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to clear notifications.");
      }
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
      toast({
        title: "Notifications cleared",
        description: "All notifications have been marked as read.",
      });
    } catch (err) {
      toast({
        title: "Error",
        description:
          err instanceof Error ? err.message : "Failed to clear notifications.",
        variant: "destructive",
      });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#f5f5f4]"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
        >
          <Bell size={17} weight={unreadCount > 0 ? "fill" : "regular"} />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff6200] px-1 font-mono text-[9.5px] font-bold tabular-nums text-[#09090b]">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-80 border-white/[0.08] bg-[#0e0e11] p-0 text-[#f5f5f4] shadow-2xl sm:w-96"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold text-[#f5f5f4]">Notifications</h2>
            {unreadCount > 0 && (
              <span className="rounded-full border border-[#ff6200]/30 bg-[#ff6200]/12 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[#ffae43]">
                {unreadCount} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void handleMarkAllRead()}
                disabled={markingAll}
                className="h-7 px-2 text-xs text-[#a1a1aa] hover:text-white"
              >
                {markingAll ? (
                  <CircleNotch size={13} className="mr-1 animate-spin" />
                ) : (
                  <Checks size={13} className="mr-1" />
                )}
                Mark all read
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void fetchNotifications()}
              disabled={loading}
              className="h-7 w-7 text-[#71717a] hover:text-white"
              aria-label="Refresh notifications"
            >
              <ArrowsClockwise
                size={13}
                className={cn(loading && "animate-spin")}
              />
            </Button>
          </div>
        </div>

        <div className="max-h-80 divide-y divide-white/[0.06] overflow-y-auto">
          {loading && notifications.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-[#71717a]">
              <CircleNotch size={15} className="animate-spin" />
              Loading notifications...
            </div>
          ) : error ? (
            <div className="p-4 text-center">
              <p className="text-xs text-rose-400">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchNotifications()}
                className="mt-2 h-7 text-xs"
              >
                Try again
              </Button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#71717a]">
              You&apos;re all caught up. No notifications yet.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                className={cn(
                  "flex items-start gap-3 px-4 py-3 transition-colors",
                  item.read ? "bg-transparent" : "bg-white/[0.03]"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                    item.read ? "bg-transparent" : "bg-[#ff6200]"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p
                      className={cn(
                        "truncate text-xs font-medium",
                        item.read ? "text-[#a1a1aa]" : "text-[#f5f5f4]"
                      )}
                    >
                      {item.title}
                    </p>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#71717a]">
                      {formatNotificationTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#8b8b94]">
                    {item.message}
                  </p>
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAsRead(item.id)}
                      disabled={markingId === item.id}
                      className="mt-1.5 text-[11px] font-medium text-[#ffae43] hover:underline disabled:opacity-50"
                    >
                      {markingId === item.id ? "Marking..." : "Mark as read"}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function UnifyShell({
  mode: explicitMode,
  workspaceId: providedWorkspaceId,
  title,
  chatSidebarSlot,
  topbarRightSlot,
  fullBleed = false,
  mobileDrawerOpen: controlledMobileOpen,
  onMobileDrawerOpenChange,
  children,
}: UnifyShellProps) {
  const pathname = usePathname() || "";
  const prefersReducedMotion = useReducedMotion();

  const activeMode: "chat" | "workspace" =
    explicitMode ?? (pathname.startsWith("/chat") ? "chat" : "workspace");

  const [railOpen, setRailOpen] = useState(true);
  const [internalMobileOpen, setInternalMobileOpen] = useState(false);

  const mobileOpen = controlledMobileOpen ?? internalMobileOpen;
  const setMobileOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved =
        typeof next === "function" ? next(mobileOpen) : next;
      if (onMobileDrawerOpenChange) {
        onMobileDrawerOpenChange(resolved);
      } else {
        setInternalMobileOpen(resolved);
      }
    },
    [mobileOpen, onMobileDrawerOpenChange]
  );

  const [fetchedWorkspaceId, setFetchedWorkspaceId] = useState<string | null>(
    cachedWorkspaceId
  );
  const [connectedCount, setConnectedCount] = useState<number>(
    cachedConnectedCount ?? 0
  );

  const resolvedWorkspaceId = providedWorkspaceId ?? fetchedWorkspaceId;

  useEffect(() => {
    if (providedWorkspaceId) {
      cachedWorkspaceId = providedWorkspaceId;
    }
  }, [providedWorkspaceId]);

  // Resolve workspaceId once if not passed from a server route (e.g. /chat or /(app)/dashboard/*).
  useEffect(() => {
    if (resolvedWorkspaceId) return;
    let cancelled = false;
    fetch("/api/user/workspaces", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const firstId = data?.workspaces?.[0]?.id;
        if (!cancelled && typeof firstId === "string" && firstId.length > 0) {
          cachedWorkspaceId = firstId;
          setFetchedWorkspaceId(firstId);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [resolvedWorkspaceId]);

  // Lightweight fetch for the subtle live connected platform count in the rail footer.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/connections", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const conns = Array.isArray(data.connections) ? data.connections : [];
        const active = conns.filter(
          (c: { status?: string }) => c.status === "connected"
        ).length;
        cachedConnectedCount = active;
        setConnectedCount(active);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Close mobile drawer on Escape.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen, setMobileOpen]);

  const wsBase = resolvedWorkspaceId
    ? `/dashboard/${resolvedWorkspaceId}`
    : "/dashboard";

  const workspaceDestinations: {
    id: string;
    label: string;
    href: string;
    icon: Icon;
    match: (path: string) => boolean;
  }[] = [
    {
      id: "overview",
      label: "Overview",
      href: wsBase,
      icon: SquaresFour,
      match: (p) =>
        p === "/dashboard" ||
        (Boolean(resolvedWorkspaceId) && p === `/dashboard/${resolvedWorkspaceId}`),
    },
    {
      id: "content",
      label: "Content",
      href: resolvedWorkspaceId ? `${wsBase}/content` : "/dashboard",
      icon: FileText,
      match: (p) => p.includes("/content"),
    },
    {
      id: "calendar",
      label: "Calendar",
      href: resolvedWorkspaceId ? `${wsBase}/calendar` : "/dashboard",
      icon: CalendarBlank,
      match: (p) => p.endsWith("/calendar"),
    },
    {
      id: "trends",
      label: "Trends",
      href: "/dashboard/trends",
      icon: TrendUp,
      match: (p) => p === "/dashboard/trends" || p.startsWith("/dashboard/trends/"),
    },
    {
      id: "analytics",
      label: "Analytics",
      href: "/dashboard/analytics",
      icon: ChartLineUp,
      match: (p) =>
        p === "/dashboard/analytics" || p.startsWith("/dashboard/analytics/"),
    },
    {
      id: "team",
      label: "Team",
      href: resolvedWorkspaceId ? `${wsBase}/team` : "/dashboard",
      icon: UsersThree,
      match: (p) => p.endsWith("/team"),
    },
  ];

  const connectionsActive =
    pathname === "/dashboard/connections" ||
    pathname.startsWith("/dashboard/connections/");
  const settingsActive =
    pathname === "/dashboard/settings" || pathname.endsWith("/settings");

  const resolvedTitle = title || inferViewTitle(pathname, activeMode);
  const newPostHref = resolvedWorkspaceId
    ? `/dashboard/${resolvedWorkspaceId}/content/new`
    : "/dashboard";
  const isOnComposerPage = pathname.endsWith("/content/new");

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-[#060608] text-[#f5f5f4] font-sans">
      <Toaster />

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent 248px Obsidian Rail (desktop collapsible, mobile slide-over) */}
      <aside
        aria-label="Unify navigation"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-dvh w-[264px] shrink-0 flex-col border-r border-white/[0.06] bg-[#070709] transition-all duration-200 lg:static lg:z-auto",
          mobileOpen
            ? "visible translate-x-0 shadow-2xl shadow-black/80"
            : "invisible pointer-events-none -translate-x-full lg:visible lg:pointer-events-auto lg:translate-x-0",
          railOpen
            ? "lg:w-[248px] lg:border-r"
            : "lg:w-0 lg:overflow-hidden lg:border-r-0"
        )}
      >
        {/* 1. Rail Header (56px) */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3.5">
          <Link
            href="/chat"
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 items-center gap-2 rounded-md py-1 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200]"
          >
            <UnifyLogo size={24} showWordmark />
          </Link>

          <div className="flex shrink-0 items-center gap-1">
            <Link
              href="/"
              title="Back to FED Labs"
              aria-label="Back to FED Labs"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#71717a] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4]"
            >
              <ArrowLeft size={15} weight="regular" />
            </Link>
            <button
              type="button"
              onClick={() => setRailOpen(false)}
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-[#71717a] transition-colors hover:bg-white/[0.05] hover:text-[#f5f5f4] lg:inline-flex"
            >
              <SidebarSimple size={16} weight="regular" />
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a1a1aa] hover:bg-white/[0.05] hover:text-white lg:hidden"
            >
              <X size={16} weight="bold" />
            </button>
          </div>
        </div>

        {/* 2. Primary Mode Switcher (Chat | Workspace) */}
        <div className="shrink-0 px-2.5 pb-2 pt-3">
          <div
            role="tablist"
            aria-label="Unify mode"
            className="grid grid-cols-2 rounded-xl border border-white/[0.07] bg-white/[0.04] p-1"
          >
            <Link
              href="/chat"
              role="tab"
              aria-selected={activeMode === "chat"}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "relative flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                activeMode === "chat"
                  ? "text-[#f5f5f4]"
                  : "text-[#8b8b94] hover:text-[#d4d4d8]"
              )}
            >
              {activeMode === "chat" && (
                <motion.span
                  layoutId="unify-mode-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.24, ease: CALM_EASE }
                  }
                  className="pointer-events-none absolute inset-0 rounded-lg border border-white/[0.08] bg-[#16161a] shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                />
              )}
              <ChatCircleDots
                size={14}
                weight={activeMode === "chat" ? "fill" : "regular"}
                className={cn(
                  "relative z-10 shrink-0",
                  activeMode === "chat" ? "text-[#ff8a00]" : "text-current"
                )}
              />
              <span className="relative z-10">Chat</span>
            </Link>

            <Link
              href={wsBase}
              role="tab"
              aria-selected={activeMode === "workspace"}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "relative flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                activeMode === "workspace"
                  ? "text-[#f5f5f4]"
                  : "text-[#8b8b94] hover:text-[#d4d4d8]"
              )}
            >
              {activeMode === "workspace" && (
                <motion.span
                  layoutId="unify-mode-pill"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.24, ease: CALM_EASE }
                  }
                  className="pointer-events-none absolute inset-0 rounded-lg border border-white/[0.08] bg-[#16161a] shadow-[0_2px_10px_rgba(0,0,0,0.45)]"
                />
              )}
              <SquaresFour
                size={14}
                weight={activeMode === "workspace" ? "fill" : "regular"}
                className={cn(
                  "relative z-10 shrink-0",
                  activeMode === "workspace" ? "text-[#ff8a00]" : "text-current"
                )}
              />
              <span className="relative z-10">Workspace</span>
            </Link>
          </div>
        </div>

        {/* 3. Contextual Rail Body */}
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-2"
          data-lenis-prevent
        >
          {activeMode === "chat" ? (
            chatSidebarSlot ?? null
          ) : (
            <nav aria-label="Workspace navigation" className="space-y-0.5">
              {workspaceDestinations.map((item) => {
                const isActive = item.match(pathname);
                const ItemIcon = item.icon;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "relative flex min-h-[38px] items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors",
                      isActive
                        ? "bg-white/[0.07] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                        : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
                    )}
                  >
                    <ItemIcon
                      size={16}
                      weight={isActive ? "fill" : "regular"}
                      className={cn(
                        "shrink-0",
                        isActive ? "text-[#ff8a00]" : "text-[#71717a]"
                      )}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        {/* 4. Rail Footer (Pinned in BOTH modes — ZERO fake emails) */}
        <div className="shrink-0 space-y-0.5 border-t border-white/[0.06] px-2.5 pb-14 pt-2.5">
          <Link
            href="/dashboard/connections"
            aria-current={connectionsActive ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "relative flex min-h-[36px] items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              connectionsActive
                ? "bg-white/[0.07] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <PlugsConnected
                size={15}
                weight={connectionsActive ? "fill" : "regular"}
                className={cn(
                  "shrink-0",
                  connectionsActive ? "text-[#ff8a00]" : "text-[#71717a]"
                )}
              />
              <span className="truncate">Connections</span>
            </span>
            {connectedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {connectedCount}
              </span>
            )}
          </Link>

          <Link
            href="/dashboard/settings"
            aria-current={settingsActive ? "page" : undefined}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "relative flex min-h-[36px] items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
              settingsActive
                ? "bg-white/[0.07] text-[#f5f5f4] before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-[#ff6200]"
                : "text-[#a1a1aa] hover:bg-white/[0.04] hover:text-[#f5f5f4]"
            )}
          >
            <Gear
              size={15}
              weight={settingsActive ? "fill" : "regular"}
              className={cn(
                "shrink-0",
                settingsActive ? "text-[#ff8a00]" : "text-[#71717a]"
              )}
            />
            <span className="truncate">Settings</span>
          </Link>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[#060608]">
        {/* FED Labs atmospheric signature — ultra-subtle top-edge copper whisper */}
        <LiquidEmberBackground mode="unify-whisper" />

        {/* 5. Clean Contextual Top Bar (56px) */}
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#060608]/65 px-3 backdrop-blur-md sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile drawer button */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#f5f5f4] lg:hidden"
            >
              <List size={18} weight="bold" />
            </button>

            {/* Desktop expand rail button (only when collapsed) */}
            {!railOpen && (
              <button
                type="button"
                onClick={() => setRailOpen(true)}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#a1a1aa] transition-colors hover:bg-white/[0.06] hover:text-[#f5f5f4] lg:inline-flex"
              >
                <SidebarSimple size={17} weight="regular" />
              </button>
            )}

            <h1 className="truncate font-display text-[15px] font-semibold tracking-[-0.02em] text-[#f5f5f4]">
              {resolvedTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {topbarRightSlot ? (
              topbarRightSlot
            ) : (
              <>
                <WorkspaceNotificationsBell workspaceId={resolvedWorkspaceId} />

                <Link
                  href="/chat"
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#e4e4e7] transition-colors hover:border-white/[0.18] hover:bg-white/[0.08] hover:text-white"
                >
                  <Sparkle size={13} weight="fill" className="text-[#ff8a00]" />
                  <span className="hidden sm:inline">Ask Unify</span>
                </Link>

                {!isOnComposerPage && (
                  <Link
                    href={newPostHref}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ff6200] px-3 text-xs font-semibold text-[#09090b] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors hover:bg-[#ff781f]"
                  >
                    <Plus size={14} weight="bold" />
                    <span className="hidden sm:inline">New post</span>
                  </Link>
                )}
              </>
            )}
          </div>
        </header>

        {fullBleed ? (
          <main className="relative z-10 flex min-h-0 flex-1 flex-col">
            {children}
          </main>
        ) : (
          <main className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-6xl">{children}</div>
          </main>
        )}
      </div>
    </div>
  );
}
