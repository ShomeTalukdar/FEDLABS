"use client";

import { motion, useReducedMotion } from "framer-motion";
import { moatItems } from "@/lib/content";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;

export function Moats() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section className="bg-transparent px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.55, ease: CALM_EASE }
        }
        className="mx-auto flex max-w-7xl items-center justify-center border-y border-white/[0.06] py-8"
      >
        <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-[#a1a1aa]">
          {moatItems.map((item) => (
            <li key={item.label} className="inline-flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#ff6200]"
              />
              <span>{item.label}</span>
            </li>
          ))}
        </ul>
      </motion.div>
    </section>
  );
}
