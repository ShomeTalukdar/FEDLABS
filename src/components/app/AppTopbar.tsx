"use client";

import Link from "next/link";
import { motion, useMotionValueEvent, useScroll, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { UnifyLogo } from "@/components/brand/UnifyLogo";

export function AppTopbar() {
  const reduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const [condensed, setCondensed] = useState(false);

  useMotionValueEvent(scrollY, "change", (latest) => {
    setCondensed((prev) => (prev ? latest > 40 : latest > 72));
  });

  const active = condensed && !reduceMotion;

  return (
    <header className="sticky top-4 z-30 px-4">
      <motion.div
        className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 rounded-full border bg-[#111113]/90 backdrop-blur-xl"
        animate={{
          paddingTop: active ? 6 : 10,
          paddingBottom: active ? 6 : 10,
          paddingLeft: active ? 14 : 18,
          paddingRight: active ? 14 : 18,
          borderColor: active
            ? "rgba(255,255,255,0.14)"
            : "rgba(255,255,255,0.08)",
          boxShadow: active
            ? "0 10px 40px -12px rgba(0,0,0,0.9)"
            : "0 0px 0px 0px rgba(0,0,0,0)",
        }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      >
        <Link href="/" className="flex items-center gap-2.5">
          <motion.span
            animate={{ scale: active ? 0.88 : 1 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center"
          >
            <UnifyLogo size={26} />
          </motion.span>
          <span className="font-display text-base font-semibold tracking-tight text-white">
            Unify
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <motion.div
            className="hidden overflow-hidden sm:inline-flex"
            animate={{
              opacity: active ? 0 : 1,
              width: active ? 0 : "auto",
            }}
            transition={{ duration: 0.24, ease: "easeOut" }}
          >
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs whitespace-nowrap text-white/75 transition-colors hover:border-white/[0.16] hover:text-white"
            >
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-[var(--status-ok)]"
              />
              FED Labs Workspace
            </Link>
          </motion.div>
          <Link
            href="/dashboard"
            aria-label="Open FED Labs Workspace"
            title="FED Labs Workspace"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ff6200] font-mono text-xs font-bold text-[#09090b] transition-colors hover:bg-[#ff781f]"
          >
            F
          </Link>
        </div>
      </motion.div>
    </header>
  );
}
