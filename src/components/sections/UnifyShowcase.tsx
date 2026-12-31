"use client";

import { useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { UnifyLogo } from "@/components/brand/UnifyLogo";
import { UnifyProductDemo } from "@/components/product/UnifyProductDemo";
import { flagshipProduct } from "@/lib/content";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;
const COMPACT_QUERY = "(max-width: 767px)";

function subscribeCompactViewport(onStoreChange: () => void) {
  const mq = window.matchMedia(COMPACT_QUERY);
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getCompactViewportSnapshot() {
  return window.matchMedia(COMPACT_QUERY).matches;
}

function getCompactViewportServerSnapshot() {
  return false;
}

export function UnifyShowcase() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const isCompactViewport = useSyncExternalStore(
    subscribeCompactViewport,
    getCompactViewportSnapshot,
    getCompactViewportServerSnapshot
  );

  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start end", "center center"],
  });

  const rotateX = useTransform(
    scrollYProgress,
    [0, 1],
    [isCompactViewport ? 0 : 4, 0]
  );
  const scale = useTransform(
    scrollYProgress,
    [0, 1],
    [isCompactViewport ? 0.99 : 0.98, 1]
  );
  const y = useTransform(
    scrollYProgress,
    [0, 1],
    [isCompactViewport ? 10 : 16, 0]
  );

  const reduced = Boolean(prefersReducedMotion);

  return (
    <section
      id="unify"
      className="overflow-x-clip bg-transparent px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 10 }}
          whileInView={reduced ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.55, ease: CALM_EASE }
          }
          className="mb-10 flex flex-col gap-6 lg:mb-12 lg:flex-row lg:items-end lg:justify-between lg:gap-12"
        >
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-medium tracking-[0.12em] text-[#8b8b94] uppercase">
              Flagship Product
            </p>
            <div className="mt-4 flex items-center gap-3">
              <UnifyLogo size={34} showWordmark />
            </div>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-[#f5f5f4]">
              {flagshipProduct.tagline}
            </h2>
            <p className="mt-4 max-w-xl text-base leading-[1.7] text-[#a1a1aa]">
              One minimal workspace to connect Reddit, X, and your team — draft,
              approve, and run marketing agents directly from chat.
            </p>
          </div>

          <Link
            href="/chat"
            className="group inline-flex min-h-[44px] w-fit shrink-0 items-center gap-1.5 text-sm font-medium text-[#f5f5f4] transition-colors duration-200 hover:text-[#ff9a52] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] rounded-md"
          >
            <span>Open full workspace</span>
            <ArrowUpRight
              weight="bold"
              size={15}
              className="text-[#ff8a00] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </Link>
        </motion.div>

        {/* Single clean presentation of the interactive Unify workspace */}
        <div
          ref={stageRef}
          style={reduced ? undefined : { perspective: 1200 }}
        >
          <motion.div
            style={
              reduced
                ? undefined
                : {
                    rotateX,
                    scale,
                    y,
                    transformOrigin: "center bottom",
                  }
            }
            className="overflow-hidden rounded-2xl shadow-[0_36px_90px_-30px_rgba(0,0,0,0.85)] will-change-transform"
          >
            <UnifyProductDemo className="w-full" />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
