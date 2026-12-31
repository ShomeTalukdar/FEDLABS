"use client";

import {
  ArrowUpRight,
  CalendarBlank,
  ChartBar,
  CheckCircle,
  Clock,
  FileText,
  Flame,
  Info,
  PlugsConnected,
  RedditLogo,
  UsersThree,
  VideoCamera,
  WarningCircle,
  YoutubeLogo,
} from "@phosphor-icons/react";
import Link from "next/link";

import type { UnifyUiCard } from "@/lib/unify/types";
import type { UnifyErrorNotice } from "./types";

function formatNumber(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toLocaleString();
}

function formatDateTime(iso: unknown): string {
  if (typeof iso !== "string" || !iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusPillClasses(status: string): string {
  const upper = status.toUpperCase();
  if (upper === "APPROVED" || upper === "PUBLISHED" || upper === "CONNECTED" || upper === "OK" || upper === "POSTED") {
    return "border-emerald-500/25 bg-emerald-500/10 text-emerald-300";
  }
  if (upper === "PENDING_APPROVAL" || upper === "SCHEDULED" || upper === "QUEUED" || upper === "DRAFT") {
    return "border-[#ff6200]/30 bg-[#ff6200]/10 text-[#ffae43]";
  }
  if (upper === "REJECTED" || upper === "FAILED" || upper === "NEEDS_REAUTH" || upper === "ERROR") {
    return "border-rose-500/25 bg-rose-500/10 text-rose-300";
  }
  return "border-white/[0.1] bg-white/[0.04] text-[#a1a1aa]";
}

function CardShell({
  icon,
  title,
  subtitle,
  actionHref,
  actionLabel,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  actionHref?: string;
  actionLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-[68ch] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0a0a0c]">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#0d0d10]/80 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-[#a1a1aa]">
            {icon}
          </span>
          <div className="min-w-0">
            <h4 className="truncate text-xs font-semibold text-[#f5f5f4]">
              {title}
            </h4>
            {subtitle && (
              <p className="truncate font-mono text-[10.5px] text-[#8b8b94]">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[10.5px] font-medium text-[#d4d4d8] transition-colors hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-white"
          >
            <span>{actionLabel}</span>
            <ArrowUpRight weight="bold" size={11} />
          </Link>
        )}
      </div>
      <div className="p-3.5">{children}</div>
    </div>
  );
}

/* 1. analytics_snapshot */
function AnalyticsSnapshotCard({ card }: { card: UnifyUiCard }) {
  const accounts = (card.data.accounts ?? []) as {
    connectionId: string;
    platform: string;
    handle: string;
    state: string;
    reason?: string | null;
    metrics: { key: string; label: string; value: number | null; kind: string }[];
  }[];

  return (
    <CardShell
      icon={<ChartBar weight="duotone" size={14} className="text-[#ffae43]" />}
      title={card.title || "Analytics Snapshot"}
      subtitle={card.subtitle}
      actionHref="/dashboard/analytics"
      actionLabel="Open Analytics"
    >
      <div className="grid gap-2.5 sm:grid-cols-2">
        {accounts.map((acc) => {
          const dotColor =
            acc.state === "ok"
              ? "bg-emerald-400"
              : acc.state === "needs_reauth" || acc.state === "error"
                ? "bg-rose-400"
                : "bg-white/30";
          return (
            <div
              key={acc.connectionId}
              className="rounded-lg border border-white/[0.07] bg-[#111114] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColor}`} />
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#f5f5f4]">
                    {acc.platform}
                  </span>
                  <span className="truncate text-[11px] text-[#8b8b94]">
                    {acc.handle}
                  </span>
                </div>
                <span
                  className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase ${statusPillClasses(acc.state)}`}
                >
                  {acc.state.replace(/_/g, " ")}
                </span>
              </div>

              {acc.metrics && acc.metrics.length > 0 ? (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {acc.metrics.slice(0, 4).map((m) => (
                    <div key={m.key}>
                      <div className="font-mono text-[10px] text-[#8b8b94]">
                        {m.label}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#f5f5f4]">
                        {formatNumber(m.value)}
                        {m.kind === "percent" && m.value !== null ? "%" : ""}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[11.5px] leading-relaxed text-[#8b8b94]">
                  {acc.reason ?? "No analytics available at this platform API tier."}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </CardShell>
  );
}

/* 2. reddit_evidence */
function RedditEvidenceCard({ card }: { card: UnifyUiCard }) {
  const topPosts = (card.data.topPosts ?? []) as {
    id: string;
    title: string;
    subreddit: string;
    permalink: string;
    score: number;
    comments: number;
    excerpt?: string;
  }[];
  const painSignals = (card.data.painSignals ?? []) as {
    label: string;
    count: number;
  }[];

  return (
    <CardShell
      icon={<RedditLogo weight="fill" size={14} className="text-[#ff6200]" />}
      title={card.title || "Reddit Evidence"}
      subtitle={card.subtitle}
      actionHref="/dashboard/trends"
      actionLabel="Open Trends"
    >
      {painSignals.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {painSignals.slice(0, 5).map((sig) => (
            <span
              key={sig.label}
              className="inline-flex items-center gap-1 rounded-md border border-[#ff6200]/25 bg-[#ff6200]/[0.08] px-2 py-0.5 font-mono text-[10.5px] text-[#ffae43]"
            >
              <Flame weight="fill" size={10} />
              <span>{sig.label}</span>
              <span className="tabular-nums text-white/60">({sig.count})</span>
            </span>
          ))}
        </div>
      )}

      {topPosts.length === 0 ? (
        <p className="text-xs text-[#8b8b94]">No matching Reddit threads found.</p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {topPosts.slice(0, 5).map((post) => (
            <li key={post.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#d4d4d8]">
                      r/{post.subreddit}
                    </span>
                    <span className="font-mono text-[10.5px] tabular-nums text-[#8b8b94]">
                      {formatNumber(post.score)} pts · {formatNumber(post.comments)} comments
                    </span>
                  </div>
                  <a
                    href={post.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#f5f5f4] transition-colors hover:text-[#ffae43]"
                  >
                    <span className="line-clamp-2">{post.title}</span>
                    <ArrowUpRight weight="bold" size={11} className="shrink-0 text-[#8b8b94]" />
                  </a>
                  {post.excerpt && (
                    <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#8b8b94]">
                      {post.excerpt}
                    </p>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

/* 3. draft_created / posts_list */
function PostsOrDraftCard({ card }: { card: UnifyUiCard }) {
  const isSingleDraft = card.type === "draft_created";
  const workspaceId = card.data.workspaceId as string | undefined;
  const items = isSingleDraft
    ? [
        {
          id: String(card.data.postId ?? "draft"),
          name: (card.data.name as string | null) ?? null,
          captionExcerpt: String(card.data.captionExcerpt ?? ""),
          platforms: (card.data.platforms as string[]) ?? [],
          status: String(card.data.status ?? "DRAFT"),
          scheduledAt: (card.data.scheduledAt as string | null) ?? null,
          href: String(card.data.href ?? "/dashboard"),
        },
      ]
    : ((card.data.posts ?? []) as {
        id: string;
        name: string | null;
        captionExcerpt: string;
        platforms: string[];
        status: string;
        scheduledAt: string | null;
        href: string;
      }[]);

  const headerHref = isSingleDraft
    ? items[0]?.href
    : workspaceId
      ? `/dashboard/${workspaceId}/content`
      : "/dashboard";

  return (
    <CardShell
      icon={<FileText weight="duotone" size={14} className="text-[#ffae43]" />}
      title={card.title || (isSingleDraft ? "Draft Created" : "Workspace Posts")}
      subtitle={card.subtitle}
      actionHref={headerHref}
      actionLabel={isSingleDraft ? "Open in Workspace" : "Open Content"}
    >
      {items.length === 0 ? (
        <p className="text-xs text-[#8b8b94]">No posts matched the current filter.</p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {items.slice(0, 6).map((post) => (
            <li key={post.id} className="py-2.5 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] ${statusPillClasses(post.status)}`}
                    >
                      {post.status.replace(/_/g, " ")}
                    </span>
                    {post.platforms.map((p) => (
                      <span
                        key={p}
                        className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#a1a1aa]"
                      >
                        {p}
                      </span>
                    ))}
                    {post.scheduledAt && (
                      <span className="font-mono text-[10px] tabular-nums text-[#8b8b94]">
                        · {formatDateTime(post.scheduledAt)}
                      </span>
                    )}
                  </div>
                  {post.name && (
                    <p className="mt-1 truncate text-xs font-semibold text-[#f5f5f4]">
                      {post.name}
                    </p>
                  )}
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#a1a1aa]">
                    {post.captionExcerpt}
                  </p>
                </div>
                <Link
                  href={post.href}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-1 font-mono text-[10px] text-[#d4d4d8] transition-colors hover:border-white/[0.18] hover:text-white"
                >
                  <span>Open</span>
                  <ArrowUpRight weight="bold" size={10} />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

/* 4. calendar_event / calendar_events */
function CalendarCard({ card }: { card: UnifyUiCard }) {
  const isSingle = card.type === "calendar_event";
  const workspaceId = card.data.workspaceId as string | undefined;
  const href = isSingle
    ? String(card.data.href ?? "/dashboard")
    : workspaceId
      ? `/dashboard/${workspaceId}/calendar`
      : "/dashboard";

  const items = isSingle
    ? [
        {
          id: String(card.data.eventId ?? "ev"),
          title: String(card.data.title ?? card.title),
          startTime: String(card.data.startTime ?? ""),
          endTime: String(card.data.endTime ?? ""),
          category: String(card.data.category ?? "MEETING"),
          meetingUrl: (card.data.meetingUrl as string | null) ?? null,
          href,
        },
      ]
    : ((card.data.items ?? []) as {
        id: string;
        title: string;
        startTime: string;
        endTime: string;
        category: string;
        meetingUrl?: string | null;
        href: string;
      }[]);

  return (
    <CardShell
      icon={<CalendarBlank weight="duotone" size={14} className="text-[#ffae43]" />}
      title={card.title || "Workspace Calendar"}
      subtitle={card.subtitle}
      actionHref={href}
      actionLabel="Open Calendar"
    >
      {items.length === 0 ? (
        <p className="text-xs text-[#8b8b94]">No upcoming events in this range.</p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {items.slice(0, 6).map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-[#a1a1aa]">
                    {item.category.replace(/_/g, " ")}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-[#8b8b94]">
                    <Clock weight="regular" size={11} />
                    {formatDateTime(item.startTime)}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs font-medium text-[#f5f5f4]">
                  {item.title}
                </p>
              </div>
              {item.meetingUrl && (
                <a
                  href={item.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 font-mono text-[10px] text-emerald-300 transition-colors hover:bg-emerald-500/20"
                >
                  <VideoCamera weight="fill" size={11} />
                  <span>Join</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

/* 5. YouTube analytics / trends */
function YoutubeCard({ card }: { card: UnifyUiCard }) {
  const isAnalytics = card.type === "youtube_analytics";
  const channel = card.data.channel as
    | { title: string; subscribers: number; views: number; videos: number }
    | undefined;
  const formats = (card.data.formats ?? []) as {
    label: string;
    count: number;
    medianViews: number;
  }[];
  const videos = ((isAnalytics ? card.data.recentVideos : card.data.topVideos) ??
    []) as {
    id: string;
    title: string;
    url: string;
    views: number;
  }[];

  return (
    <CardShell
      icon={<YoutubeLogo weight="fill" size={14} className="text-rose-400" />}
      title={card.title || "YouTube"}
      subtitle={card.subtitle}
      actionHref={isAnalytics ? "/dashboard/analytics" : "/dashboard/trends"}
      actionLabel={isAnalytics ? "Open Analytics" : "Open Trends"}
    >
      {channel && (
        <div className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-white/[0.06] bg-[#111114] p-2.5">
          <div>
            <div className="font-mono text-[10px] text-[#8b8b94]">Subscribers</div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[#f5f5f4]">
              {formatNumber(channel.subscribers)}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-[#8b8b94]">Views</div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[#f5f5f4]">
              {formatNumber(channel.views)}
            </div>
          </div>
          <div>
            <div className="font-mono text-[10px] text-[#8b8b94]">Uploads</div>
            <div className="font-mono text-sm font-semibold tabular-nums text-[#f5f5f4]">
              {formatNumber(channel.videos)}
            </div>
          </div>
        </div>
      )}

      {formats.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {formats.map((f) => (
            <span
              key={f.label}
              className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] tabular-nums text-[#d4d4d8]"
            >
              {f.label}: {f.count} · med {formatNumber(f.medianViews)} views
            </span>
          ))}
        </div>
      )}

      {videos.length > 0 && (
        <ul className="divide-y divide-white/[0.06]">
          {videos.slice(0, 4).map((v) => (
            <li
              key={v.id}
              className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
            >
              <a
                href={v.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 truncate text-xs text-[#f5f5f4] transition-colors hover:text-[#ffae43]"
              >
                {v.title}
              </a>
              <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[#8b8b94]">
                {formatNumber(v.views)} views
              </span>
            </li>
          ))}
        </ul>
      )}
    </CardShell>
  );
}

/* 6. Ecosystem status / Team / Compact fallback card */
function EcosystemCard({ card }: { card: UnifyUiCard }) {
  const growth = (card.data.growthConnections ?? []) as {
    id: string;
    platform: string;
    handle: string;
    status: string;
  }[];
  const workspace = (card.data.workspaceAccounts ?? []) as {
    id: string;
    platform: string;
    handle: string;
    status: string;
  }[];

  return (
    <CardShell
      icon={<PlugsConnected weight="duotone" size={14} className="text-[#ffae43]" />}
      title={card.title || "Connected Ecosystem"}
      subtitle={card.subtitle}
      actionHref="/dashboard/connections"
      actionLabel="Manage Connections"
    >
      <div className="flex flex-wrap gap-1.5">
        {growth.map((c) => (
          <span
            key={c.id}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10.5px] ${statusPillClasses(c.status)}`}
          >
            <span className="uppercase">{c.platform}</span>
            <span className="text-white/70">{c.handle}</span>
          </span>
        ))}
        {workspace.map((a) => (
          <span
            key={a.id}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10.5px] ${statusPillClasses(a.status)}`}
          >
            <span className="uppercase">{a.platform}</span>
            <span className="text-white/70">{a.handle}</span>
          </span>
        ))}
        {growth.length === 0 && workspace.length === 0 && (
          <p className="text-xs text-[#8b8b94]">
            No platforms connected yet. Connect accounts to unlock live research &amp; publishing.
          </p>
        )}
      </div>
    </CardShell>
  );
}

function GenericCompactCard({ card }: { card: UnifyUiCard }) {
  const href =
    typeof card.data.href === "string"
      ? card.data.href
      : card.type.startsWith("reddit")
        ? "/dashboard/trends"
        : "/dashboard";
  const icon =
    card.type === "team_members" ? (
      <UsersThree weight="duotone" size={14} className="text-[#ffae43]" />
    ) : card.type === "action_result" || card.type === "comment_added" ? (
      <CheckCircle weight="fill" size={14} className="text-emerald-400" />
    ) : (
      <Info weight="duotone" size={14} className="text-[#a1a1aa]" />
    );

  return (
    <CardShell
      icon={icon}
      title={card.title}
      subtitle={card.subtitle}
      actionHref={href}
      actionLabel="Open"
    >
      <p className="text-xs text-[#a1a1aa]">
        {card.subtitle || "Completed inside your FED Labs workspace."}
      </p>
    </CardShell>
  );
}

export function UnifyArtifactCard({ card }: { card: UnifyUiCard }) {
  switch (card.type) {
    case "analytics_snapshot":
      return <AnalyticsSnapshotCard card={card} />;
    case "reddit_evidence":
      return <RedditEvidenceCard card={card} />;
    case "draft_created":
    case "posts_list":
      return <PostsOrDraftCard card={card} />;
    case "calendar_event":
    case "calendar_events":
      return <CalendarCard card={card} />;
    case "youtube_analytics":
    case "youtube_trends":
      return <YoutubeCard card={card} />;
    case "ecosystem_status":
      return <EcosystemCard card={card} />;
    default:
      return <GenericCompactCard card={card} />;
  }
}

/* Setup / Missing Connection Card */
export function UnifySetupCard({ notice }: { notice: UnifyErrorNotice }) {
  const isOpenRouter = notice.code === "OPENROUTER_NOT_CONFIGURED";
  const isDb = notice.code === "DB_UNCONFIGURED";
  const isConnection = notice.code === "NOT_CONNECTED" || notice.code === "NEEDS_REAUTH";

  const href =
    notice.actionUrl ||
    (isConnection ? "/dashboard/connections" : "/dashboard/settings");
  const actionLabel = isConnection ? "Open Connections" : "Open Settings";
  const title = isOpenRouter
    ? "Connect OpenRouter to activate Unify"
    : isDb
      ? "PostgreSQL storage not configured"
      : isConnection
        ? "Platform connection required"
        : "Action required";

  return (
    <div
      role="alert"
      className="w-full max-w-[68ch] rounded-xl border border-[#ff6200]/30 bg-[#0d0d10] p-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <WarningCircle
            weight="fill"
            size={18}
            className="mt-0.5 shrink-0 text-[#ff8a00]"
          />
          <div className="min-w-0">
            <h4 className="text-xs font-semibold text-[#f5f5f4]">{title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-[#a1a1aa]">
              {notice.message}
            </p>
          </div>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#ff6200] px-3 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#ff781f]"
        >
          <span>{actionLabel}</span>
          <ArrowUpRight weight="bold" size={12} />
        </Link>
      </div>
    </div>
  );
}
