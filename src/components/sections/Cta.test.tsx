// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Cta } from "./Cta";

vi.mock("framer-motion", async () => {
  const actual = await vi.importActual<typeof import("framer-motion")>("framer-motion");
  return {
    ...actual,
    useReducedMotion: () => true,
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Cta launch band & studio updates form (reduced-motion safe)", () => {
  it("links primary Launch Unify CTA directly to /chat", () => {
    render(<Cta />);
    const launchLink = screen.getByRole("link", { name: /launch unify/i });
    expect(launchLink.getAttribute("href")).toBe("/chat");
  });

  it("shows an inline validation alert for invalid emails without calling fetch", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<Cta />);

    const input = screen.getByLabelText(/work or founder email address/i);
    fireEvent.change(input, { target: { value: "invalid-email" } });
    fireEvent.submit(input.closest("form")!);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/valid work or founder email/i);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("submits valid emails to /api/waitlist, renders confirmed state, and resets cleanly", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          email: "founder@fedlabs.dev",
          alreadyJoined: false,
          message: "You're on the Unify early-access waitlist. We'll reach out soon.",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<Cta />);

    const input = screen.getByLabelText(/work or founder email address/i);
    fireEvent.change(input, { target: { value: "Founder@FedLabs.dev" } });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/early-access waitlist/i);
    });
    expect(screen.getByText("founder@fedlabs.dev")).toBeTruthy();
    expect(fetchSpy).toHaveBeenCalledWith(
      "/api/waitlist",
      expect.objectContaining({ method: "POST" })
    );

    fireEvent.click(screen.getByRole("button", { name: /add another/i }));
    expect(await screen.findByLabelText(/work or founder email address/i)).toBeTruthy();
  });

  it("points FED Society link to https://www.fedkiit.com/", () => {
    render(<Cta />);
    const link = screen.getByRole("link", { name: /fed society/i });
    expect(link.getAttribute("href")).toBe("https://www.fedkiit.com/");
  });
});
