"use client";

import { useId } from "react";

type UnifyLogoProps = {
  /** Square box size (px) the logo fits inside */
  size?: number;
  showWordmark?: boolean;
  wordmarkClassName?: string;
  className?: string;
  priority?: boolean;
};

function UnifyMark({
  decorative = false,
  className = "h-full w-full",
}: {
  decorative?: boolean;
  className?: string;
}) {
  const uid = useId();
  const leftId = `${uid}-left`;
  const rightId = `${uid}-right`;
  const diamondId = `${uid}-diamond`;

  return (
    <svg
      viewBox="108 104 400 404"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Unify"}
      aria-hidden={decorative || undefined}
      className={className}
    >
      <defs>
        <linearGradient
          id={leftId}
          x1="120"
          y1="114"
          x2="340"
          y2="498"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ff6a00" />
          <stop offset="100%" stopColor="#ef5600" />
        </linearGradient>
        <linearGradient
          id={rightId}
          x1="495"
          y1="114"
          x2="380"
          y2="430"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffae43" />
          <stop offset="100%" stopColor="#ff7e14" />
        </linearGradient>
        <linearGradient
          id={diamondId}
          x1="308"
          y1="172"
          x2="308"
          y2="328"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffae43" />
          <stop offset="100%" stopColor="#ff7e14" />
        </linearGradient>
      </defs>

      <path
        d="M121 164.5 A50.5 50.5 0 0 1 222 164.5 V190 L162 250 C134 278 128 318 148 352 C128 326 121 296 121 264 Z"
        fill={`url(#${leftId})`}
      />
      <path
        d="M495 164.5 A50.5 50.5 0 0 0 394 164.5 V190 L454 250 C482 278 488 318 468 352 C488 326 495 296 495 264 Z"
        fill={`url(#${rightId})`}
      />
      <rect
        x="254"
        y="196"
        width="108"
        height="108"
        rx="20"
        transform="rotate(45 308 250)"
        fill={`url(#${diamondId})`}
      />
      <path
        d="M222 250 L162 310 C149 323 144 340 152 358 L278 484 C294 500 322 500 338 484 L394.5 427.5 V330 L308 416.5 L222 330 Z"
        fill={`url(#${leftId})`}
      />
      <path
        d="M394 250 L454 310 C467 323 472 340 464 358 L394 428 Z"
        fill={`url(#${rightId})`}
      />
    </svg>
  );
}

export function UnifyLogo({
  size = 32,
  showWordmark = false,
  wordmarkClassName = "",
  className = "",
}: UnifyLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`.trim()}>
      <span
        className="relative inline-flex shrink-0 items-center justify-center"
        style={{ width: size, height: size }}
        aria-hidden={showWordmark || undefined}
      >
        <UnifyMark decorative={showWordmark} />
      </span>
      {showWordmark && (
        <span
          className={`font-display text-lg font-semibold text-white sm:text-xl ${wordmarkClassName}`.trim()}
        >
          Unify
        </span>
      )}
    </div>
  );
}

export function UnifyAvatar({
  size = 32,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  const pad = Math.max(4, Math.round(size * 0.12));

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-[#1a1a1a] ring-1 ring-white/12 ${className}`.trim()}
      style={{ width: size, height: size }}
    >
      <span className="absolute" style={{ inset: pad }} aria-hidden="true">
        <UnifyMark decorative />
      </span>
    </div>
  );
}
