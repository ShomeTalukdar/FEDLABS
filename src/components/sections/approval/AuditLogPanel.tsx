"use client";

import { ClockCounterClockwise } from "@phosphor-icons/react";
import type { ApprovalAuditAction, ApprovalAuditEntry } from "@/types";
import { auditActionLabel } from "./approvalHelpers";

const actionBadgeStyle: Record<ApprovalAuditAction, string> = {
  generated: "border-white/[0.12] bg-white/[0.04] text-[#d4d4d8]",
  edited: "border-[#338ced]/35 bg-[#338ced]/10 text-[#60a5fa]",
  approved: "border-[#00a888]/35 bg-[#00a888]/12 text-[#2dd4b6]",
  changes_requested: "border-amber-400/35 bg-amber-400/10 text-amber-300",
  rejected: "border-rose-500/35 bg-rose-500/10 text-rose-300",
  reassigned: "border-[#ff6200]/35 bg-[#ff6200]/10 text-[#ff9a52]",
  permission_updated: "border-[#ff6200]/35 bg-[#ff6200]/10 text-[#ff9a52]",
  reopened: "border-white/[0.12] bg-white/[0.04] text-[#d4d4d8]",
};

export function AuditLogPanel({ entries }: { entries: ApprovalAuditEntry[] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#17171a] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <ClockCounterClockwise
            weight="duotone"
            size={18}
            className="text-[#ff6200]"
          />
          <div>
            <p className="text-xs font-semibold text-[#f4f4f5]">
              Checkpoint &amp; publishing audit trail
            </p>
            <p className="text-[11px] text-[#a1a1aa]">
              Every draft generation, copy edit, approval, rejection, and permission change is recorded.
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-medium tabular-nums text-[#a1a1aa]">
          {entries.length} events
        </span>
      </div>

      <ul
        className="max-h-[380px] space-y-2 overflow-y-auto pr-1"
        data-lenis-prevent
      >
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="rounded-xl border border-white/[0.08] bg-[#111113] px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide ${actionBadgeStyle[entry.action]}`}
                >
                  {auditActionLabel[entry.action]}
                </span>
                <span className="text-xs font-semibold text-[#f4f4f5]">
                  {entry.draftTitle}
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[#71717a]">
                {entry.timestamp}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#a1a1aa]">
              {entry.detail}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#71717a]">
              By <span className="text-[#d4d4d8]">{entry.actor}</span> ·{" "}
              {entry.actorRole}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
