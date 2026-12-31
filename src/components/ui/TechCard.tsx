import type { ElementType, ReactNode } from "react";

type TechCardSize = "sm" | "md" | "lg";
type TechCardVariant = "default" | "featured";

type TechCardProps = {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  size?: TechCardSize;
  variant?: TechCardVariant;
  as?: ElementType;
};

const sizeClasses: Record<TechCardSize, string> = {
  sm: "rounded-lg",
  md: "rounded-xl",
  lg: "rounded-2xl",
};

const fallbackInnerPadding: Record<TechCardSize, string> = {
  sm: "p-4",
  md: "p-5",
  lg: "p-7",
};

/* local cn helper */
function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function TechCard({
  children,
  className = "",
  innerClassName = "",
  size = "md",
  variant = "default",
  as: Component = "div",
}: TechCardProps) {
  return (
    <Component
      className={cn(
        "group relative overflow-hidden border bg-[#111113] transition-colors duration-200",
        variant === "featured"
          ? "border-[#ff6200]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.03),0_16px_40px_-24px_rgba(0,0,0,0.8)] hover:border-[#ff6200]/45"
          : "border-white/[0.08] hover:border-white/15",
        sizeClasses[size],
        className
      )}
    >
      {/* Subtle top hairline light catch */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent",
          variant === "featured" ? "via-[#ff8a00]/45" : "via-white/[0.12]"
        )}
        aria-hidden
      />

      {/* Content */}
      <div
        className={cn(
          "relative z-10",
          innerClassName || fallbackInnerPadding[size]
        )}
      >
        {children}
      </div>
    </Component>
  );
}

type TechChipProps = {
  children: ReactNode;
  accent?: boolean;
  className?: string;
};

export function TechChip({
  children,
  accent = false,
  className = "",
}: TechChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2.5 py-1 font-sans text-xs font-medium leading-none tracking-normal",
        accent
          ? "border-[#ff6200]/30 bg-[#ff6200]/[0.08] text-[#ffae43]"
          : "border-white/[0.08] bg-white/[0.03] text-[#a1a1aa]",
        className
      )}
    >
      {children}
    </span>
  );
}
