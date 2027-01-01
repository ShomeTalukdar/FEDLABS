"use client";

import Link from "next/link";
import { ArrowUpRight, List, X } from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/layout/BrandMark";
import { useSiteIntro } from "@/components/layout/SiteIntroContext";
import { navLinks, siteConfig } from "@/lib/content";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;

export function Header() {
  const prefersReducedMotion = useReducedMotion();
  const { phase, wasSkipped } = useSiteIntro();
  const headerRef = useRef<HTMLElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("");
  const introHidden = phase === "pending" || phase === "holding";
  const instantReveal = Boolean(prefersReducedMotion) || wasSkipped;

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useEffect(() => {
    const sectionLinks = navLinks.filter((link) => link.href.startsWith("#"));

    const handleScroll = () => {
      const y = window.scrollY;
      const heroH = window.innerHeight || 800;
      const startY = heroH * 0.68;
      const endY = heroH * 1.12;
      const raw = Math.max(
        0,
        Math.min(1, (y - startY) / Math.max(endY - startY, 1))
      );
      const belowHeroProgress = raw * raw * (3 - 2 * raw);
      headerRef.current?.style.setProperty(
        "--nav-depth",
        belowHeroProgress.toFixed(4)
      );

      if (y < 160) {
        setActiveHref("");
        return;
      }

      const nearBottom =
        window.innerHeight + y >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveHref("#contact");
        return;
      }

      let current = "";
      for (const link of sectionLinks) {
        const el = document.getElementById(link.href.slice(1));
        if (!el) continue;
        if (el.getBoundingClientRect().top <= 160) {
          current = link.href;
        }
      }
      setActiveHref(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
    };
  }, []);

  return (
    <header
      ref={headerRef}
      className={`fixed inset-x-0 top-0 z-50 border-b border-transparent bg-transparent ${
        instantReveal
          ? ""
          : "transition-[opacity,transform] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
      } ${
        introHidden
          ? "pointer-events-none -translate-y-2 opacity-0"
          : "translate-y-0 opacity-100"
      }`}
    >
      {/* Layer 1: Graduated Obsidian Veil driven directly by --nav-depth (0 across hero -> 1 below hero) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          opacity: "var(--nav-depth, 0)",
          background:
            "linear-gradient(180deg, rgba(5,5,5,0.62) 0%, rgba(5,5,5,0.40) 46%, rgba(5,5,5,0.14) 76%, rgba(5,5,5,0) 100%)",
        }}
      />

      {/* Layer 2: Feathered Soft-Focus Blur — gently melts passing text without hiding volcanic liquid smoke */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24"
        style={{
          opacity: "var(--nav-depth, 0)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          maskImage:
            "linear-gradient(to bottom, black 0%, black 52%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to bottom, black 0%, black 52%, transparent 100%)",
        }}
      />

      <div className="relative z-10 mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Left: BrandMark + calm plain-text navigation */}
        <div className="flex items-center gap-10">
          <Link
            href="/"
            className="flex w-fit items-center rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200]"
            onClick={() => {
              setMobileOpen(false);
              setActiveHref("");
            }}
          >
            <BrandMark logoSize={30} />
          </Link>

          <nav
            className="hidden items-center gap-7 md:flex"
            aria-label="Primary"
          >
            {navLinks.map((link) => {
              const isActive = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setActiveHref(link.href)}
                  aria-current={isActive ? "location" : undefined}
                  className={`relative rounded-sm py-1.5 text-[14px] font-medium [text-shadow:0_1px_12px_rgba(0,0,0,0.75)] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] ${
                    isActive
                      ? "text-[#f5f5f4]"
                      : "text-[#c4c4cc] hover:text-[#f5f5f4]"
                  }`}
                >
                  <span>{link.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="header-active-underline"
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-0.5 h-[1.5px] rounded-full bg-[#ff6200]"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { duration: 0.3, ease: CALM_EASE }
                      }
                    />
                  )}
                </a>
              );
            })}
          </nav>
        </div>

        {/* Right: Quiet FED Society link + single primary Try Unify pill */}
        <div className="hidden items-center gap-6 md:flex">
          <a
            href={siteConfig.fedMainUrl}
            className="group inline-flex items-center gap-1 rounded-sm text-[13px] font-medium text-[#f5f5f4] [text-shadow:0_1px_12px_rgba(0,0,0,0.75)] transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200]"
          >
            <span>FED Society</span>
            <ArrowUpRight
              weight="bold"
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </a>

          <Link
            href="/chat"
            className="group inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#f5f5f4] px-4 text-[13px] font-semibold text-[#09090b] transition-all duration-200 hover:bg-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b]"
          >
            <span>Try Unify</span>
            <ArrowUpRight
              weight="bold"
              size={14}
              className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden
            />
          </Link>
        </div>

        {/* Mobile Menu Trigger (44x44 touch target) */}
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#f5f5f4] transition-colors duration-150 hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] md:hidden"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? (
            <X weight="bold" size={20} />
          ) : (
            <List weight="bold" size={20} />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            key="mobile-nav-drawer"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.24, ease: CALM_EASE }
            }
            className="relative z-10 border-t border-white/[0.06] bg-[#070709]/92 px-4 pb-6 pt-4 backdrop-blur-2xl md:hidden"
          >
            <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
              {navLinks.map((link) => {
                const isActive = activeHref === link.href;
                return (
                  <a
                    key={link.href}
                    href={link.href}
                    aria-current={isActive ? "location" : undefined}
                    className={`flex min-h-[44px] items-center justify-between rounded-lg px-2 py-2.5 text-base font-medium transition-colors ${
                      isActive
                        ? "text-[#f5f5f4]"
                        : "text-[#a1a1aa] hover:text-[#f5f5f4]"
                    }`}
                    onClick={() => {
                      setActiveHref(link.href);
                      setMobileOpen(false);
                    }}
                  >
                    <span>{link.label}</span>
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[#ff6200]"
                      />
                    )}
                  </a>
                );
              })}
            </nav>

            <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.06] pt-4">
              <a
                href={siteConfig.fedMainUrl}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
              >
                <span>FED Society</span>
                <ArrowUpRight weight="bold" size={14} aria-hidden />
              </a>
              <Link
                href="/chat"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#f5f5f4] px-5 py-2.5 text-sm font-semibold text-[#09090b] transition-colors hover:bg-white"
                onClick={() => setMobileOpen(false)}
              >
                <span>Try Unify</span>
                <ArrowUpRight weight="bold" size={14} aria-hidden />
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
