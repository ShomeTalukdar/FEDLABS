"use client";

import {
  ArrowRight,
  CheckCircle,
  CircleNotch,
  FileText,
  ShieldCheck,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import { UnifyAvatar } from "@/components/brand/UnifyLogo";
import { ChatSuggestedPrompts } from "./ChatSuggestedPrompts";
import type { ChatMessage, DemoDraftAttachment } from "@/types";
import type React from "react";

type ChatConversationProps = {
  messages: ChatMessage[];
  isThinking: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  suggestedPrompts: string[];
  onSelectPrompt: (prompt: string) => void;
  activeTraceSteps?: string[] | null;
  activeTraceIndex?: number;
  approvedDraftIds?: Set<string>;
  onOpenDraftInApprovals?: (draft: DemoDraftAttachment) => void;
  preventLenisScroll?: boolean;
};

function AssistantMessage({ content }: { content: string }) {
  return (
    <div className="min-w-0 max-w-[68ch] flex-1 text-[14.5px] leading-[1.65] text-[#e4e4e7]">
      {content.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={index} className="font-semibold text-[#f5f5f4]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return (
            <code
              key={index}
              className="rounded border border-white/[0.08] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[12.5px] text-[#ffae43]"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return (
          <span key={index} className="whitespace-pre-wrap">
            {part}
          </span>
        );
      })}
    </div>
  );
}

function AgentRunTrace({
  steps,
  activeIndex,
}: {
  steps: string[];
  activeIndex: number;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full max-w-md rounded-xl border border-white/[0.08] bg-[#161619]/90 px-3.5 py-3"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[#ff8a00]" />
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[#a1a1aa]">
          Agent run trace
        </span>
      </div>
      <ul className="space-y-1.5">
        {steps.map((step, idx) => {
          const isDone = idx < activeIndex;
          const isActive = idx === activeIndex;
          return (
            <motion.li
              key={step}
              initial={prefersReducedMotion ? false : { opacity: 0.35, y: 3 }}
              animate={{
                opacity: isDone || isActive ? 1 : 0.4,
                y: 0,
              }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              className="flex items-center gap-2 font-mono text-[11.5px] leading-snug"
            >
              {isDone ? (
                <CheckCircle
                  weight="fill"
                  size={14}
                  className="shrink-0 text-emerald-400"
                />
              ) : isActive ? (
                <CircleNotch
                  weight="bold"
                  size={14}
                  className={`shrink-0 text-[#ff8a00] ${
                    prefersReducedMotion ? "" : "animate-spin"
                  }`}
                />
              ) : (
                <span className="ml-0.5 mr-0.5 h-2 w-2 shrink-0 rounded-full border border-white/25" />
              )}
              <span
                className={
                  isDone
                    ? "text-[#a1a1aa]"
                    : isActive
                      ? "text-[#f5f5f4]"
                      : "text-[#71717a]"
                }
              >
                {step}
              </span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}

export function ChatConversation({
  messages,
  isThinking,
  scrollRef,
  suggestedPrompts,
  onSelectPrompt,
  activeTraceSteps = null,
  activeTraceIndex = 0,
  approvedDraftIds,
  onOpenDraftInApprovals,
  preventLenisScroll = true,
}: ChatConversationProps) {
  const hasUserMessages = messages.some((message) => message.role === "user");
  const showEmptyHero = !hasUserMessages && !isThinking;

  return (
    <div className="relative z-10 flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8"
        data-lenis-prevent={preventLenisScroll ? "" : undefined}
      >
        {showEmptyHero ? (
          <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center py-4 sm:py-6">
            <UnifyAvatar size={48} />
            <h2 className="mt-4 text-center text-xl font-semibold text-[#f5f5f4] sm:text-2xl">
              How can I help with your campaign?
            </h2>
            <p className="mt-2 max-w-md text-center text-sm leading-relaxed text-[#a1a1aa]">
              Draft launch copy, plan campaign angles, and hold every post at an
              approval checkpoint before publishing.
            </p>
            <ChatSuggestedPrompts
              prompts={suggestedPrompts}
              onSelectPrompt={onSelectPrompt}
            />
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-6">
            {messages.map((message) =>
              message.role === "user" ? (
                <div key={message.id} className="flex flex-col items-end gap-1.5">
                  {message.attachmentLabel && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#161619] px-2.5 py-1 font-mono text-[10.5px] text-[#a1a1aa]">
                      <FileText
                        weight="duotone"
                        size={13}
                        className="text-[#ff8a00]"
                      />
                      {message.attachmentLabel}
                    </span>
                  )}
                  <div className="max-w-[85%] rounded-2xl border border-white/[0.08] bg-[#202024] px-4 py-3 text-[14.5px] leading-[1.65] text-[#f5f5f4] sm:max-w-[75%]">
                    {message.content}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-3.5">
                  <div className="mt-0.5 shrink-0">
                    <UnifyAvatar size={28} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    {message.traceSteps && message.traceSteps.length > 0 && (
                      <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.07] bg-[#161619]/75 px-2.5 py-1 font-mono text-[10.5px] text-[#a1a1aa]">
                        <CheckCircle
                          weight="fill"
                          size={12}
                          className="text-emerald-400"
                        />
                        <span>
                          {message.traceSteps.length} steps completed · Held at
                          pre-publish checkpoint
                        </span>
                      </div>
                    )}

                    <AssistantMessage content={message.content} />

                    {message.draft && onOpenDraftInApprovals && (
                      <div className="max-w-[68ch] rounded-xl border border-[#ff6200]/30 bg-[#161619]/90 p-3.5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.08em] text-[#f5f5f4]">
                                {message.draft.channelLabel}
                              </span>
                              {approvedDraftIds?.has(message.draft.id) ? (
                                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-emerald-400">
                                  <CheckCircle weight="fill" size={12} />
                                  Approved &amp; queued
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#ffae43]">
                                  <ShieldCheck weight="fill" size={12} />
                                  Awaiting approval
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 truncate text-sm font-semibold text-[#f5f5f4]">
                              {message.draft.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#8b8b94]">
                              {message.draft.targetHandle} ·{" "}
                              {message.draft.scheduledFor}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenDraftInApprovals(message.draft!)}
                            className="group inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#ff6200] px-3.5 py-2 text-xs font-semibold text-[#09090b] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors duration-150 hover:bg-[#ff781f]"
                          >
                            <span>
                              {approvedDraftIds?.has(message.draft.id)
                                ? "View in Approvals"
                                : "Open in Approvals"}
                            </span>
                            <ArrowRight
                              weight="bold"
                              size={13}
                              className="transition-transform duration-150 group-hover:translate-x-0.5"
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
            {isThinking && (
              <div className="flex items-start gap-3.5">
                <div className="mt-0.5 shrink-0">
                  <UnifyAvatar size={28} />
                </div>
                {activeTraceSteps && activeTraceSteps.length > 0 ? (
                  <AgentRunTrace
                    steps={activeTraceSteps}
                    activeIndex={activeTraceIndex}
                  />
                ) : (
                  <div className="flex items-center gap-1.5 py-2.5">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff8a00]/80 [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff8a00]/80 [animation-delay:200ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff8a00]/80 [animation-delay:400ms]" />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
