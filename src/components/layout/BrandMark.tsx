"use client";

import Image from "next/image";
import { FED_LOGO_PATH } from "@/lib/assets";

type BrandMarkProps = {
  logoSize?: number;
  className?: string;
};

export function BrandMark({ logoSize = 36, className = "" }: BrandMarkProps) {
  const isLarge = logoSize >= 44;

  return (
    <span
      className={`inline-flex select-none items-center gap-2.5 leading-none ${className}`.trim()}
    >
      <span
        className="relative shrink-0 overflow-hidden rounded-full ring-1 ring-white/15"
        style={{ width: logoSize, height: logoSize }}
      >
        <Image
          src={FED_LOGO_PATH}
          alt="FED logo"
          width={logoSize}
          height={logoSize}
          sizes={`${logoSize}px`}
          priority
          className="h-full w-full scale-[1.06] object-cover"
        />
      </span>
      <span className="inline-flex items-center gap-2.5 leading-none">
        <span
          className={`font-display font-bold leading-none tracking-[-0.03em] text-[#f5f5f4] ${
            isLarge ? "text-xl sm:text-[1.4rem]" : "text-lg sm:text-[1.25rem]"
          }`}
        >
          FED
        </span>
        <span
          className={`w-px bg-white/15 ${isLarge ? "h-5" : "h-4"}`}
          aria-hidden
        />
        <span
          className={`font-mono font-semibold uppercase leading-none tracking-[0.18em] text-[#ff8a00] ${
            isLarge ? "text-xs sm:text-[13px]" : "text-[11px] sm:text-xs"
          }`}
        >
          LABS
        </span>
      </span>
    </span>
  );
}
