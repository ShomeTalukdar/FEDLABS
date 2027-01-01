"use client";

import type { Icon } from "@phosphor-icons/react";
import {
  Buildings,
  CalendarBlank,
  CheckCircle,
  ClipboardText,
  EnvelopeSimple,
  Key,
  LinkBreak,
  LinkSimple,
  NotePencil,
  PencilSimple,
  RocketLaunch,
  ShieldCheck,
  UserPlus,
  WarningOctagon,
  Wrench,
  XCircle,
} from "@phosphor-icons/react";
import { AvatarComponent } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatRelativeTime, getStatusColor } from "@/lib/utils";

interface Activity {
  id: string;
  type: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: string | null;
  createdAt: string;
  user: { id: string; name: string | null; email: string; image: string | null | undefined };
}

interface ActivityItemProps {
  activity: Activity;
}

const TYPE_META: Record<string, { icon: Icon; accent: string }> = {
  MEMBER_INVITED: { icon: EnvelopeSimple, accent: "text-[#338ced]" },
  MEMBER_JOINED: { icon: UserPlus, accent: "text-[#00a888]" },
  ROLE_CHANGED: { icon: ShieldCheck, accent: "text-[#ff9a52]" },
  PERMISSIONS_UPDATED: { icon: Key, accent: "text-[#ff9a52]" },
  SOCIAL_ACCOUNT_CONNECTED: { icon: LinkSimple, accent: "text-[#00a888]" },
  SOCIAL_ACCOUNT_DISCONNECTED: { icon: LinkBreak, accent: "text-amber-300" },
  POST_CREATED: { icon: NotePencil, accent: "text-[#338ced]" },
  POST_EDITED: { icon: PencilSimple, accent: "text-[#d4d4d8]" },
  POST_APPROVED: { icon: CheckCircle, accent: "text-[#00a888]" },
  POST_REJECTED: { icon: XCircle, accent: "text-rose-400" },
  POST_SCHEDULED: { icon: CalendarBlank, accent: "text-[#ff9a52]" },
  POST_PUBLISHED: { icon: RocketLaunch, accent: "text-[#00a888]" },
  POST_FAILED: { icon: WarningOctagon, accent: "text-rose-400" },
  WORKSPACE_CREATED: { icon: Buildings, accent: "text-[#ff6200]" },
  WORKSPACE_UPDATED: { icon: Wrench, accent: "text-[#a1a1aa]" },
};

export function ActivityItem({ activity }: ActivityItemProps) {
  const image = activity.user.image;
  const avatar =
    image !== null ? (
      <AvatarComponent
        src={image as string | undefined}
        name={activity.user.name}
        className="h-8 w-8"
      />
    ) : (
      <AvatarComponent name={activity.user.name} className="h-8 w-8" />
    );

  const meta = TYPE_META[activity.type] ?? {
    icon: ClipboardText,
    accent: "text-[#a1a1aa]",
  };
  const EventIcon = meta.icon;

  return (
    <Card key={activity.id} className="border-white/[0.08] bg-[#111113]">
      <CardContent className="p-4">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#17171a]">
            <EventIcon size={20} weight="duotone" className={meta.accent} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5 mb-1">
              {avatar}
              <div className="min-w-0">
                <p className="font-medium text-sm text-[#f4f4f5]">
                  {activity.user.name || activity.user.email}
                </p>
                <p className="text-sm text-[#a1a1aa]">{activity.action}</p>
              </div>
              <Badge variant="outline" className={getStatusColor(activity.type)}>
                {activity.type.replace(/_/g, " ")}
              </Badge>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs tabular-nums text-[#71717a]">
              <span>
                {activity.resourceType}: {activity.resourceId.slice(0, 8)}...
              </span>
              <span>·</span>
              <span>{formatRelativeTime(activity.createdAt)}</span>
            </div>
            {activity.metadata && (
              <details className="mt-2">
                <summary className="text-xs text-[#71717a] cursor-pointer hover:text-[#a1a1aa]">
                  View metadata
                </summary>
                <pre className="mt-1.5 font-mono text-xs text-[#a1a1aa] border border-white/[0.08] bg-[#09090b] p-2.5 rounded-lg overflow-x-auto">
                  {activity.metadata}
                </pre>
              </details>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
