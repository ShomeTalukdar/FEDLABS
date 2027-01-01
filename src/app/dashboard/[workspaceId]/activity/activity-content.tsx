"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CaretLeft, CaretRight, Funnel } from "@phosphor-icons/react";
import { ActivityItem } from "./ActivityItem";

interface Activity {
  id: string;
  workspaceId: string;
  userId: string;
  type: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: string | null;
  createdAt: string;
  user: { id: string; name: string | null; email: string; image: string | null };
}

interface Member {
  id: string;
  user: { id: string; name: string | null; email: string; image: string | null };
}

interface ActivityContentProps {
  activities: Activity[];
  total: number;
  page: number;
  limit: number;
  filterType: string | undefined;
  members: Member[];
  workspaceId: string;
}

const ACTIVITY_TYPES = [
  { value: "", label: "All Types" },
  { value: "MEMBER_INVITED", label: "Member Invited" },
  { value: "MEMBER_JOINED", label: "Member Joined" },
  { value: "ROLE_CHANGED", label: "Role Changed" },
  { value: "PERMISSIONS_UPDATED", label: "Permissions Updated" },
  { value: "SOCIAL_ACCOUNT_CONNECTED", label: "Account Connected" },
  { value: "SOCIAL_ACCOUNT_DISCONNECTED", label: "Account Disconnected" },
  { value: "POST_CREATED", label: "Post Created" },
  { value: "POST_EDITED", label: "Post Edited" },
  { value: "POST_APPROVED", label: "Post Approved" },
  { value: "POST_REJECTED", label: "Post Rejected" },
  { value: "POST_SCHEDULED", label: "Post Scheduled" },
  { value: "POST_PUBLISHED", label: "Post Published" },
  { value: "POST_FAILED", label: "Post Failed" },
  { value: "WORKSPACE_CREATED", label: "Workspace Created" },
  { value: "WORKSPACE_UPDATED", label: "Workspace Updated" },
];

export function ActivityContent({
  activities,
  total,
  page,
  limit,
  filterType,
  members,
  workspaceId,
}: ActivityContentProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [filterUser, setFilterUser] = useState("");
  const [filterResourceType, setFilterResourceType] = useState("");
  const [localFilterType, setLocalFilterType] = useState(filterType || "");

  const handleFilterChange = () => {
    const params = new URLSearchParams(searchParams.toString());
    if (localFilterType) params.set("type", localFilterType);
    else params.delete("type");
    params.delete("page");
    router.push(`/dashboard/${workspaceId}/activity?${params.toString()}`);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff6200]">
            Workspace audit
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#f4f4f5] mt-0.5">
            Activity Log
          </h2>
          <p className="text-sm text-[#a1a1aa]">
            Track all workspace activities and changes
          </p>
        </div>
      </div>

      <Card className="border-white/[0.08] bg-[#111113]">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={localFilterType}
              onValueChange={(v) => {
                setLocalFilterType(v as string);
                handleFilterChange();
              }}
            >
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filter by type" />
              </SelectTrigger>
              <SelectContent>
                {ACTIVITY_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterUser} onValueChange={setFilterUser}>
              <SelectTrigger className="w-[200px]">
                <SelectValue placeholder="Filter by user" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Users</SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.user.name || m.user.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterResourceType} onValueChange={setFilterResourceType}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Resource type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Resources</SelectItem>
                <SelectItem value="workspace">Workspace</SelectItem>
                <SelectItem value="member">Member</SelectItem>
                <SelectItem value="invitation">Invitation</SelectItem>
                <SelectItem value="socialAccount">Social Account</SelectItem>
                <SelectItem value="post">Post</SelectItem>
                <SelectItem value="accountPermission">Account Permission</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {activities.length === 0 ? (
        <Card className="border-white/[0.08] bg-[#111113]">
          <CardContent className="py-12 text-center">
            <Funnel size={40} weight="duotone" className="mx-auto text-[#52525b] mb-3" />
            <h3 className="font-display text-lg font-medium mb-1">No activity found</h3>
            <p className="text-sm text-[#a1a1aa]">No activities match your current filters</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3">
            {activities.map((activity) => (
              <ActivityItem key={activity.id} activity={activity} />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  router.push(
                    `/dashboard/${workspaceId}/activity?${new URLSearchParams({
                      ...Object.fromEntries(searchParams),
                      page: String(page - 1),
                    }).toString()}`
                  )
                }
                disabled={page === 1}
              >
                <CaretLeft size={14} weight="bold" className="mr-1" />
                Previous
              </Button>
              <span className="font-mono text-xs tabular-nums text-[#a1a1aa]">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  router.push(
                    `/dashboard/${workspaceId}/activity?${new URLSearchParams({
                      ...Object.fromEntries(searchParams),
                      page: String(page + 1),
                    }).toString()}`
                  )
                }
                disabled={page === totalPages}
              >
                Next
                <CaretRight size={14} weight="bold" className="ml-1" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
