"use client";

import { ArrowUpRight } from "@phosphor-icons/react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSiteIntro } from "@/components/layout/SiteIntroContext";
import { heroContent, heroRotatingWords } from "@/lib/content";

const SNAP_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const EXIT_EASE: [number, number, number, number] = [0.76, 0, 0.24, 1];
const WORD_HOLD_MS = 2350;

export function Hero() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const reduced = Boolean(prefersReducedMotion);
  const { phase, heroBeatsReady, wasSkipped } = useSiteIntro();

  // Track whether this Hero instance was orchestrated by the opening intro morph.
  const [introControlled] = useState(() => phase !== "done");
  const [wordTick, setWordTick] = useState(0);

  useEffect(() => {
    if (reduced || !heroBeatsReady) return;

    let intervalId: number | null = null;

    const start = () => {
      if (intervalId !== null || document.hidden) return;
      intervalId = window.setInterval(() => {
        setWordTick((prev) => prev + 1);
      }, WORD_HOLD_MS);
    };

    const stop = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [reduced, heroBeatsReady]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });

  const copyY = useTransform(scrollYProgress, [0, 1], [0, -36]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.78, 1], [1, 0.68, 0.35]);

  const activeWord =
    heroRotatingWords[reduced ? 0 : wordTick % heroRotatingWords.length] ??
    heroRotatingWords[0];
  const characters = Array.from(activeWord);

  // When coordinated by SiteIntroOverlay, secondary beats fire tightly as FED Labs lands.
  // When skipped or rendered standalone, use the crisp standalone ignition beat offsets.
  const quickEntry = introControlled && !wasSkipped;
  const beat2Delay = quickEntry ? 0.02 : 0.11;
  const beat3Delay = quickEntry ? 0.08 : 0.18;
  const beat4Delay = quickEntry ? 0.2 : 0.34;
  const beat5Delay = quickEntry ? 0.26 : 0.42;

  const baseEnterDelay = wordTick === 0 ? beat3Delay : 0.055;
  const glintDelay =
    baseEnterDelay + Math.max(characters.length - 1, 0) * 0.018 + 0.14;

  const wordVariants = {
    enter: {
      filter: "brightness(1) contrast(1)",
    },
    center: {
      filter: reduced
        ? "brightness(1) contrast(1)"
        : [
            "brightness(1) contrast(1)",
            "brightness(1.18) contrast(1.06)",
            "brightness(1) contrast(1)",
          ],
      transition: reduced
        ? { duration: 0 }
        : {
            filter: {
              duration: 0.26,
              delay: glintDelay,
              times: [0, 0.45, 1],
              ease: "easeOut" as const,
            },
          },
    },
    exit: {
      transition: {
        staggerChildren: 0.015,
      },
    },
  };

  const charVariants = {
    enter: {
      y: "115%",
      rotateX: -52,
      opacity: 0,
    },
    center: (index: number) => ({
      y: "0%",
      rotateX: 0,
      opacity: 1,
      transition: reduced
        ? { duration: 0 }
        : {
            duration: 0.34,
            delay: baseEnterDelay + index * 0.018,
            ease: SNAP_EASE,
          },
    }),
    exit: {
      y: "-115%",
      rotateX: 52,
      opacity: 0,
      transition: {
        duration: 0.22,
        ease: EXIT_EASE,
      },
    },
  };

  // While SiteIntroOverlay owns the FLIP wordmark, keep [data-hero-brand-target]
  // at its exact resting geometry with opacity 0, then switch to 1 on the exact "done" frame.
  const brandVisible = phase === "done";

  return (
    <section
      ref={sectionRef}
      className="hero-section relative flex min-h-[100dvh] flex-col items-center overflow-hidden bg-transparent"
    >
      <motion.div
        style={reduced ? undefined : { y: copyY, opacity: copyOpacity }}
        className="relative z-[2] mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col items-center justify-center px-5 pt-16 pb-10 text-center will-change-transform sm:px-6"
      >
        <h1 className="flex w-full flex-col items-center text-center">
          <span className="flex flex-col items-center gap-1.5">
            {/* Beat 1 / FLIP Target: FED Labs */}
            <span className="block overflow-hidden py-0.5">
              {introControlled ? (
                <span
                  data-hero-brand-target
                  style={{ opacity: brandVisible ? 1 : 0 }}
                  className="block font-display text-[clamp(2.65rem,5.4vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-[#f5f5f4] [text-shadow:0_2px_18px_rgba(0,0,0,0.75)]"
                >
                  FED Labs
                </span>
              ) : (
                <motion.span
                  data-hero-brand-target
                  initial={
                    reduced
                      ? false
                      : { y: "115%", scale: 1.035, opacity: 0 }
                  }
                  animate={{ y: "0%", scale: 1, opacity: 1 }}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { duration: 0.48, delay: 0.04, ease: SNAP_EASE }
                  }
                  className="block font-display text-[clamp(2.65rem,5.4vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-[#f5f5f4] will-change-transform [text-shadow:0_2px_18px_rgba(0,0,0,0.75)]"
                >
                  FED Labs
                </motion.span>
              )}
            </span>

            {/* Beat 2: Engineering for founders. */}
            <span className="block overflow-hidden py-0.5">
              <motion.span
                initial={
                  reduced
                    ? false
                    : { y: "115%", letterSpacing: "0.04em", opacity: 0 }
                }
                animate={
                  heroBeatsReady
                    ? { y: "0%", letterSpacing: "-0.01em", opacity: 1 }
                    : { y: "115%", letterSpacing: "0.04em", opacity: 0 }
                }
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: 0.44, delay: beat2Delay, ease: SNAP_EASE }
                }
                className="block font-sans text-[clamp(1.0625rem,1.55vw,1.3rem)] font-normal leading-snug tracking-[-0.01em] text-[#c4c4cc] will-change-transform [text-shadow:0_1px_12px_rgba(0,0,0,0.85)]"
              >
                Engineering for founders.
              </motion.span>
            </span>
          </span>

          {/* Beat 3 & continuous cycle: Overlapping per-character kinetic whip */}
          <span
            className="mt-3 block w-full font-display text-[clamp(3.25rem,7.2vw,6rem)] font-semibold leading-[1.02] tracking-[-0.04em] sm:mt-3.5"
            aria-live="polite"
            aria-atomic="true"
          >
            <span className="sr-only">{activeWord}</span>
            <span
              aria-hidden="true"
              className="relative inline-flex h-[1.18em] w-full items-center justify-center overflow-hidden px-3"
              style={{ perspective: "700px" }}
            >
              <AnimatePresence mode="popLayout" initial={!reduced}>
                <motion.span
                  key={activeWord}
                  variants={wordVariants}
                  initial={reduced ? false : "enter"}
                  animate={heroBeatsReady ? "center" : "enter"}
                  exit={reduced ? undefined : "exit"}
                  style={{ transformStyle: "preserve-3d" }}
                  className="inline-flex items-baseline justify-center whitespace-nowrap will-change-transform"
                >
                  {characters.map((char, index) => (
                    <motion.span
                      key={`${activeWord}-${index}`}
                      custom={index}
                      variants={charVariants}
                      style={{
                        transformStyle: "preserve-3d",
                        transformOrigin: "50% 60%",
                      }}
                      className="inline-block will-change-transform drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
                    >
                      <span className="inline-block bg-gradient-to-b from-[#ffd98e] via-[#ff942e] to-[#ff6200] bg-clip-text pb-[0.06em] text-transparent">
                        {char === " " ? "\u00A0" : char}
                      </span>
                    </motion.span>
                  ))}
                </motion.span>
              </AnimatePresence>
            </span>
          </span>
        </h1>

        {/* Beat 4: Subtitle */}
        <motion.p
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={
            heroBeatsReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }
          }
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.44, delay: beat4Delay, ease: SNAP_EASE }
          }
          className="mt-4 max-w-[52ch] text-balance text-center font-sans text-[15.5px] font-normal leading-[1.65] text-[#a8a8b2] [text-shadow:0_1px_12px_rgba(0,0,0,0.85)] sm:mt-5 sm:text-[17px]"
        >
          {heroContent.subtitle}
        </motion.p>

        {/* Beat 5: CTA pair (Hero-only smoked-glass Try Unify pill) */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
          animate={
            heroBeatsReady
              ? { opacity: 1, y: 0, scale: 1 }
              : { opacity: 0, y: 14, scale: 0.97 }
          }
          transition={
            reduced
              ? { duration: 0 }
              : { duration: 0.42, delay: beat5Delay, ease: SNAP_EASE }
          }
          className="mt-8 flex w-full max-w-xs flex-col items-center justify-center gap-3 sm:max-w-none sm:flex-row"
        >
          <Link
            href="/chat"
            className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#ff942e]/35 bg-[#09090b]/40 px-6 text-sm font-semibold text-[#f5f5f4] shadow-[0_12px_32px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-all duration-200 hover:border-[#ff942e]/65 hover:bg-[#ff6200]/[0.12] hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] sm:w-auto"
          >
            <span>Try Unify</span>
            <ArrowUpRight
              weight="bold"
              size={16}
              className="text-[#ff942e] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </Link>
          <a
            href="#unify"
            className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/[0.14] bg-[#09090b]/45 px-6 text-sm font-medium text-[#e4e4e7] backdrop-blur-md transition-colors duration-200 hover:border-white/[0.26] hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505] sm:w-auto"
          >
            Explore platform
          </a>
        </motion.div>
      </motion.div>
    </section>
  );
}
