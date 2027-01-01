"use client";

import {
  ArrowCounterClockwise,
  CalendarBlank,
  Check,
  CheckCircle,
  Clock,
  ClockCounterClockwise,
  Lock,
  NotePencil,
  PencilSimple,
  Robot,
  ShieldCheck,
  SlidersHorizontal,
  Sparkle,
  UserCheck,
  UsersThree,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useRef, useState } from "react";
import { PlatformLogo } from "@/components/connections/PlatformLogo";
import { IconBadge } from "@/components/ui/IconBadge";
import { TechCard, TechChip } from "@/components/ui/TechCard";
import {
  approvalAuditSeed,
  approvalDrafts,
  approvalSampleDrafts,
  approvalTeamMembers,
} from "@/lib/content";
import type {
  ApprovalAuditEntry,
  ApprovalDraftItem,
  ApprovalPlatform,
  ApprovalStatus,
  ApprovalTeamMember,
  BrandCheckpointKey,
  WorkflowMode,
} from "@/types";
import {
  approvalRoleMeta,
  approvalStatusMeta,
  brandCheckpointList,
  formatCurrentTime,
  platformMeta,
  scheduleOptions,
} from "./approval/approvalHelpers";
import { AuditLogPanel } from "./approval/AuditLogPanel";
import { PermissionsPanel } from "./approval/PermissionsPanel";

type QueueFilter = "all" | ApprovalStatus;
type StudioTab = "review" | "permissions" | "audit";

const STUDIO_EASE = [0.22, 1, 0.36, 1] as const;

const filterTabs: { id: QueueFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "changes_requested", label: "Revisions" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
];

type ApprovalWorkflowStudioProps = {
  highlighted?: boolean;
  className?: string;
};

