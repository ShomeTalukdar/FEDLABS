"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AvatarComponent } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PlatformLogo } from "@/components/connections/PlatformLogo";
import { ArrowRight, Clock, Sparkle } from "@phosphor-icons/react";
import { formatRelativeTime, getStatusColor } from "@/lib/utils";
import {
  OverviewCharts,
  type TimelineDay,
  type PlatformProgressItem,
  type MemberProgressItem,
} from "./overview-charts";

interface OverviewContentProps {
  stats: {
    total: number;
    drafts: number;
    pending: number;
    approved: number;
    scheduled: number;
    published: number;
    failed: number;
    rejected?: number;
  };
  timeline: TimelineDay[];
  platformProgress: PlatformProgressItem[];
  memberProgress: MemberProgressItem[];
  recentPosts: Array<{
    id: string;
    caption: string;
    status: string;
    platforms: string;
    createdAt: string;
    creator: { id: string; name: string | null; email: string; image: string | null };
  }>;
  upcomingPosts: Array<{
    id: string;
    caption: string;
    status: string;
    platforms: string;
    scheduledAt: string | null;
    creator: { id: string; name: string | null; email: string; image: string | null };
  }>;
  connectedAccounts: Array<{
    id: string;
    platform: string;
    accountName: string;
    accountUsername: string | null;
    owner: { id: string; name: string | null; email: string; image: string | null };
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    resourceType: string;
    resourceId: string;
    createdAt: string;
    user: { id: string; name: string | null; email: string; image: string | null };
  }>;
  userRole: string;
  workspaceId: string;
}

