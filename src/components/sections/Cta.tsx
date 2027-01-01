"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleNotch,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { siteConfig } from "@/lib/content";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type WaitlistStatus = "idle" | "submitting" | "confirmed";

export function Cta() {
  const prefersReducedMotion = useReducedMotion();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<WaitlistStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [confirmedEmail, setConfirmedEmail] = useState("");
  const [confirmationNote, setConfirmationNote] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = email.trim().toLowerCase();

    if (!trimmed) {
      setError("Please enter your email address.");
      return;
    }

    if (!EMAIL_PATTERN.test(trimmed)) {
      setError("Please enter a valid work or founder email address.");
      return;
    }

    setStatus("submitting");
    setError(null);

    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          source: "homepage-waitlist",
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        setStatus("idle");
        setError(
          typeof data.error === "string"
            ? data.error
            : "Could not subscribe right now. Please try again."
        );
        return;
      }

      setConfirmedEmail(data.email || trimmed);
      setConfirmationNote(
        typeof data.message === "string"
          ? data.message
          : "You're on the list for studio updates."
      );
      setStatus("confirmed");
      setEmail("");
    } catch {
      setStatus("idle");
      setError(
        "Unable to reach the waitlist service right now. Please try again in a moment."
      );
    }
  };

  return (
    <section
      id="waitlist"
      className="relative flex items-center justify-center overflow-hidden bg-transparent px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-28"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { duration: 0.55, ease: CALM_EASE }
        }
        className="mx-auto w-full max-w-2xl text-center"
      >
        <h2 className="font-display text-[clamp(2.25rem,4.5vw,3.5rem)] font-semibold leading-[1.06] tracking-[-0.035em] text-[#f5f5f4]">
          Get started with{" "}
          <span className="text-[#ff8a00]">Unify</span>
        </h2>

        <p className="mx-auto mt-5 max-w-md text-base leading-[1.7] text-[#a1a1aa]">
          Open the workspace immediately — draft campaigns in chat, connect
          channels, and keep your team aligned.
        </p>

        <div className="mt-7 flex justify-center">
          <Link
            href="/chat"
            className="group inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#ff6200] px-7 py-3 text-sm font-semibold text-[#09090b] transition-all duration-200 hover:bg-[#ff781f] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050505]"
          >
            <span>Launch Unify</span>
            <ArrowRight
              weight="bold"
              size={16}
              className="transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden
            />
          </Link>
        </div>

        {/* Low-profile inline studio updates capture */}
        <div className="mx-auto mt-8 max-w-md">
          <AnimatePresence mode="wait">
            {status === "confirmed" ? (
              <motion.div
                key="waitlist-confirmed"
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.25, ease: CALM_EASE }
                }
                role="status"
                aria-live="polite"
                className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-[#00a888]/30 bg-white/[0.03] px-4 py-3.5 text-left sm:flex-row"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00a888]/20 text-[#2dd4b6]">
                    <Check weight="bold" size={13} aria-hidden />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[#f5f5f4]">
                      {confirmationNote}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[#a1a1aa]">
                      {confirmedEmail}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStatus("idle");
                    setError(null);
                  }}
                  className="min-h-[36px] shrink-0 text-xs font-medium text-[#a1a1aa] transition-colors hover:text-[#f5f5f4]"
                >
                  Add another
                </button>
              </motion.div>
            ) : (
              <motion.form
                key="waitlist-form"
                noValidate
                onSubmit={handleSubmit}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.22, ease: CALM_EASE }
                }
                aria-label="Studio updates waitlist signup"
              >
                <div
                  className={`flex flex-col gap-2 rounded-2xl border bg-white/[0.03] p-1.5 backdrop-blur-sm transition-colors duration-200 sm:flex-row sm:items-center sm:rounded-full ${
                    error
                      ? "border-rose-500/50 focus-within:border-rose-400"
                      : "border-white/[0.08] focus-within:border-white/[0.2]"
                  }`}
                >
                  <label htmlFor="waitlist-email" className="sr-only">
                    Work or founder email address
                  </label>
                  <input
                    id="waitlist-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="founder@startup.com"
                    value={email}
                    disabled={status === "submitting"}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? "waitlist-error" : undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) {
                        setError(null);
                      }
                    }}
                    className="min-h-[44px] flex-1 bg-transparent px-4 py-2 text-sm text-[#f5f5f4] placeholder:text-[#71717a] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={status === "submitting"}
                    className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-white/[0.1] px-5 py-2 text-xs font-semibold text-[#f5f5f4] transition-colors duration-150 hover:bg-white/[0.16] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:rounded-full"
                  >
                    {status === "submitting" ? (
                      <>
                        <CircleNotch
                          size={14}
                          weight="bold"
                          className="animate-spin"
                          aria-hidden
                        />
                        <span>Joining...</span>
                      </>
                    ) : (
                      <span>Notify me</span>
                    )}
                  </button>
                </div>

                {error && (
                  <div
                    id="waitlist-error"
                    role="alert"
                    className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-rose-300"
                  >
                    <WarningCircle
                      size={14}
                      weight="fill"
                      className="shrink-0"
                      aria-hidden
                    />
                    <span>{error}</span>
                  </div>
                )}
              </motion.form>
            )}
          </AnimatePresence>

          <div className="mt-5 flex flex-wrap items-center justify-center text-xs">
            <a
              href={siteConfig.fedMainUrl}
              className="group inline-flex min-h-[44px] items-center gap-1 font-medium text-[#f5f5f4] [text-shadow:0_1px_12px_rgba(0,0,0,0.75)] transition-colors hover:text-white sm:min-h-0"
            >
              <span>FED Society</span>
              <ArrowUpRight
                weight="bold"
                size={12}
                className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden
              />
            </a>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
