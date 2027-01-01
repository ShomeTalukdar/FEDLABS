"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useSiteIntro } from "@/components/layout/SiteIntroContext";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface BrandMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
  startDx: number;
  startDy: number;
  startScale: number;
}

function easeOutCubic(t: number): number {
  const inv = 1 - Math.max(0, Math.min(1, t));
  return 1 - inv * inv * inv;
}

/** Exact cubic-bezier(0.16, 1, 0.3, 1) solver (5 Newton steps). */
function easeSnap(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  if (clamped === 0 || clamped === 1) return clamped;

  const p1x = 0.16;
  const p1y = 1.0;
  const p2x = 0.3;
  const p2y = 1.0;

  let t = clamped;
  for (let i = 0; i < 6; i++) {
    const inv = 1 - t;
    const cx =
      3 * inv * inv * t * p1x + 3 * inv * t * t * p2x + t * t * t;
    const dx =
      3 * inv * inv * p1x +
      6 * inv * t * (p2x - p1x) +
      3 * t * t * (1 - p2x);
    if (Math.abs(dx) < 1e-5) break;
    t = Math.max(0, Math.min(1, t - (cx - clamped) / dx));
  }

  const inv = 1 - t;
  return 3 * inv * inv * t * p1y + 3 * inv * t * t * p2y + t * t * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(edge1 - edge0, 1e-5)));
  return t * t * (3 - 2 * t);
}

