"use client";

import {
  ArrowUpRight,
  CheckCircle,
  Clock,
  ShieldCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";

import type { PendingActionItem } from "./types";

const CALM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const ACTION_BADGE_LABELS: Record<string, string> = {
  queue_reddit_post: "Confirm Reddit Queue",
  schedule_workspace_post: "Confirm Post Schedule",
  approve_or_reject_post: "Confirm Post Review",
  invite_team_member: "Confirm Team Invite",
};

interface EditableFieldConfig {
  key: string;
  label: string;
  multiline?: boolean;
  placeholder?: string;
}

function getEditableFields(toolName: string): EditableFieldConfig[] {
  switch (toolName) {
    case "queue_reddit_post":
      return [
        { key: "title", label: "Post title" },
        { key: "body", label: "Post body", multiline: true },
        {
          key: "scheduledFor",
          label: "Scheduled for (ISO timestamp)",
          placeholder: "2027-01-02T15:00:00.000Z",
        },
      ];
    case "schedule_workspace_post":
      return [
        {
          key: "scheduledAt",
          label: "Scheduled publish time (ISO timestamp)",
          placeholder: "2027-01-02T15:00:00.000Z",
        },
      ];
    case "approve_or_reject_post":
      return [
        {
          key: "comment",
          label: "Review note",
          multiline: true,
          placeholder: "Optional approval note (required for rejections)",
        },
      ];
    case "invite_team_member":
      return [
        { key: "recipientName", label: "Recipient name (optional)" },
        { key: "message", label: "Personal message (optional)", multiline: true },
      ];
    default:
      return [];
  }
}

function getInitialFieldValues(
  action: PendingActionItem,
  fields: EditableFieldConfig[]
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of fields) {
    const raw =
      action.args?.[field.key] ??
      action.preview?.[field.key] ??
      "";
    out[field.key] = typeof raw === "string" ? raw : "";
  }
  return out;
}

function extractReceiptLink(action: PendingActionItem): {
  label: string;
  href: string;
} | null {
  const res = action.result as
    | {
        deepLink?: { label?: string; href?: string };
        data?: { href?: string };
      }
    | null
    | undefined;
  if (res?.deepLink?.href) {
    return {
      label: res.deepLink.label || "Open in Workspace",
      href: res.deepLink.href,
    };
  }
  if (res?.data?.href) {
    return { label: "Open in Workspace", href: res.data.href };
  }
  if (action.toolName === "queue_reddit_post") {
    return { label: "View Reddit Queue", href: "/dashboard/trends" };
  }
  return { label: "Open Dashboard", href: "/dashboard" };
}