export function OverviewContent({
  stats,
  timeline,
  platformProgress,
  memberProgress,
  recentPosts,
  upcomingPosts,
  connectedAccounts,
  recentActivity,
  workspaceId,
}: OverviewContentProps) {
  const isEmptyWorkspace = stats.total === 0;

  const stripMetrics = [
    {
      label: "Drafts",
      value: stats.drafts,
      href: `/dashboard/${workspaceId}/content?status=DRAFT`,
    },
    {
      label: "Pending review",
      value: stats.pending,
      href: `/dashboard/${workspaceId}/content?status=PENDING_APPROVAL`,
    },
    {
      label: "Scheduled",
      value: stats.scheduled,
      href: `/dashboard/${workspaceId}/calendar`,
    },
    {
      label: "Published",
      value: stats.published,
      href: `/dashboard/${workspaceId}/content?status=PUBLISHED`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Editorial Header + Connected Accounts Pill */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#f5f5f4]">
            Overview
          </h2>
          <p className="mt-1 text-sm text-[#a1a1aa]">
            Content pipeline, schedule rhythm, and workspace activity
          </p>
        </div>

        <Link
          href="/dashboard/connections"
          className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#0c0c0f]/80 px-3.5 py-1.5 text-xs text-[#a1a1aa] transition-colors duration-200 hover:border-white/[0.15] hover:text-[#f5f5f4]"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              connectedAccounts.length > 0 ? "bg-emerald-400" : "bg-white/25"
            }`}
            aria-hidden="true"
          />
          <span className="tabular-nums">
            {connectedAccounts.length} connected
          </span>
          <span className="text-white/20" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[#ffae43]">
            {connectedAccounts.length > 0 ? "Manage" : "Connect"}
            <ArrowRight size={11} weight="bold" />
          </span>
        </Link>
      </div>

      {/* Unified 4-Metric Hairline Strip */}
      <div className="grid grid-cols-2 divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0c0c0f]/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {stripMetrics.map((metric) => (
          <Link
            key={metric.label}
            href={metric.href}
            className="group flex flex-col justify-between px-5 py-4 transition-colors duration-200 hover:bg-white/[0.025] [&:nth-child(odd)]:border-r [&:nth-child(odd)]:border-white/[0.06] sm:[&:nth-child(odd)]:border-r-0"
          >
            <span className="text-xs font-medium text-[#8b8b94] transition-colors group-hover:text-[#b4b4bc]">
              {metric.label}
            </span>
            <span className="mt-2 font-display text-2xl font-semibold tabular-nums tracking-[-0.025em] text-[#f5f5f4]">
              {metric.value}
            </span>
          </Link>
        ))}
      </div>

      {isEmptyWorkspace ? (
        /* Refined Founder Launchpad Card (replaces empty 0% donut & flat bar charts) */
        <section className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0c0c0f]/85 px-6 py-9 sm:px-9 sm:py-11">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(255,98,0,0.13)_0%,rgba(148,37,9,0.04)_48%,transparent_72%)]"
          />
          <div className="relative z-10 max-w-xl">
            <h3 className="font-display text-xl font-semibold tracking-[-0.025em] text-[#f5f5f4] sm:text-2xl">
              Your workspace is ready
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#a1a1aa]">
              Draft your first campaign with Unify or connect your social
              accounts to unlock live trends and scheduling.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/chat"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#f5f5f4] px-5 text-sm font-semibold text-[#09090b] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-white active:scale-[0.98]"
              >
                <span>Start in Unify Chat</span>
                <Sparkle size={14} weight="fill" className="text-[#ff6200]" />
              </Link>
              <Link
                href="/dashboard/connections"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.03] px-5 text-sm font-medium text-[#e4e4e7] transition-colors duration-200 hover:border-white/[0.2] hover:bg-white/[0.06] hover:text-white"
              >
                <span>Connect platforms</span>
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <>
          <OverviewCharts
            workspaceId={workspaceId}
            stats={stats}
            timeline={timeline}
            platformProgress={platformProgress}
            memberProgress={memberProgress}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-white/[0.07] bg-[#0c0c0f]/80 shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base font-semibold tracking-[-0.02em] text-[#f5f5f4]">
                  Recent Posts
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#a1a1aa] hover:text-white"
                  asChild
                >
                  <Link href={`/dashboard/${workspaceId}/content`}>View all</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[340px]">
                  <div className="space-y-2.5">
                    {recentPosts.map((post) => {
                      const platforms: string[] = JSON.parse(post.platforms || "[]");
                      return (
                        <Link
                          key={post.id}
                          href={`/dashboard/${workspaceId}/content/${post.id}`}
                          className="block rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition-colors hover:border-white/[0.13] hover:bg-white/[0.04]"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="mb-1.5 flex items-center gap-2">
                                <AvatarComponent
                                  src={post.creator.image}
                                  name={post.creator.name}
                                  className="h-5 w-5"
                                />
                                <span className="truncate text-xs font-medium text-[#f5f5f4]">
                                  {post.creator.name || post.creator.email}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={getStatusColor(post.status)}
                                >
                                  {post.status.replace(/_/g, " ")}
                                </Badge>
                              </div>
                              <p className="line-clamp-2 text-sm text-[#a1a1aa]">
                                {post.caption}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {platforms.slice(0, 3).map((p: string) => (
                                  <span
                                    key={p}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-[#d4d4d8]"
                                  >
                                    <PlatformLogo platform={p} size={11} />
                                    {p}
                                  </span>
                                ))}
                                {platforms.length > 3 && (
                                  <span className="font-mono text-[11px] text-[#71717a]">
                                    +{platforms.length - 3} more
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#71717a]">
                              {formatRelativeTime(post.createdAt)}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>

            <Card className="border-white/[0.07] bg-[#0c0c0f]/80 shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base font-semibold tracking-[-0.02em] text-[#f5f5f4]">
                  Upcoming Scheduled Posts
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#a1a1aa] hover:text-white"
                  asChild
                >
                  <Link href={`/dashboard/${workspaceId}/calendar`}>
                    View calendar
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[340px]">
                  <div className="space-y-2.5">
                    {upcomingPosts.length === 0 ? (
                      <p className="py-10 text-center text-sm text-[#71717a]">
                        No upcoming posts scheduled.
                      </p>
                    ) : (
                      upcomingPosts.map((post) => {
                        const platforms: string[] = JSON.parse(post.platforms || "[]");
                        return (
                          <Link
                            key={post.id}
                            href={`/dashboard/${workspaceId}/content/${post.id}`}
                            className="block rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition-colors hover:border-white/[0.13] hover:bg-white/[0.04]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="mb-1.5 flex items-center gap-2">
                                  <AvatarComponent
                                    src={post.creator.image}
                                    name={post.creator.name}
                                    className="h-5 w-5"
                                  />
                                  <span className="truncate text-xs font-medium text-[#f5f5f4]">
                                    {post.creator.name || post.creator.email}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={getStatusColor(post.status)}
                                  >
                                    {post.status.replace(/_/g, " ")}
                                  </Badge>
                                </div>
                                <p className="line-clamp-2 text-sm text-[#a1a1aa]">
                                  {post.caption}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {platforms.slice(0, 3).map((p: string) => (
                                    <span
                                      key={p}
                                      className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-[#d4d4d8]"
                                    >
                                      <PlatformLogo platform={p} size={11} />
                                      {p}
                                    </span>
                                  ))}
                                  {post.scheduledAt && (
                                    <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-[#ffae43]">
                                      <Clock size={12} weight="fill" />
                                      {new Date(post.scheduledAt).toLocaleString()}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-white/[0.07] bg-[#0c0c0f]/80 shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base font-semibold tracking-[-0.02em] text-[#f5f5f4]">
                  Connected Accounts
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#a1a1aa] hover:text-white"
                  asChild
                >
                  <Link href="/dashboard/connections">Manage</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <div className="space-y-2.5">
                  {connectedAccounts.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#71717a]">
                      No accounts connected yet.
                    </p>
                  ) : (
                    connectedAccounts.map((account) => (
                      <div
                        key={account.id}
                        className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.07] bg-[#121216]">
                            <PlatformLogo platform={account.platform} size={18} />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#f5f5f4]">
                              {account.accountName}
                            </p>
                            {account.accountUsername && (
                              <p className="truncate font-mono text-xs text-[#8b8b94]">
                                @{account.accountUsername}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Connected
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="border-white/[0.07] bg-[#0c0c0f]/80 shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base font-semibold tracking-[-0.02em] text-[#f5f5f4]">
                  Recent Activity
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#a1a1aa] hover:text-white"
                  asChild
                >
                  <Link href={`/dashboard/${workspaceId}/activity`}>View all</Link>
                </Button>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[340px]">
                  <div className="space-y-2.5">
                    {recentActivity.length === 0 ? (
                      <p className="py-8 text-center text-sm text-[#71717a]">
                        No recent activity.
                      </p>
                    ) : (
                      recentActivity.map((activity) => (
                        <div
                          key={activity.id}
                          className="flex items-start gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                        >
                          <AvatarComponent
                            src={activity.user.image}
                            name={activity.user.name}
                            className="h-7 w-7 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-[#e4e4e7]">
                              <span className="font-medium text-[#f5f5f4]">
                                {activity.user.name || activity.user.email}
                              </span>
                              <span className="mx-1.5 text-[#71717a]">·</span>
                              <span>{activity.action}</span>
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-[#71717a]">
                              {activity.resourceType}:{" "}
                              {activity.resourceId.slice(0, 8)}...
                            </p>
                          </div>
                          <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-[#71717a]">
                            {formatRelativeTime(activity.createdAt)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