export function SiteIntroOverlay() {
  const { phase, holdProgressRef, morphProgressRef } = useSiteIntro();
  const maskId = `fedlabs-alchemical-mask-${useId().replace(/:/g, "")}`;

  const stencilLayerRef = useRef<HTMLDivElement | null>(null);
  const stencilScalerRef = useRef<HTMLDivElement | null>(null);
  const wordmarkRef = useRef<HTMLDivElement | null>(null);
  const orangeTextRef = useRef<HTMLSpanElement | null>(null);
  const whiteTextRef = useRef<HTMLSpanElement | null>(null);

  const [metrics, setMetrics] = useState<BrandMetrics | null>(null);
  const metricsRef = useRef<BrandMetrics | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (phase === "done") return;

    const measure = () => {
      const target = document.querySelector<HTMLElement>(
        "[data-hero-brand-target]"
      );
      if (!target) return;

      const rect = target.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const computed = window.getComputedStyle(target);
      const fontSize = Number.parseFloat(computed.fontSize) || 64;

      const vpW = window.innerWidth;
      const vpH = window.innerHeight;
      const targetCx = rect.left + rect.width / 2;
      const targetCy = rect.top + rect.height / 2;

      const maxScaleForWidth = (vpW * 0.78) / rect.width;
      const startScale = Math.max(1.18, Math.min(1.72, maxScaleForWidth));

      const next: BrandMetrics = {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        fontSize,
        startDx: vpW / 2 - targetCx,
        startDy: vpH / 2 - targetCy,
        startScale,
      };
      metricsRef.current = next;
      setMetrics(next);
    };

    measure();
    window.addEventListener("resize", measure, { passive: true });
    let cancelled = false;
    document.fonts?.ready
      ?.then(() => {
        if (!cancelled) measure();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      window.removeEventListener("resize", measure);
    };
  }, [phase]);

  // Single 60fps direct-DOM rAF loop frame-locked to SiteIntroContext refs (zero React re-renders).
  useEffect(() => {
    if (phase === "done") return;

    let rafId: number | null = null;

    const applyFrame = () => {
      const stencilLayer = stencilLayerRef.current;
      const stencilScaler = stencilScalerRef.current;
      const wordmark = wordmarkRef.current;
      const orangeText = orangeTextRef.current;
      const whiteText = whiteTextRef.current;
      const m = metricsRef.current;

      const holdP = holdProgressRef.current;
      const morphP = morphProgressRef.current;

      // Layer 1: Live-WebGL 1x SVG cutout (strictly scale <= 1.0, never zooms above 1.0!)
      if (stencilScaler) {
        const holdScale = 0.97 + 0.03 * easeOutCubic(holdP);
        stencilScaler.style.transform = `scale(${holdScale.toFixed(4)})`;
      }

      if (stencilLayer) {
        // Crossfade cleanly out while both layers are still dead-center (morphP 0 -> 0.09)
        // so there is ZERO double-text ghosting when the wordmark lifts off.
        const veilOpacity = 1 - smoothstep(0.0, 0.09, morphP);
        stencilLayer.style.opacity = veilOpacity.toFixed(4);
      }

      // Layer 2: Pixel-exact FLIP FED Labs wordmark (volcanic copper -> crisp alabaster #f5f5f4)
      if (wordmark && m) {
        if (morphP <= 0.0001) {
          wordmark.style.opacity = "0";
          wordmark.style.transform = `translate3d(${m.startDx.toFixed(2)}px, ${m.startDy.toFixed(2)}px, 0) scale(${m.startScale.toFixed(4)})`;
        } else {
          const appear = smoothstep(0.0, 0.07, morphP);
          // Begin FLIP glide right after crossfade lock (0.08 -> 1.0)
          const glideRaw = Math.max(0, Math.min(1, (morphP - 0.08) / 0.92));
          const e = easeSnap(glideRaw);
          const dx = m.startDx * (1 - e);
          const dy = m.startDy * (1 - e);
          const s = m.startScale + (1 - m.startScale) * e;
          wordmark.style.opacity = appear.toFixed(4);
          wordmark.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
        }
      }

      // Strictly monotonic cross-dissolve from muted volcanic copper -> pure alabaster #f5f5f4
      const whiteOpacity = smoothstep(0.08, 0.72, morphP);
      const orangeOpacity = 1 - smoothstep(0.08, 0.68, morphP);

      if (whiteText) {
        whiteText.style.opacity = whiteOpacity.toFixed(4);
      }
      if (orangeText) {
        orangeText.style.opacity = orangeOpacity.toFixed(4);
      }

      rafId = window.requestAnimationFrame(applyFrame);
    };

    applyFrame();

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [phase, holdProgressRef, morphProgressRef]);

  if (phase === "done") {
    return null;
  }

  const stencilFontSize = metrics
    ? `${(metrics.fontSize * metrics.startScale).toFixed(2)}px`
    : "clamp(4.2rem, 9.2vw, 7.7rem)";

  return (
    <div
      aria-hidden="true"
      data-testid="site-intro-overlay"
      data-intro-phase={phase}
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden select-none"
    >
      {/* Layer 1: Matte #050505 SVG cutout (strictly 0.97 -> 1.00, NEVER scaled above 1.0) */}
      <div ref={stencilLayerRef} className="absolute inset-0">
        <div
          ref={stencilScalerRef}
          style={{ transformOrigin: "50% 50%" }}
          className="absolute -inset-[6%] scale-[0.97] will-change-transform"
        >
          <svg
            width="100%"
            height="100%"
            className="block h-full w-full"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <mask id={maskId}>
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                <text
                  x="50%"
                  y="50%"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="black"
                  style={{
                    fontFamily:
                      "var(--font-display), var(--font-sans), system-ui, sans-serif",
                    fontWeight: 600,
                    fontSize: stencilFontSize,
                    letterSpacing: "-0.035em",
                  }}
                >
                  FED Labs
                </text>
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="#050505"
              mask={`url(#${maskId})`}
            />
          </svg>
        </div>
      </div>

      {/* Layer 2: Pixel-exact FLIP wordmark gliding onto [data-hero-brand-target] */}
      {metrics && (
        <div
          ref={wordmarkRef}
          style={{
            position: "fixed",
            left: `${metrics.left}px`,
            top: `${metrics.top}px`,
            width: `${metrics.width}px`,
            height: `${metrics.height}px`,
            transformOrigin: "center center",
          }}
          className="isolate inline-grid place-items-center opacity-0 will-change-transform"
        >
          {/* Volcanic copper fill — tonal match to live WebGL ember, zero orange outer halo */}
          <span
            ref={orangeTextRef}
            className="relative z-0 col-start-1 row-start-1 whitespace-nowrap bg-gradient-to-b from-[#e88a3c] via-[#c4470b] to-[#8a2408] bg-clip-text font-display text-[clamp(2.65rem,5.4vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-transparent opacity-100"
          >
            FED Labs
          </span>
          {/* Crisp alabaster target overlay — locked on z-10 above molten layer for a 0px invisible handoff */}
          <span
            ref={whiteTextRef}
            className="relative z-10 col-start-1 row-start-1 whitespace-nowrap font-display text-[clamp(2.65rem,5.4vw,4.5rem)] font-semibold leading-[1.04] tracking-[-0.035em] text-[#f5f5f4] opacity-0 [text-shadow:0_2px_18px_rgba(0,0,0,0.75)]"
          >
            FED Labs
          </span>
        </div>
      )}
    </div>
  );
}