export function UnifyApprovalCard({
  action,
  onActionUpdated,
}: {
  action: PendingActionItem;
  onActionUpdated: (updated: PendingActionItem) => void;
}) {
  const prefersReducedMotion = useReducedMotion();
  const editableFields = getEditableFields(action.toolName);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() =>
    getInitialFieldValues(action, editableFields)
  );
  const [submitting, setSubmitting] = useState<"confirm" | "reject" | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!showRejectBox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowRejectBox(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showRejectBox]);

  const badgeLabel =
    ACTION_BADGE_LABELS[action.toolName] ?? "Confirm External Action";

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting("confirm");
    setLocalError(null);

    try {
      // Only send overrides for fields that have values or were changed.
      const overrides: Record<string, unknown> = {};
      for (const field of editableFields) {
        const current = fieldValues[field.key];
        const original =
          action.args?.[field.key] ?? action.preview?.[field.key] ?? "";
        if (current !== String(original ?? "")) {
          overrides[field.key] = current;
        }
      }

      const response = await fetch(
        `/api/unify/actions/${encodeURIComponent(action.id)}/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            Object.keys(overrides).length > 0 ? { overrides } : {}
          ),
        }
      );

      const json = await response.json().catch(() => ({}));

      if (response.ok && json.ok) {
        onActionUpdated({
          ...action,
          status: "EXECUTED",
          result: json.result,
          error: null,
          resolvedAt: new Date().toISOString(),
        });
        return;
      }

      if (response.status === 410 || json.code === "EXPIRED") {
        onActionUpdated({
          ...action,
          status: "EXPIRED",
          error: json.error ?? "This approval request has expired.",
          resolvedAt: new Date().toISOString(),
        });
        return;
      }

      if (json.status === "FAILED") {
        onActionUpdated({
          ...action,
          status: "FAILED",
          result: json.result,
          error: json.error ?? "Action execution failed.",
          resolvedAt: new Date().toISOString(),
        });
        return;
      }

      setLocalError(json.error ?? "Could not confirm action.");
    } catch {
      setLocalError("Network error while confirming action.");
    } finally {
      setSubmitting(null);
    }
  };

  const handleReject = async () => {
    if (submitting) return;
    setSubmitting("reject");
    setLocalError(null);

    try {
      const response = await fetch(
        `/api/unify/actions/${encodeURIComponent(action.id)}/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            rejectReason.trim() ? { reason: rejectReason.trim() } : {}
          ),
        }
      );
      const json = await response.json().catch(() => ({}));

      if (response.ok && json.ok) {
        onActionUpdated({
          ...action,
          status: "REJECTED",
          error: json.reason ?? null,
          resolvedAt: new Date().toISOString(),
        });
        setShowRejectBox(false);
        return;
      }

      if (response.status === 410 || json.code === "EXPIRED") {
        onActionUpdated({
          ...action,
          status: "EXPIRED",
          error: json.error ?? "This approval request has expired.",
          resolvedAt: new Date().toISOString(),
        });
        return;
      }

      setLocalError(json.error ?? "Could not reject action.");
    } catch {
      setLocalError("Network error while rejecting action.");
    } finally {
      setSubmitting(null);
    }
  };

  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.28, ease: CALM_EASE };

  // Confirmed emerald receipt state
  if (action.status === "EXECUTED") {
    const link = extractReceiptLink(action);
    const resolvedTime = action.resolvedAt
      ? new Date(action.resolvedAt).toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        })
      : null;

    return (
      <motion.div
        layout={!prefersReducedMotion}
        initial={prefersReducedMotion ? false : { opacity: 0.85, scale: 0.99 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={transition}
        className="w-full max-w-[68ch] rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3"
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <CheckCircle
              weight="fill"
              size={17}
              className="mt-0.5 shrink-0 text-emerald-400"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-emerald-300">
                  Confirmed &amp; Executed
                </span>
                {resolvedTime && (
                  <span className="font-mono text-[10px] tabular-nums text-emerald-200/60">
                    · {resolvedTime}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs font-medium text-[#f5f5f4]">
                {action.summary}
              </p>
            </div>
          </div>

          {link && (
            <Link
              href={link.href}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20"
            >
              <span>{link.label}</span>
              <ArrowUpRight weight="bold" size={11} />
            </Link>
          )}
        </div>
      </motion.div>
    );
  }

  // Terminal non-executed states: REJECTED / EXPIRED / FAILED
  if (
    action.status === "REJECTED" ||
    action.status === "EXPIRED" ||
    action.status === "FAILED"
  ) {
    const isFailed = action.status === "FAILED";
    const isExpired = action.status === "EXPIRED";

    return (
      <motion.div
        layout={!prefersReducedMotion}
        transition={transition}
        className={`w-full max-w-[68ch] rounded-xl border px-4 py-3 ${
          isFailed
            ? "border-rose-500/25 bg-rose-500/[0.06]"
            : "border-white/[0.08] bg-[#0c0c0f]"
        }`}
      >
        <div className="flex items-start gap-2.5">
          {isFailed ? (
            <WarningCircle
              weight="fill"
              size={16}
              className="mt-0.5 shrink-0 text-rose-400"
            />
          ) : isExpired ? (
            <Clock
              weight="duotone"
              size={16}
              className="mt-0.5 shrink-0 text-[#8b8b94]"
            />
          ) : (
            <XCircle
              weight="fill"
              size={16}
              className="mt-0.5 shrink-0 text-[#8b8b94]"
            />
          )}
          <div className="min-w-0">
            <span
              className={`font-mono text-[10px] font-semibold uppercase tracking-[0.08em] ${
                isFailed ? "text-rose-300" : "text-[#8b8b94]"
              }`}
            >
              {action.status}
            </span>
            <p className="mt-0.5 text-xs text-[#d4d4d8]">{action.summary}</p>
            {action.error && (
              <p className="mt-1 text-[11.5px] text-[#a1a1aa]">{action.error}</p>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  // PENDING / EXECUTING state
  const rateLimitWarning =
    typeof (action.preview?.rateLimitWindow as { willWaitFor?: unknown } | undefined)
      ?.willWaitFor === "string"
      ? ((action.preview.rateLimitWindow as { willWaitFor: string }).willWaitFor)
      : null;

  const previewDetails = Object.entries(action.preview ?? {}).filter(
    ([key, val]) =>
      val !== null &&
      val !== undefined &&
      !editableFields.some((f) => f.key === key) &&
      key !== "rateLimitWindow" &&
      key !== "bodyExcerpt" &&
      typeof val !== "object"
  );

  return (
    <motion.div
      layout={!prefersReducedMotion}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={transition}
      className="w-full max-w-[68ch] overflow-hidden rounded-xl border border-[#ff6200]/30 bg-[#0d0d10]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#121216] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck
            weight="fill"
            size={15}
            className="shrink-0 text-[#ff8a00]"
          />
          <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.09em] text-[#ffae43]">
            {badgeLabel}
          </span>
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[#8b8b94]">
          Expires{" "}
          {new Date(action.expiresAt).toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
          })}
        </span>
      </div>

      <div className="space-y-3 p-4">
        <p className="text-sm font-semibold text-[#f5f5f4]">{action.summary}</p>

        {previewDetails.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {previewDetails.slice(0, 6).map(([key, val]) => (
              <span
                key={key}
                className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10.5px] text-[#d4d4d8]"
              >
                <span className="text-[#8b8b94]">{key}: </span>
                <span>{String(val)}</span>
              </span>
            ))}
          </div>
        )}

        {rateLimitWarning && (
          <div className="rounded-lg border border-[#ff6200]/25 bg-[#ff6200]/[0.07] px-3 py-2 text-[11.5px] text-[#ffae43]">
            Rate-limit window: {rateLimitWarning}
          </div>
        )}

        {editableFields.length > 0 && (
          <div className="space-y-2.5 pt-1">
            {editableFields.map((field) => (
              <label key={field.key} className="block">
                <span className="mb-1 block font-mono text-[10px] uppercase tracking-[0.08em] text-[#8b8b94]">
                  {field.label}
                </span>
                {field.multiline ? (
                  <textarea
                    rows={3}
                    value={fieldValues[field.key] ?? ""}
                    onChange={(e) =>
                      setFieldValues((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    disabled={submitting !== null}
                    className="w-full resize-y rounded-lg border border-white/[0.09] bg-[#070709] px-3 py-2 text-xs leading-relaxed text-[#f5f5f4] placeholder:text-[#71717a] focus:border-[#ff8a00]/50 focus:outline-none disabled:opacity-50"
                  />
                ) : (
                  <input
                    type="text"
                    value={fieldValues[field.key] ?? ""}
                    onChange={(e) =>
                      setFieldValues((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    placeholder={field.placeholder}
                    disabled={submitting !== null}
                    className="w-full rounded-lg border border-white/[0.09] bg-[#070709] px-3 py-2 text-xs text-[#f5f5f4] placeholder:text-[#71717a] focus:border-[#ff8a00]/50 focus:outline-none disabled:opacity-50"
                  />
                )}
              </label>
            ))}
          </div>
        )}

        {showRejectBox && (
          <div className="space-y-2 rounded-lg border border-white/[0.08] bg-[#070709] p-3">
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional reason for rejecting (press Esc to cancel)"
              className="w-full bg-transparent text-xs text-[#f5f5f4] placeholder:text-[#71717a] focus:outline-none"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectBox(false)}
                className="rounded-md px-2.5 py-1 text-xs text-[#a1a1aa] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReject}
                disabled={submitting !== null}
                className="rounded-md border border-rose-500/30 bg-rose-500/15 px-3 py-1 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
              >
                {submitting === "reject" ? "Rejecting…" : "Confirm Reject"}
              </button>
            </div>
          </div>
        )}

        {localError && (
          <p role="alert" className="text-xs text-rose-300">
            {localError}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => (showRejectBox ? handleReject() : setShowRejectBox(true))}
            disabled={submitting !== null}
            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-[#d4d4d8] transition-colors hover:border-white/[0.2] hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
          >
            Reject
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting !== null}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-[#ff6200] px-4 py-1.5 text-xs font-semibold text-[#09090b] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors hover:bg-[#ff781f] disabled:opacity-50"
          >
            <span>
              {submitting === "confirm" ? "Executing…" : "Confirm Action"}
            </span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
