"use client";

import { useReducedMotion } from "framer-motion";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";

export type IntroPhase = "pending" | "holding" | "morphing" | "done";

export interface SiteIntroContextValue {
  phase: IntroPhase;
  /** True once secondary Hero beats (subtitle, rotating verb, CTAs) should animate in. */
  heroBeatsReady: boolean;
  /** True when the intro was skipped (reduced motion, scrolled reload, non-home route, or user interrupt). */
  wasSkipped: boolean;
  /** 0.0 -> 1.0 WebGL FBM liquid-smoke dissolve progress (read directly in rAF, zero React re-renders). */
  revealRef: MutableRefObject<number>;
  /** 0.0 -> 1.0 during holding beat (0ms -> 440ms). */
  holdProgressRef: MutableRefObject<number>;
  /** 0.0 -> 1.0 during morphing beat (440ms -> 1120ms). */
  morphProgressRef: MutableRefObject<number>;
  /** Called by LiquidEmberBackground as soon as WebGL Frame 0 paints. */
  notifyFirstFrame: () => void;
  /** Immediately finishes the intro cleanly (used on user interrupt or reduced motion). */
  skipIntro: () => void;
}

const HOLD_MS = 440;
const MORPH_MS = 680;
const TOTAL_MS = HOLD_MS + MORPH_MS; // 1120ms
const HERO_BEATS_TRIGGER_MS = 860;
const READY_CEILING_MS = 180;

const defaultRevealRef: MutableRefObject<number> = { current: 1 };
const defaultProgressRef: MutableRefObject<number> = { current: 1 };

const DEFAULT_CONTEXT: SiteIntroContextValue = {
  phase: "done",
  heroBeatsReady: true,
  wasSkipped: false,
  revealRef: defaultRevealRef,
  holdProgressRef: defaultProgressRef,
  morphProgressRef: defaultProgressRef,
  notifyFirstFrame: () => {},
  skipIntro: () => {},
};

const SiteIntroContext = createContext<SiteIntroContextValue>(DEFAULT_CONTEXT);

export function useSiteIntro(): SiteIntroContextValue {
  return useContext(SiteIntroContext);
}

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

