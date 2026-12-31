"use client";

import { ArrowRight } from "@phosphor-icons/react";
import type React from "react";

export type PromptPillItem = {
  label: string;
  prompt: string;
  icon?: React.ReactNode;
};

type ChatSuggestedPromptsProps = {
  prompts?: string[];
  pillItems?: PromptPillItem[];
  variant?: "grid" | "pills";
  onSelectPrompt: (prompt: string) => void;
};

export function ChatSuggestedPrompts({
  prompts = [],
  pillItems,
  variant = "grid",
  onSelectPrompt,
}: ChatSuggestedPromptsProps) {
  if (variant === "pills" && pillItems) {
    return (
      <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-2">
        {pillItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelectPrompt(item.prompt)}
            className="inline-flex items-center gap-2 rounded-full border border-white/[0.07] bg-white/[0.025] px-3.5 py-2 text-[13px] font-medium text-[#b4b4bc] transition-colors duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-white/[0.15] hover:bg-white/[0.05] hover:text-[#f5f5f4]"
          >
            {item.icon ? (
              <span className="shrink-0 text-[#8b8b94]" aria-hidden="true">
                {item.icon}
              </span>
            ) : null}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="mt-7 w-full">
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {prompts.map((prompt) => (
          <li key={prompt}>
            <button
              type="button"
              onClick={() => onSelectPrompt(prompt)}
              className="group flex h-full min-h-[44px] w-full items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#111114]/85 px-4 py-3 text-left text-[13px] leading-snug text-[#a1a1aa] transition-colors duration-150 hover:border-white/[0.16] hover:bg-[#17171b] hover:text-[#f5f5f4]"
            >
              <span>{prompt}</span>
              <ArrowRight
                weight="bold"
                size={13}
                className="mt-0.5 shrink-0 text-[#8b8b94] transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#ff8a00]"
              />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
