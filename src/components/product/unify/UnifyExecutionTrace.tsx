"use client";

import {
  CaretRight,
  CheckCircle,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useState } from "react";

import type { LiveToolTraceItem } from "./types";

const CALM_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function buildSummaryLine(
  traces: LiveToolTraceItem[],
  isStreaming: boolean,
  phase?: "thinking" | "running_tools" | "synthesizing" | null
): string {
  const running = traces.find((t) => t.status === "running");
  if (isStreaming && running) {
    return running.label;
  }
  if (isStreaming && traces.length === 0) {
    return phase === "synthesizing" ? "Synthesizing response" : "Thinking";
  }
  if (traces.length === 0) return "";

  const labels = traces
    .slice(0, 2)
    .map((t) => t.summary || t.label)
    .map((s) => (s.length > 48 ? `${s.slice(0, 45).trimEnd()}…` : s));

  if (traces.length > 2) {
    return `${labels.join(" · ")} · +${traces.length - 2} more`;
  }
  return labels.join(" · ");
}

export function UnifyExecutionTrace({
  traces,
  isStreaming = false,
  phase = null,
}: {
  traces: LiveToolTraceItem[];
  isStreaming?: boolean;
  phase?: "thinking" | "running_tools" | "synthesizing" | null;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);

  if (!isStreaming && traces.length === 0) {
    return null;
  }

  const hasError = traces.some((t) => t.status === "error");
  const hasApproval = traces.some((t) => t.status === "approval_required");
  const summary = buildSummaryLine(traces, isStreaming, phase);
  const canExpand = traces.length > 0;

  return (
    <div className="max-w-[68ch]">
      <button
        type="button"
        onClick={() => canExpand && setExpanded((prev) => !prev)}
        disabled={!canExpand}
        aria-expanded={canExpand ? expanded : undefined}
        className={`inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-left font-mono text-[11px] transition-colors ${
          isStreaming
            ? "border-[#ff6200]/25 bg-[#0d0d10] text-[#e4e4e7]"
            : "border-white/[0.08] bg-[#0a0a0c] text-[#a1a1aa] hover:border-white/[0.15] hover:text-[#e4e4e7]"
        } disabled:cursor-default`}
      >
        {isStreaming ? (
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff6200]"
          />
        ) : hasError ? (
          <WarningCircle
            weight="fill"
            size={12}
            className="shrink-0 text-amber-400"
          />
        ) : hasApproval ? (
          <ShieldCheck
            weight="fill"
            size={12}
            className="shrink-0 text-[#ffae43]"
          />
        ) : (
          <CheckCircle
            weight="fill"
            size={12}
            className="shrink-0 text-emerald-400"
          />
        )}

        <span className="truncate">{summary}</span>

        {canExpand && (
          <CaretRight
            weight="bold"
            size={10}
            className={`shrink-0 text-[#71717a] transition-transform duration-150 ${
              expanded ? "rotate-90" : ""
            }`}
          />
        )}
      </button>

      <AnimatePresence initial={false}>
        {expanded && canExpand && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.2, ease: CALM_EASE }
            }
            className="overflow-hidden"
          >
            <ul className="mt-1.5 space-y-1 rounded-xl border border-white/[0.07] bg-[#09090b] p-2.5">
              {traces.map((item) => (
                <li
                  key={item.callId}
                  className="flex items-start justify-between gap-3 rounded-lg px-2 py-1.5 text-[11.5px]"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    {item.status === "ok" ? (
                      <CheckCircle
                        weight="fill"
                        size={13}
                        className="mt-0.5 shrink-0 text-emerald-400"
                      />
                    ) : item.status === "approval_required" ? (
                      <ShieldCheck
                        weight="fill"
                        size={13}
                        className="mt-0.5 shrink-0 text-[#ffae43]"
                      />
                    ) : item.status === "error" ? (
                      <WarningCircle
                        weight="fill"
                        size={13}
                        className="mt-0.5 shrink-0 text-rose-400"
                      />
                    ) : (
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff6200]" />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-medium text-[#e4e4e7]">
                        {item.toolName}
                      </span>
                      {item.summary && (
                        <p className="mt-0.5 text-[11px] leading-snug text-[#8b8b94]">
                          {item.summary}
                        </p>
                      )}
                    </div>
                  </div>
                  {typeof item.durationMs === "number" && (
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#71717a]">
                      {item.durationMs < 1000
                        ? `${item.durationMs}ms`
                        : `${(item.durationMs / 1000).toFixed(1)}s`}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