export function SiteIntroProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const prefersReducedMotion = useReducedMotion();
  const isHome = pathname === "/";

  const shouldPlayInitially = isHome && !prefersReducedMotion;

  const [phase, setPhase] = useState<IntroPhase>(() =>
    shouldPlayInitially ? "pending" : "done"
  );
  const [heroBeatsReady, setHeroBeatsReady] = useState<boolean>(
    () => !shouldPlayInitially
  );
  const [wasSkipped, setWasSkipped] = useState<boolean>(
    () => !shouldPlayInitially
  );

  const revealRef = useRef<number>(shouldPlayInitially ? 0 : 1);
  const holdProgressRef = useRef<number>(shouldPlayInitially ? 0 : 1);
  const morphProgressRef = useRef<number>(shouldPlayInitially ? 0 : 1);

  const firstFrameReadyRef = useRef(false);
  const startClockCallbackRef = useRef<(() => void) | null>(null);
  const skipCallbackRef = useRef<(() => void) | null>(null);

  const notifyFirstFrame = useCallback(() => {
    firstFrameReadyRef.current = true;
    startClockCallbackRef.current?.();
  }, []);

  const skipIntro = useCallback(() => {
    skipCallbackRef.current?.();
  }, []);

  useEffect(() => {
    if (!isHome || prefersReducedMotion || window.scrollY > 40) {
      revealRef.current = 1;
      holdProgressRef.current = 1;
      morphProgressRef.current = 1;
      const frame = window.requestAnimationFrame(() => {
        setWasSkipped(true);
        setHeroBeatsReady(true);
        setPhase("done");
      });
      return () => window.cancelAnimationFrame(frame);
    }

    let cancelled = false;
    let started = false;
    let fontsReady = false;
    let rafId: number | null = null;
    let ceilingTimer: number | null = null;
    let currentPhase: IntroPhase = "pending";
    let heroBeatsFired = false;

    const cleanupListeners = () => {
      window.removeEventListener("wheel", onInterrupt);
      window.removeEventListener("touchmove", onInterrupt);
      window.removeEventListener("pointerdown", onInterrupt);
      window.removeEventListener("keydown", onInterrupt);
    };

    const finishImmediate = (skipped: boolean) => {
      if (cancelled) return;
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (ceilingTimer !== null) {
        window.clearTimeout(ceilingTimer);
        ceilingTimer = null;
      }
      cleanupListeners();
      revealRef.current = 1;
      holdProgressRef.current = 1;
      morphProgressRef.current = 1;
      if (skipped) setWasSkipped(true);
      setHeroBeatsReady(true);
      setPhase("done");
    };

    const onInterrupt = () => {
      finishImmediate(true);
    };

    skipCallbackRef.current = () => finishImmediate(true);

    const startClock = () => {
      if (cancelled || started) return;
      started = true;
      if (ceilingTimer !== null) {
        window.clearTimeout(ceilingTimer);
        ceilingTimer = null;
      }

      const startTime = performance.now();
      currentPhase = "holding";
      setPhase("holding");

      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - startTime;

        if (elapsed < HOLD_MS) {
          holdProgressRef.current = Math.max(0, Math.min(1, elapsed / HOLD_MS));
          revealRef.current = 0;
          morphProgressRef.current = 0;
          rafId = window.requestAnimationFrame(tick);
          return;
        }

        holdProgressRef.current = 1;

        if (elapsed < TOTAL_MS) {
          if (currentPhase !== "morphing") {
            currentPhase = "morphing";
            setPhase("morphing");
          }
          const rawMorph = Math.max(
            0,
            Math.min(1, (elapsed - HOLD_MS) / MORPH_MS)
          );
          morphProgressRef.current = rawMorph;
          revealRef.current = easeOutCubic(rawMorph);

          if (!heroBeatsFired && elapsed >= HERO_BEATS_TRIGGER_MS) {
            heroBeatsFired = true;
            setHeroBeatsReady(true);
          }

          rafId = window.requestAnimationFrame(tick);
          return;
        }

        finishImmediate(false);
      };

      rafId = window.requestAnimationFrame(tick);
    };

    const maybeStart = () => {
      if (firstFrameReadyRef.current && fontsReady) {
        startClock();
      }
    };

    startClockCallbackRef.current = maybeStart;

    // Wait for document.fonts.ready with hard 180ms ceiling so intro never stalls.
    if (document.fonts && typeof document.fonts.ready?.then === "function") {
      document.fonts.ready
        .then(() => {
          fontsReady = true;
          maybeStart();
        })
        .catch(() => {
          fontsReady = true;
          maybeStart();
        });
    } else {
      fontsReady = true;
      maybeStart();
    }

    ceilingTimer = window.setTimeout(() => {
      startClock();
    }, READY_CEILING_MS);

    window.addEventListener("wheel", onInterrupt, {
      passive: true,
      once: true,
    });
    window.addEventListener("touchmove", onInterrupt, {
      passive: true,
      once: true,
    });
    window.addEventListener("pointerdown", onInterrupt, {
      passive: true,
      once: true,
    });
    window.addEventListener("keydown", onInterrupt, { once: true });

    return () => {
      cancelled = true;
      startClockCallbackRef.current = null;
      skipCallbackRef.current = null;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (ceilingTimer !== null) window.clearTimeout(ceilingTimer);
      cleanupListeners();
    };
  }, [isHome, prefersReducedMotion]);

  const value = useMemo<SiteIntroContextValue>(
    () => ({
      phase,
      heroBeatsReady,
      wasSkipped,
      revealRef,
      holdProgressRef,
      morphProgressRef,
      notifyFirstFrame,
      skipIntro,
    }),
    [phase, heroBeatsReady, wasSkipped, notifyFirstFrame, skipIntro]
  );

  return (
    <SiteIntroContext.Provider value={value}>
      {children}
    </SiteIntroContext.Provider>
  );
}
