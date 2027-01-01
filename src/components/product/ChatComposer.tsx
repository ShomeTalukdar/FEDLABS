"use client";

import { ArrowUp, FileText, Plus, Square, X } from "@phosphor-icons/react";
import type React from "react";

type ChatComposerProps = {
  input: string;
  setInput: (value: string) => void;
  onSubmit: (event: React.FormEvent) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  disabled: boolean;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  attachment?: string | null;
  onToggleAttachment?: () => void;
  isStreaming?: boolean;
  onStop?: () => void;
  placeholder?: string;
  footerHint?: string;
  hideAttachment?: boolean;
  variant?: "default" | "floating";
  footerLeftSlot?: React.ReactNode;
  hideFooterHint?: boolean;
};

export function ChatComposer({
  input,
  setInput,
  onSubmit,
  onKeyDown,
  disabled,
  inputRef,
  attachment = null,
  onToggleAttachment,
  isStreaming = false,
  onStop,
  placeholder,
  footerHint = "Drafts hold at your approval checkpoint before anything publishes.",
  hideAttachment = false,
  variant = "default",
  footerLeftSlot,
  hideFooterHint = false,
}: ChatComposerProps) {
  if (variant === "floating") {
    const hasText = input.trim().length > 0;
    return (
      <form onSubmit={onSubmit} className="mx-auto w-full max-w-[680px]">
        <div className="rounded-[20px] border border-white/[0.09] bg-[#0e0e11]/90 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl transition-colors duration-200 focus-within:border-[#ff7a1a]/35">
          <div className="px-4 pb-1.5 pt-3.5">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={onKeyDown}
              rows={2}
              placeholder={
                placeholder ??
                "Ask Unify to research trends, inspect analytics, or draft a campaign…"
              }
              className="max-h-40 min-h-[48px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#f5f5f4] placeholder:text-[#71717a] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3 px-3 pb-2.5 pt-1">
            <div className="flex min-w-0 items-center gap-2 text-xs text-[#71717a]">
              {footerLeftSlot}
            </div>

            {isStreaming && onStop ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-[#ff6200]/35 bg-[#ff6200]/15 px-3 text-xs font-medium text-[#ffae43] transition-colors duration-200 hover:bg-[#ff6200]/25 active:scale-[0.96]"
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square weight="fill" size={11} />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={disabled}
                aria-label="Send message"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  hasText && !disabled
                    ? "bg-[#f5f5f4] text-[#09090b] shadow-[0_2px_10px_rgba(255,255,255,0.16)] hover:bg-white active:scale-[0.96]"
                    : "bg-white/[0.06] text-[#71717a] disabled:cursor-not-allowed disabled:opacity-60"
                }`}
              >
                <ArrowUp weight="bold" size={15} />
              </button>
            )}
          </div>
        </div>

        {!hideFooterHint && footerHint && (
          <p className="mt-2.5 text-center text-[11px] text-[#71717a]">
            {footerHint}
          </p>
        )}
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto w-full max-w-3xl">
      <div className="unify-composer rounded-2xl px-2.5 py-2 transition-colors duration-150">
        {attachment && (
          <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-1.5 pb-2">
            <span className="inline-flex items-center gap-2 rounded-lg border border-[#ff6200]/30 bg-[#ff6200]/[0.08] px-2.5 py-1 text-xs font-medium text-[#f5f5f4]">
              <FileText
                weight="duotone"
                size={14}
                className="shrink-0 text-[#ff8a00]"
              />
              <span>{attachment}</span>
              <span className="font-mono text-[10px] text-[#a1a1aa]">
                4.2 KB
              </span>
              {onToggleAttachment && (
                <button
                  type="button"
                  onClick={onToggleAttachment}
                  aria-label={`Remove ${attachment}`}
                  className="ml-0.5 rounded p-0.5 text-[#a1a1aa] transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <X weight="bold" size={11} />
                </button>
              )}
            </span>
          </div>
        )}

        <div className="flex items-end gap-2">
          {!hideAttachment && (
            <button
              type="button"
              onClick={onToggleAttachment}
              aria-pressed={Boolean(attachment)}
              title={
                attachment
                  ? `Remove ${attachment}`
                  : "Attach sample Product Launch Brief.md"
              }
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                attachment
                  ? "bg-[#ff6200]/15 text-[#ffae43] hover:bg-[#ff6200]/25"
                  : "text-[#8b8b94] hover:bg-white/[0.06] hover:text-[#f5f5f4]"
              }`}
              aria-label={
                attachment
                  ? `Remove attached ${attachment}`
                  : "Attach Product Launch Brief.md"
              }
            >
              <Plus
                weight="bold"
                size={17}
                className={`transition-transform duration-150 ${
                  attachment ? "rotate-45" : ""
                }`}
              />
            </button>
          )}

          <textarea
            ref={inputRef}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder={
              placeholder ??
              (attachment
                ? "Ask Unify what to draft from this brief…"
                : "Message your marketing agent…")
            }
            className={`max-h-36 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[14.5px] leading-relaxed text-[#f5f5f4] placeholder:text-[#8b8b94] focus:outline-none ${
              hideAttachment ? "pl-2" : ""
            }`}
          />

          {isStreaming && onStop ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#ff6200]/35 bg-[#ff6200]/15 px-3 text-xs font-medium text-[#ffae43] transition-colors hover:bg-[#ff6200]/25"
              aria-label="Stop generating"
              title="Stop generating"
            >
              <Square weight="fill" size={12} />
              <span className="hidden sm:inline">Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={disabled}
              className="unify-send-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-150 enabled:hover:bg-white enabled:active:scale-[0.97]"
              aria-label="Send message"
            >
              <ArrowUp weight="bold" size={17} />
            </button>
          )}
        </div>
      </div>
      {!hideFooterHint && (
        <p className="mt-2 text-center font-mono text-[10.5px] tracking-[0.02em] text-[#8b8b94]">
          {footerHint}
        </p>
      )}
    </form>
  );
}
