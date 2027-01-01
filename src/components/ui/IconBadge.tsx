"use client";

import type { Icon } from "@phosphor-icons/react";

type IconBadgeProps = {
  icon: Icon;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const sizeMap = {
  sm: { box: "h-9 w-9", icon: 18 },
  md: { box: "h-11 w-11", icon: 20 },
  lg: { box: "h-14 w-14", icon: 24 },
} as const;

export function IconBadge({
  icon: Icon,
  size = "md",
  className = "",
}: IconBadgeProps) {
  const { box, icon: iconSize } = sizeMap[size];

  return (
    <div
      className={`relative inline-flex ${box} shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.03] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] ${className}`.trim()}
    >
      <span
        className="pointer-events-none absolute inset-x-1.5 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
        aria-hidden
      />
      <Icon
        weight="duotone"
        size={iconSize}
        className="relative text-[#ff8a00]"
      />
    </div>
  );
}
