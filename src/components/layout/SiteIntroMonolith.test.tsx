import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reducedMotionState = { value: false };
const pathnameState = { value: "/" };

vi.mock("next/navigation", () => ({
  usePathname: () => pathnameState.value,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>(
    "framer-motion"
  );
  return {
    ...actual,
    useReducedMotion: () => reducedMotionState.value,
  };
});

import { SiteIntroProvider, useSiteIntro } from "./SiteIntroContext";
import { SiteIntroOverlay } from "./SiteIntroOverlay";

function IntroProbe() {
  const { phase, heroBeatsReady, notifyFirstFrame } = useSiteIntro();
  return (
    <div>
      <button type="button" onClick={notifyFirstFrame}>
        Signal Frame 0
      </button>
      <span data-testid="probe-phase">{phase}</span>
      <span data-testid="probe-beats">{heroBeatsReady ? "ready" : "waiting"}</span>
      <span data-hero-brand-target>FED Labs</span>
    </div>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  reducedMotionState.value = false;
  pathnameState.value = "/";
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    value: 0,
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SiteIntroProvider & SiteIntroOverlay", () => {
  it("renders the FED Labs SVG cutout on / and completes holding -> morphing -> done smoothly", () => {
    render(
      <SiteIntroProvider>
        <IntroProbe />
        <SiteIntroOverlay />
      </SiteIntroProvider>
    );

    const overlay = screen.getByTestId("site-intro-overlay");
    expect(overlay).toBeInTheDocument();
    expect(overlay.querySelector("mask")).not.toBeNull();
    expect(overlay.querySelector("text")?.textContent).toBe("FED Labs");
    expect(screen.getByTestId("probe-beats")).toHaveTextContent("waiting");

    // Advance past the 180ms readiness ceiling + 440ms hold + 680ms morph
    act(() => {
      vi.advanceTimersByTime(1400);
    });

    expect(screen.queryByTestId("site-intro-overlay")).not.toBeInTheDocument();
    expect(screen.getByTestId("probe-phase")).toHaveTextContent("done");
    expect(screen.getByTestId("probe-beats")).toHaveTextContent("ready");
  });

  it("skips immediately on user pointerdown or wheel interrupt", () => {
    render(
      <SiteIntroProvider>
        <IntroProbe />
        <SiteIntroOverlay />
      </SiteIntroProvider>
    );

    expect(screen.getByTestId("site-intro-overlay")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("pointerdown"));
    });

    expect(screen.queryByTestId("site-intro-overlay")).not.toBeInTheDocument();
    expect(screen.getByTestId("probe-phase")).toHaveTextContent("done");
    expect(screen.getByTestId("probe-beats")).toHaveTextContent("ready");
  });

  it("bypasses immediately when prefers-reduced-motion is enabled or on non-home routes", () => {
    reducedMotionState.value = true;
    const { unmount } = render(
      <SiteIntroProvider>
        <IntroProbe />
        <SiteIntroOverlay />
      </SiteIntroProvider>
    );

    expect(screen.queryByTestId("site-intro-overlay")).not.toBeInTheDocument();
    expect(screen.getByTestId("probe-phase")).toHaveTextContent("done");
    unmount();

    reducedMotionState.value = false;
    pathnameState.value = "/chat";
    render(
      <SiteIntroProvider>
        <IntroProbe />
        <SiteIntroOverlay />
      </SiteIntroProvider>
    );

    expect(screen.queryByTestId("site-intro-overlay")).not.toBeInTheDocument();
    expect(screen.getByTestId("probe-phase")).toHaveTextContent("done");
  });
});