export function ApprovalWorkflowStudio({
  highlighted = false,
  className = "mt-10",
}: ApprovalWorkflowStudioProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<WorkflowMode>("team");
  const [activeTab, setActiveTab] = useState<StudioTab>("review");
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [drafts, setDrafts] = useState<ApprovalDraftItem[]>(approvalDrafts);
  const [members, setMembers] =
    useState<ApprovalTeamMember[]>(approvalTeamMembers);
  const [activeActorId, setActiveActorId] = useState<string>("alex");
  const [selectedId, setSelectedId] = useState<string>(approvalDrafts[0].id);
  const [auditEntries, setAuditEntries] =
    useState<ApprovalAuditEntry[]>(approvalAuditSeed);
  const [platformGuardrails, setPlatformGuardrails] = useState<
    Record<ApprovalPlatform, boolean>
  >({
    reddit: true,
    x: true,
    linkedin: true,
  });

  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const sampleIndexRef = useRef(0);

  const currentActor = useMemo(
    () => members.find((m) => m.id === activeActorId) ?? members[0],
    [activeActorId, members]
  );

  const canApproveCurrent = mode === "solo" || currentActor.canApprove;
  const canPublishCurrent = mode === "solo" || currentActor.canPublish;
  const isAdminCurrent = mode === "solo" || currentActor.role === "admin";

  const counts = useMemo(() => {
    return drafts.reduce(
      (acc, item) => {
        acc[item.status] += 1;
        return acc;
      },
      {
        pending: 0,
        changes_requested: 0,
        approved: 0,
        rejected: 0,
      } satisfies Record<ApprovalStatus, number>
    );
  }, [drafts]);

  const filteredDrafts = useMemo(() => {
    if (filter === "all") return drafts;
    return drafts.filter((d) => d.status === filter);
  }, [drafts, filter]);

  const selectedDraft = useMemo(
    () =>
      drafts.find((d) => d.id === selectedId) ??
      filteredDrafts[0] ??
      drafts[0],
    [drafts, filteredDrafts, selectedId]
  );

  const appendAudit = (
    entry: Omit<ApprovalAuditEntry, "id" | "timestamp">
  ) => {
    setAuditEntries((prev) => [
      {
        ...entry,
        id: `audit-${crypto.randomUUID()}`,
        timestamp: formatCurrentTime(),
      },
      ...prev,
    ]);
  };

  const actorLabel = mode === "solo" ? "Solo Founder" : currentActor.name;
  const actorRoleLabel =
    mode === "solo" ? "Owner" : approvalRoleMeta[currentActor.role].label;

  const selectDraft = (draft: ApprovalDraftItem) => {
    setSelectedId(draft.id);
    setIsEditing(false);
    setEditValue(draft.content);
    setReviewNote(draft.reviewerNote ?? "");
    setActiveTab("review");
  };

  const handleModeChange = (nextMode: WorkflowMode) => {
    setMode(nextMode);
    if (nextMode === "solo" && activeTab === "permissions") {
      setActiveTab("review");
    }
  };

  const handleStartEdit = () => {
    if (!selectedDraft) return;
    setEditValue(selectedDraft.content);
    setIsEditing(true);
  };

  const handleSaveEdit = () => {
    if (!selectedDraft) return;
    const trimmed = editValue.trim();
    if (!trimmed) return;

    setDrafts((prev) =>
      prev.map((d) =>
        d.id === selectedDraft.id
          ? { ...d, content: trimmed, updatedAt: "Just now" }
          : d
      )
    );
    setIsEditing(false);
    appendAudit({
      draftId: selectedDraft.id,
      draftTitle: selectedDraft.title,
      actor: actorLabel,
      actorRole: actorRoleLabel,
      action: "edited",
      detail: "Updated AI-generated post copy during pre-publish review.",
    });
  };

  const handleToggleCheckpoint = (key: BrandCheckpointKey) => {
    if (!selectedDraft) return;
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === selectedDraft.id
          ? {
              ...d,
              checkpoints: {
                ...d.checkpoints,
                [key]: !d.checkpoints[key],
              },
              updatedAt: "Just now",
            }
          : d
      )
    );
  };

  const handleScheduleChange = (scheduledFor: string) => {
    if (!selectedDraft) return;
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === selectedDraft.id
          ? { ...d, scheduledFor, updatedAt: "Just now" }
          : d
      )
    );
  };

  const handleAssignReviewer = (reviewerId: string) => {
    if (!selectedDraft || !isAdminCurrent) return;
    const assignee = members.find((m) => m.id === reviewerId);
    if (!assignee) return;

    setDrafts((prev) =>
      prev.map((d) =>
        d.id === selectedDraft.id
          ? { ...d, assignedReviewerId: reviewerId, updatedAt: "Just now" }
          : d
      )
    );
    appendAudit({
      draftId: selectedDraft.id,
      draftTitle: selectedDraft.title,
      actor: actorLabel,
      actorRole: actorRoleLabel,
      action: "reassigned",
      detail: `Assigned approval responsibility to ${assignee.name} (${approvalRoleMeta[assignee.role].label}).`,
    });
  };

  const handleDecision = (nextStatus: ApprovalStatus) => {
    if (!selectedDraft) return;
    if (nextStatus !== "pending" && !canApproveCurrent) return;

    const noteText = reviewNote.trim();
    const resolvedNote =
      nextStatus === "changes_requested"
        ? noteText || "Please refine tone and alignment before publishing."
        : nextStatus === "rejected"
          ? noteText || "Blocked from publishing — does not meet brand guidelines."
          : noteText || undefined;

    const nextSchedule =
      nextStatus === "rejected"
        ? "Blocked"
        : selectedDraft.scheduledFor === "Blocked"
          ? "Tomorrow · 9:00 AM"
          : selectedDraft.scheduledFor;

    setDrafts((prev) =>
      prev.map((d) =>
        d.id === selectedDraft.id
          ? {
              ...d,
              status: nextStatus,
              scheduledFor: nextSchedule,
              reviewerNote: resolvedNote,
              updatedAt: "Just now",
            }
          : d
      )
    );
    setReviewNote(resolvedNote ?? "");

    const actionMap: Record<ApprovalStatus, ApprovalAuditEntry["action"]> = {
      approved: "approved",
      changes_requested: "changes_requested",
      rejected: "rejected",
      pending: "reopened",
    };

    const detailMap: Record<ApprovalStatus, string> = {
      approved: canPublishCurrent
        ? `Approved and scheduled for ${nextSchedule}.`
        : "Content approved at checkpoint (awaiting Admin publish sign-off).",
      changes_requested: `Requested revisions: "${resolvedNote}"`,
      rejected: `Rejected and blocked from publishing: "${resolvedNote}"`,
      pending: "Re-opened draft for another review pass.",
    };

    appendAudit({
      draftId: selectedDraft.id,
      draftTitle: selectedDraft.title,
      actor: actorLabel,
      actorRole: actorRoleLabel,
      action: actionMap[nextStatus],
      detail: detailMap[nextStatus],
    });
  };

  const handleToggleMemberPermission = (
    memberId: string,
    field: "canApprove" | "canPublish"
  ) => {
    if (!isAdminCurrent) return;
    const target = members.find((m) => m.id === memberId);
    if (!target || target.role === "admin") return;

    const nextValue = !target[field];
    setMembers((prev) =>
      prev.map((m) => (m.id === memberId ? { ...m, [field]: nextValue } : m))
    );

    appendAudit({
      draftId: "permissions",
      draftTitle: `${target.name} · Permissions`,
      actor: actorLabel,
      actorRole: actorRoleLabel,
      action: "permission_updated",
      detail: `${nextValue ? "Granted" : "Revoked"} ${
        field === "canApprove" ? "approval authority" : "publishing permission"
      } for ${target.name}.`,
    });
  };

  const handleTogglePlatformGuardrail = (platform: ApprovalPlatform) => {
    if (!isAdminCurrent) return;
    const nextValue = !platformGuardrails[platform];
    setPlatformGuardrails((prev) => ({
      ...prev,
      [platform]: nextValue,
    }));
    appendAudit({
      draftId: "guardrails",
      draftTitle: `${platformMeta[platform].label} channel guardrail`,
      actor: actorLabel,
      actorRole: actorRoleLabel,
      action: "permission_updated",
      detail: `${
        nextValue ? "Enabled" : "Disabled"
      } mandatory pre-publish approval checkpoint for ${platformMeta[platform].label}.`,
    });
  };

  const handleSimulateDraft = () => {
    const template =
      approvalSampleDrafts[
        sampleIndexRef.current % approvalSampleDrafts.length
      ];
    sampleIndexRef.current += 1;

    const newDraft: ApprovalDraftItem = {
      ...template,
      id: `draft-sim-${crypto.randomUUID()}`,
      status: "pending",
      updatedAt: "Just now",
    };

    setDrafts((prev) => [newDraft, ...prev]);
    setFilter("all");
    setSelectedId(newDraft.id);
    setIsEditing(false);
    setEditValue(newDraft.content);
    setReviewNote("");
    setActiveTab("review");

    appendAudit({
      draftId: newDraft.id,
      draftTitle: newDraft.title,
      actor: newDraft.agentName,
      actorRole: "AI Agent",
      action: "generated",
      detail: `Generated new ${platformMeta[newDraft.platform].label} draft and held at pre-publish checkpoint.`,
    });
  };

  const handleResetDemo = () => {
    setDrafts(approvalDrafts);
    setMembers(approvalTeamMembers);
    setAuditEntries(approvalAuditSeed);
    setPlatformGuardrails({ reddit: true, x: true, linkedin: true });
    setActiveActorId("alex");
    setFilter("all");
    setSelectedId(approvalDrafts[0].id);
    setIsEditing(false);
    setEditValue(approvalDrafts[0].content);
    setReviewNote("");
    setActiveTab("review");
  };

  const verifiedCount = selectedDraft
    ? brandCheckpointList.filter((c) => selectedDraft.checkpoints[c.key]).length
    : 0;
  const selectedStatus = selectedDraft
    ? approvalStatusMeta[selectedDraft.status]
    : approvalStatusMeta.pending;
  const assignedMember = selectedDraft
    ? members.find((m) => m.id === selectedDraft.assignedReviewerId)
    : undefined;
  const approvers = members.filter((m) => m.canApprove);

  const panelMotionProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 6 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -4 },
        transition: { duration: 0.2, ease: STUDIO_EASE },
      };

  return (
    <div id="approval-workflow-studio" className={`scroll-mt-24 ${className}`}>
      <TechCard
        size="lg"
        variant="featured"
        className={`transition-all duration-300 ${
          highlighted ? "ring-1 ring-[#ff6200]/60" : ""
        }`}
        innerClassName="p-5 sm:p-7"
      >
        {/* Studio Header */}
        <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <IconBadge icon={ShieldCheck} size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="eyebrow font-mono text-[#ff6200]">
                  Interactive feature · Approval workflows
                </p>
                <TechChip accent>Pre-publish guardrails</TechChip>
              </div>
              <h3 className="font-display mt-1.5 text-xl font-semibold tracking-[-0.03em] text-[#f4f4f5] sm:text-2xl">
                Review, edit, and govern AI content before it goes live
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-[#a1a1aa]">
                Inspect AI-generated drafts and scheduled posts against your
                brand identity, enforce role-based publishing permissions for
                teams, or run personal checkpoints as a solo founder.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Solo vs Team Mode Switcher */}
            <div
              className="inline-flex rounded-xl border border-white/[0.08] bg-[#09090b] p-1"
              role="group"
              aria-label="Workflow mode"
            >
              <button
                type="button"
                onClick={() => handleModeChange("solo")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === "solo"
                    ? "bg-white text-[#09090b]"
                    : "text-[#a1a1aa] hover:text-white"
                }`}
              >
                <UserCheck weight="fill" size={14} />
                Solo founder
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("team")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === "team"
                    ? "bg-white text-[#09090b]"
                    : "text-[#a1a1aa] hover:text-white"
                }`}
              >
                <UsersThree weight="fill" size={14} />
                Team workflow
              </button>
            </div>

            <button
              type="button"
              onClick={handleSimulateDraft}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff6200]/35 bg-[#ff6200]/10 px-3.5 py-2 text-xs font-semibold text-[#ff9a52] transition-colors hover:border-[#ff6200]/55 hover:bg-[#ff6200]/18"
            >
              <Sparkle weight="fill" size={14} />
              Simulate AI draft
            </button>

            <button
              type="button"
              onClick={handleResetDemo}
              title="Reset workflow demo"
              aria-label="Reset workflow demo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#17171a] text-[#a1a1aa] transition-colors hover:border-white/[0.16] hover:text-white"
            >
              <ArrowCounterClockwise weight="bold" size={15} />
            </button>
          </div>
        </div>

        {/* Summary KPI + Role Switcher Bar */}
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#09090b] p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ff6200]/30 bg-[#ff6200]/10 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-[#ff9a52]">
              <Clock weight="fill" size={13} />
              {counts.pending} pending
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-amber-300">
              <NotePencil weight="fill" size={13} />
              {counts.changes_requested} revisions
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00a888]/30 bg-[#00a888]/10 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-[#2dd4b6]">
              <CheckCircle weight="fill" size={13} />
              {counts.approved} approved
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-rose-300">
              <XCircle weight="fill" size={13} />
              {counts.rejected} rejected
            </span>
          </div>

          {mode === "team" ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#71717a]">
                Acting as:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {members.map((member) => {
                  const selected = member.id === currentActor.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => setActiveActorId(member.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        selected
                          ? "border-[#ff6200]/55 bg-[#ff6200]/12 text-white"
                          : "border-white/[0.08] bg-[#111113] text-[#a1a1aa] hover:border-white/[0.16] hover:text-white"
                      }`}
                    >
                      {member.name.split(" ")[0]} ·{" "}
                      <span className="text-[#a1a1aa]">
                        {approvalRoleMeta[member.role].label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#a1a1aa]">
              Personal checkpoint active ·{" "}
              <span className="text-white">
                Only you can approve &amp; publish AI drafts
              </span>
            </p>
          )}
        </div>

        {/* Main Workspace Grid */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[340px_1fr]">
          {/* Left Column: Approval Queue */}
          <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#09090b] p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#8b8b94]">
                Content review queue
              </p>
              <span className="font-mono text-xs tabular-nums text-[#71717a]">
                {filteredDrafts.length} items
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    filter === tab.id
                      ? "bg-white text-[#09090b]"
                      : "bg-[#17171a] text-[#a1a1aa] hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.ul
                key={filter}
                {...panelMotionProps}
                className="mt-3 max-h-[440px] space-y-2 overflow-y-auto pr-1"
                data-lenis-prevent
              >
                {filteredDrafts.length > 0 ? (
                  filteredDrafts.map((item) => {
                    const status = approvalStatusMeta[item.status];
                    const isSelected = selectedDraft?.id === item.id;
                    const assignee = members.find(
                      (m) => m.id === item.assignedReviewerId
                    );

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => selectDraft(item)}
                          className={`w-full rounded-xl border p-3 text-left transition-colors ${
                            isSelected
                              ? "border-[#ff6200]/50 bg-[#ff6200]/[0.08]"
                              : "border-white/[0.08] bg-[#111113] hover:border-white/[0.16] hover:bg-[#17171a]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#d4d4d8]">
                              <PlatformLogo platform={item.platform} size={14} />
                              {item.channelLabel}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${status.badgeClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`}
                              />
                              {status.label}
                            </span>
                          </div>

                          <p className="mt-2 truncate text-sm font-semibold text-[#f4f4f5]">
                            {item.title}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#a1a1aa]">
                            {item.content}
                          </p>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#71717a]">
                            <span>
                              {item.agentName} · {item.scheduledFor}
                            </span>
                            {mode === "team" && assignee && (
                              <span className="text-[#a1a1aa]">
                                Reviewer: {assignee.name.split(" ")[0]}
                              </span>
                            )}
                          </div>
                        </button>
                      </li>
                    );
                  })
                ) : (
                  <li className="rounded-xl border border-dashed border-white/[0.1] px-4 py-8 text-center text-xs text-[#a1a1aa]">
                    No drafts in this status filter.
                  </li>
                )}
              </motion.ul>
            </AnimatePresence>
          </div>

          {/* Right Column: Review Inspector / Permissions / Audit */}
          <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#09090b] p-4 sm:p-5">
            {/* Workspace Sub-tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("review")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === "review"
                      ? "bg-white text-[#09090b]"
                      : "text-[#a1a1aa] hover:bg-[#17171a] hover:text-white"
                  }`}
                >
                  <ShieldCheck weight="fill" size={14} />
                  Review &amp; publish
                </button>

                {mode === "team" && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("permissions")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeTab === "permissions"
                        ? "bg-white text-[#09090b]"
                        : "text-[#a1a1aa] hover:bg-[#17171a] hover:text-white"
                    }`}
                  >
                    <SlidersHorizontal weight="fill" size={14} />
                    Roles &amp; permissions
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab("audit")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === "audit"
                      ? "bg-white text-[#09090b]"
                      : "text-[#a1a1aa] hover:bg-[#17171a] hover:text-white"
                  }`}
                >
                  <ClockCounterClockwise weight="fill" size={14} />
                  Audit log
                  <span className="font-mono tabular-nums opacity-75">
                    ({auditEntries.length})
                  </span>
                </button>
              </div>

              {selectedDraft && activeTab === "review" && (
                <span className="font-mono text-[11px] tabular-nums text-[#71717a]">
                  Updated {selectedDraft.updatedAt}
                </span>
              )}
            </div>

            <AnimatePresence mode="wait">
              {activeTab === "permissions" && mode === "team" && (
                <motion.div
                  key="permissions"
                  {...panelMotionProps}
                  className="mt-5"
                >
                  <PermissionsPanel
                    members={members}
                    currentActor={currentActor}
                    platformGuardrails={platformGuardrails}
                    onToggleMemberPermission={handleToggleMemberPermission}
                    onTogglePlatformGuardrail={handleTogglePlatformGuardrail}
                  />
                </motion.div>
              )}

              {activeTab === "audit" && (
                <motion.div key="audit" {...panelMotionProps} className="mt-5">
                  <AuditLogPanel entries={auditEntries} />
                </motion.div>
              )}

              {activeTab === "review" && selectedDraft && (
                <motion.div
                  key={`review-${selectedDraft.id}`}
                  {...panelMotionProps}
                  className="mt-5 space-y-5"
                >
                  {/* Draft Metadata Header */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#17171a] px-2 py-0.5 text-xs font-medium text-[#f4f4f5]">
                          <PlatformLogo
                            platform={selectedDraft.platform}
                            size={14}
                          />
                          {platformMeta[selectedDraft.platform].label} ·{" "}
                          {selectedDraft.targetHandle}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#111113] px-2 py-0.5 text-[11px] text-[#a1a1aa]">
                          <Robot
                            weight="fill"
                            size={13}
                            className="text-[#ff6200]"
                          />
                          {selectedDraft.agentName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${selectedStatus.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${selectedStatus.dotClass}`}
                          />
                          {selectedStatus.label}
                        </span>
                        <span className="font-mono text-[11px] text-[#71717a]">
                          {platformGuardrails[selectedDraft.platform]
                            ? "Checkpoint enforced"
                            : "Auto-publish channel"}
                        </span>
                      </div>
                      <h4 className="font-display mt-2.5 text-lg font-semibold tracking-[-0.02em] text-[#f4f4f5]">
                        {selectedDraft.title}
                      </h4>
                      <p className="mt-0.5 text-xs text-[#a1a1aa]">
                        Objective:{" "}
                        <span className="text-[#e4e4e7]">
                          {selectedDraft.objective}
                        </span>{" "}
                        · Destination:{" "}
                        <span className="text-[#e4e4e7]">
                          {selectedDraft.channelLabel}
                        </span>
                      </p>
                    </div>

                    {/* Schedule & Reviewer Controls */}
                    <div className="flex flex-wrap gap-2">
                      <label className="flex flex-col gap-1 font-mono text-[10px] font-medium uppercase tracking-wider text-[#71717a]">
                        Schedule slot
                        <span className="relative flex items-center">
                          <CalendarBlank
                            weight="fill"
                            size={13}
                            className="pointer-events-none absolute left-2.5 text-[#ff6200]"
                          />
                          <select
                            value={
                              scheduleOptions.includes(
                                selectedDraft.scheduledFor
                              )
                                ? selectedDraft.scheduledFor
                                : scheduleOptions[0]
                            }
                            disabled={selectedDraft.status === "rejected"}
                            onChange={(e) =>
                              handleScheduleChange(e.target.value)
                            }
                            className="rounded-lg border border-white/[0.1] bg-[#17171a] py-1.5 pl-7 pr-3 font-sans text-xs font-medium text-white focus:border-[#ff6200]/60 focus:outline-none disabled:opacity-50"
                          >
                            {scheduleOptions.map((slot) => (
                              <option
                                key={slot}
                                value={slot}
                                className="bg-[#111113]"
                              >
                                {slot}
                              </option>
                            ))}
                          </select>
                        </span>
                      </label>

                      {mode === "team" && (
                        <label className="flex flex-col gap-1 font-mono text-[10px] font-medium uppercase tracking-wider text-[#71717a]">
                          Assigned reviewer
                          <select
                            value={selectedDraft.assignedReviewerId}
                            disabled={!isAdminCurrent}
                            onChange={(e) =>
                              handleAssignReviewer(e.target.value)
                            }
                            className="rounded-lg border border-white/[0.1] bg-[#17171a] px-2.5 py-1.5 font-sans text-xs font-medium text-white focus:border-[#ff6200]/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
                          >
                            {approvers.map((member) => (
                              <option
                                key={member.id}
                                value={member.id}
                                className="bg-[#111113]"
                              >
                                {member.name} (
                                {approvalRoleMeta[member.role].label})
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  </div>

                  {/* Editable AI Content Box */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#111113] p-4">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#8b8b94]">
                        AI-generated content preview
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11px] tabular-nums text-[#71717a]">
                          {(isEditing ? editValue : selectedDraft.content).length}{" "}
                          / {platformMeta[selectedDraft.platform].maxChars} chars
                        </span>
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={handleStartEdit}
                            className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-[#17171a] px-2.5 py-1 text-[11px] font-medium text-[#d4d4d8] transition-colors hover:border-[#ff6200]/45 hover:text-white"
                          >
                            <PencilSimple weight="fill" size={12} />
                            Edit draft
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2.5">
                        <textarea
                          rows={5}
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          aria-label="Edit AI-generated draft content"
                          className="w-full rounded-xl border border-[#ff6200]/45 bg-[#09090b] p-3 text-sm leading-relaxed text-white focus:border-[#ff6200] focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditing(false)}
                            className="rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-[#a1a1aa] hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEdit}
                            className="rounded-lg bg-[#ff6200] px-3.5 py-1.5 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#ff7a26]"
                          >
                            Save changes
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[#e4e4e7]">
                        {selectedDraft.content}
                      </p>
                    )}
                  </div>

                  {/* Brand Identity & Objectives Checkpoints */}
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#8b8b94]">
                        Brand alignment checkpoints
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          verifiedCount === brandCheckpointList.length
                            ? "text-[#2dd4b6]"
                            : "text-[#ff9a52]"
                        }`}
                      >
                        {verifiedCount}/{brandCheckpointList.length} verified
                      </span>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-3">
                      {brandCheckpointList.map((checkpoint) => {
                        const checked = selectedDraft.checkpoints[checkpoint.key];
                        return (
                          <button
                            key={checkpoint.key}
                            type="button"
                            onClick={() =>
                              handleToggleCheckpoint(checkpoint.key)
                            }
                            className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                              checked
                                ? "border-[#00a888]/35 bg-[#00a888]/[0.08]"
                                : "border-white/[0.08] bg-[#111113] hover:border-white/[0.16]"
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                checked
                                  ? "border-[#00a888] bg-[#00a888] text-[#09090b]"
                                  : "border-white/25 bg-transparent text-transparent"
                              }`}
                            >
                              <Check weight="bold" size={11} />
                            </span>
                            <div>
                              <p className="text-xs font-semibold text-[#f4f4f5]">
                                {checkpoint.label}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-[#a1a1aa]">
                                {checkpoint.hint}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Review Feedback Note */}
                  <div>
                    <label
                      htmlFor="approval-review-note"
                      className="mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-wider text-[#8b8b94]"
                    >
                      Reviewer note / feedback (logged for accountability)
                    </label>
                    <input
                      id="approval-review-note"
                      type="text"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add brand tone notes, edit requests, or rejection reason..."
                      className="w-full rounded-xl border border-white/[0.08] bg-[#111113] px-3.5 py-2.5 text-xs text-white placeholder:text-[#71717a] focus:border-[#ff6200]/60 focus:outline-none"
                    />
                  </div>

                  {/* Role-Based Publishing Controls */}
                  {!canApproveCurrent ? (
                    <div className="flex flex-col gap-3 rounded-xl border border-[#ff6200]/30 bg-[#ff6200]/[0.07] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-2.5">
                        <Lock
                          weight="fill"
                          size={17}
                          className="mt-0.5 shrink-0 text-[#ff6200]"
                        />
                        <div>
                          <p className="text-xs font-semibold text-[#f4f4f5]">
                            Publishing restricted by role permissions
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#a1a1aa]">
                            {currentActor.name} (
                            {approvalRoleMeta[currentActor.role].label}) can edit
                            drafts and leave feedback, but only{" "}
                            {assignedMember
                              ? assignedMember.name
                              : "an authorised Reviewer"}{" "}
                            or an Admin can approve &amp; publish.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveActorId("alex")}
                        className="shrink-0 rounded-lg border border-[#ff6200]/40 bg-[#ff6200]/15 px-3 py-1.5 text-xs font-semibold text-[#ff9a52] transition-colors hover:bg-[#ff6200]/25"
                      >
                        Switch to Admin
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2 text-xs text-[#a1a1aa]">
                        {!canPublishCurrent ? (
                          <>
                            <WarningCircle
                              weight="fill"
                              size={15}
                              className="text-amber-300"
                            />
                            <span>
                              Reviewer access: can approve copy; Admin needed for
                              live publish.
                            </span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck
                              weight="fill"
                              size={15}
                              className="text-[#ff6200]"
                            />
                            <span>
                              {mode === "solo"
                                ? "Solo founder checkpoint ready"
                                : `Authorised as ${currentActor.name} (${approvalRoleMeta[currentActor.role].label})`}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {(selectedDraft.status === "approved" ||
                          selectedDraft.status === "rejected") && (
                          <button
                            type="button"
                            onClick={() => handleDecision("pending")}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#17171a] px-3 py-2 text-xs font-semibold text-[#d4d4d8] transition-colors hover:border-white/25 hover:text-white"
                          >
                            <ArrowCounterClockwise weight="bold" size={13} />
                            Re-open
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDecision("rejected")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition-colors hover:bg-rose-500/20"
                        >
                          <XCircle weight="fill" size={14} />
                          Reject
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDecision("changes_requested")}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-400/20"
                        >
                          <NotePencil weight="fill" size={14} />
                          Request changes
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDecision("approved")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff6200] px-4 py-2 text-xs font-semibold text-[#09090b] transition-colors hover:bg-[#ff7a26]"
                        >
                          <CheckCircle weight="fill" size={14} />
                          {canPublishCurrent
                            ? "Approve & schedule"
                            : "Approve copy"}
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </TechCard>
    </div>
  );
}
