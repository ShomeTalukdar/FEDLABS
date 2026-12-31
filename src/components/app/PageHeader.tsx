"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { Icon } from "@phosphor-icons/react";

/** Consistent, calm editorial page heading for every Unify workspace surface. */
export function PageHeader({
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: Icon;
  action?: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className="mb-6 flex flex-wrap items-end justify-between gap-4"
      initial={reduceMotion ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#f5f5f4]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#a1a1aa]">
            {description}
          </p>
        ) : null}
      </div>

      {action ? <div className="shrink-0">{action}</div> : null}
    </motion.div>
  );
}
