"use client";

import { motion, useReducedMotion } from "framer-motion";
import { pillars } from "@/lib/content";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;

export function Positioning() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="about"
      className="bg-transparent px-4 py-24 sm:px-6 sm:py-28 lg:px-8 lg:py-36"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:gap-24">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.55, ease: CALM_EASE }
            }
            className="lg:sticky lg:top-24 lg:self-start"
          >
            <p className="font-mono text-xs font-medium tracking-[0.12em] text-[#8b8b94] uppercase">
              About FED Labs
            </p>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-[#f5f5f4]">
              The engineering studio behind{" "}
              <span className="text-[#ff8a00]">Unify</span>
            </h2>
            <p className="mt-5 max-w-md text-base leading-[1.7] text-[#a1a1aa]">
              Built inside FED Society for real founder communities — focused on
              practical software that removes marketing friction rather than
              adding another dashboard.
            </p>
          </motion.div>

          <ol className="divide-y divide-white/[0.06]">
            {pillars.map((pillar, index) => (
              <motion.li
                key={pillar.title}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                whileInView={
                  prefersReducedMotion ? undefined : { opacity: 1, y: 0 }
                }
                viewport={{ once: true, amount: 0.25 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.55,
                        delay: index * 0.08,
                        ease: CALM_EASE,
                      }
                }
                className="py-8 first:pt-0 last:pb-0"
              >
                <h3 className="text-xl font-semibold leading-[1.25] tracking-[-0.02em] text-[#f5f5f4] sm:text-2xl">
                  <span className="text-[#a1a1aa]">{pillar.title}</span>{" "}
                  {pillar.highlight}
                </h3>
                <p className="mt-3 max-w-lg text-[15px] leading-[1.7] text-[#a1a1aa]">
                  {pillar.description}
                </p>
              </motion.li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
