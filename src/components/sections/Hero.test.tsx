import { act, render, screen } from "@testing-library/react";
import type React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>(
    "framer-motion"
  );
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
  };
});

import { Hero } from "./Hero";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(document, "hidden", {
    configurable: true,
    value: false,
  });
});

describe("Hero", () => {
  it("renders the restored FED Labs monument with smoked-glass Try Unify CTA, starts on Create., and cycles verbs every 2350ms", () => {
    render(<Hero />);

    expect(screen.getByText("FED Labs")).toBeInTheDocument();
    expect(screen.getByText("Engineering for founders.")).toBeInTheDocument();
    expect(screen.getByText("Create.")).toBeInTheDocument();
    expect(
      screen.getByText(
        /We design and ship software for founders — marketing automation, team tooling, and the infrastructure to grow faster\./i
      )
    ).toBeInTheDocument();

    const tryUnify = screen.getByRole("link", { name: /Try Unify/i });
    expect(tryUnify).toHaveAttribute("href", "/chat");
    expect(tryUnify.className).toContain("bg-[#09090b]/40");
    expect(tryUnify.className).not.toContain("bg-[#f5f5f4]");

    const explore = screen.getByRole("link", { name: /Explore platform/i });
    expect(explore).toHaveAttribute("href", "#unify");

    // Advance past the 2350ms hold cadence to trigger the next verb.
    act(() => {
      vi.advanceTimersByTime(2350);
    });
    expect(screen.getByText("Build.")).toBeInTheDocument();

    // Pausing when document becomes hidden stops advancing.
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByText("Build.")).toBeInTheDocument();
  });
});
