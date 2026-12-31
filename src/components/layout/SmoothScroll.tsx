"use client";

import Lenis from "lenis";
import { useEffect } from "react";

const DESIRED_TOP_GAP = 24;
const DEFAULT_HEADER_HEIGHT = 52;

function getStickyHeaderHeight(): number {
  const header = document.querySelector("header");
  if (!header) return DEFAULT_HEADER_HEIGHT;
  const rectHeight = header.getBoundingClientRect().height;
  if (rectHeight > 0 && rectHeight <= 112) {
    return rectHeight;
  }
  return (
    header.firstElementChild?.getBoundingClientRect().height ??
    DEFAULT_HEADER_HEIGHT
  );
}

function getTargetScrollY(target: HTMLElement): number {
  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight
  );

  if (target.id === "contact" || target.tagName === "FOOTER") {
    return maxScroll;
  }

  const headerHeight = getStickyHeaderHeight();
  const rect = target.getBoundingClientRect();
  const elementTop = rect.top + window.scrollY;

  let targetY: number;

  if (target.id === "waitlist") {
    const availableH = window.innerHeight - headerHeight;
    const centerOffset =
      rect.height < availableH
        ? Math.round((availableH - rect.height) / 2)
        : 20;
    targetY = elementTop - headerHeight - centerOffset;
  } else {
    const paddingTop = parseFloat(getComputedStyle(target).paddingTop) || 0;
    const extraPad = Math.max(0, paddingTop - DESIRED_TOP_GAP);
    targetY = elementTop - headerHeight + extraPad;
  }

  return Math.max(0, Math.min(maxScroll, Math.round(targetY)));
}

function findHashTarget(hash: string): HTMLElement | null {
  if (!hash || hash.length <= 1 || !hash.startsWith("#")) return null;
  const id = decodeURIComponent(hash.slice(1));
  return document.getElementById(id);
}

export function SmoothScroll({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let lenis: Lenis | null = null;

    if (!prefersReducedMotion) {
      lenis = new Lenis({
        autoRaf: true,
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.9,
        touchMultiplier: 1.1,
        anchors: false,
        // Lenis hijacks wheel/touchpad events on the whole page. Without these,
        // any inner scroll area (a modal body, a long panel) cannot be scrolled
        // with a mouse or touchpad - only by dragging its scrollbar - because
        // Lenis consumes the event and scrolls the page behind it instead.
        // allowNestedScroll hands the event to any scrollable descendant;
        // prevent covers dialogs whose content is not (yet) overflowing.
        allowNestedScroll: true,
        prevent: (node) =>
          node.getAttribute("role") === "dialog" ||
          node.getAttribute("aria-modal") === "true",
      });

      document.documentElement.classList.add("lenis", "lenis-smooth");
    }

    const scrollToY = (targetY: number, immediate = false) => {
      if (lenis && !prefersReducedMotion) {
        lenis.scrollTo(targetY, {
          duration: immediate ? 0 : 0.95,
          immediate,
        });
      } else {
        window.scrollTo({
          top: targetY,
          behavior: "auto",
        });
      }
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const eventTarget = event.target;
      if (!(eventTarget instanceof Element)) return;

      const anchor = eventTarget.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href) return;

      // Smooth-scroll back to top when clicking logo "/" while already on "/"
      if (href === "/" && window.location.pathname === "/") {
        event.preventDefault();
        if (event.detail > 0) anchor.blur();
        scrollToY(0, false);
        return;
      }

      if (!href.startsWith("#") || href.length <= 1) return;

      const target = findHashTarget(href);
      if (!target) return;

      event.preventDefault();
      if (event.detail > 0) anchor.blur();
      scrollToY(getTargetScrollY(target), false);
    };

    document.addEventListener("click", handleClick, { capture: true });

    let initialRafId: number | null = null;
    if (window.location.hash.length > 1) {
      const initialTarget = findHashTarget(window.location.hash);
      if (initialTarget) {
        initialRafId = window.requestAnimationFrame(() => {
          scrollToY(getTargetScrollY(initialTarget), true);
        });
      }
    }

    return () => {
      document.removeEventListener("click", handleClick, { capture: true });
      if (initialRafId !== null) {
        window.cancelAnimationFrame(initialRafId);
      }
      if (lenis) {
        lenis.destroy();
        document.documentElement.classList.remove("lenis", "lenis-smooth");
      }
    };
  }, []);

  return <>{children}</>;
}
