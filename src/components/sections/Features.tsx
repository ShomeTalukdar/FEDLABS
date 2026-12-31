"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "framer-motion";
import { features, flagshipProduct } from "@/lib/content";
import { featureIconMap } from "@/lib/feature-icons";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;

type CapabilityDestination = {
  href: string;
  actionLabel: string;
};

function resolveCapabilityDestination(
  featureId: string,
  defaultWorkspaceId: string | null
): CapabilityDestination {
  switch (featureId) {
    case "unified-ui":
      return { href: "/chat", actionLabel: "Open Unify Chat" };
    case "reddit":
      return {
        href: "/dashboard/connections#reddit-workspace-title",
        actionLabel: "Open Reddit workspace",
      };
    case "x":
      return { href: "/dashboard/connections", actionLabel: "Configure X" };
    case "team":
      return {
        href: defaultWorkspaceId
          ? `/dashboard/${defaultWorkspaceId}/team`
          : "/dashboard",
        actionLabel: "Manage team",
      };
    case "connect":
      return {
        href: "/dashboard/connections",
        actionLabel: "Manage connectors",
      };
    case "schedule":
      return {
        href: defaultWorkspaceId
          ? `/dashboard/${defaultWorkspaceId}/calendar`
          : "/dashboard",
        actionLabel: "Open calendar",
      };
    case "approval":
      return { href: "/approvals", actionLabel: "Open approval studio" };
    case "analytics":
      return { href: "/dashboard/analytics", actionLabel: "View analytics" };
    default:
      return { href: "/chat", actionLabel: "Open" };
  }
}

export function Features() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [defaultWorkspaceId, setDefaultWorkspaceId] = useState<string | null>(
    null
  );

  useEffect(() => {
    let cancelled = false;
    fetch("/api/user/workspaces", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.workspaces && data.workspaces.length > 0) {
          setDefaultWorkspaceId(data.workspaces[0].id);
        }
      })
      .catch(() => {
        // Fallback routes cleanly to /dashboard
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      id="capabilities"
      className="bg-transparent px-4 pt-20 pb-14 sm:px-6 sm:pt-24 sm:pb-16 lg:px-8 lg:pt-32 lg:pb-20"
    >
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
          whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.55, ease: CALM_EASE }
          }
          className="mb-14 max-w-2xl lg:mb-16"
        >
          <p className="font-mono text-xs font-medium tracking-[0.12em] text-[#8b8b94] uppercase">
            {flagshipProduct.name} Capabilities
          </p>
          <h2 className="mt-4 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#f5f5f4]">
            Everything needed for
            <span className="block text-[#ff8a00]">
              calm marketing execution
            </span>
          </h2>
          <p className="mt-4 max-w-xl text-base leading-[1.7] text-[#a1a1aa]">
            Jump directly into any part of the workspace — from drafting in chat
            to channel connections, approvals, scheduling, and analytics.
          </p>
        </motion.div>

        <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => {
            const Icon = featureIconMap[feature.icon];
            const destination = resolveCapabilityDestination(
              feature.id,
              defaultWorkspaceId
            );

            return (
              <motion.div
                key={feature.id}
                className="flex"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                whileInView={
                  prefersReducedMotion ? undefined : { opacity: 1, y: 0 }
                }
                viewport={{ once: true, amount: 0.2 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.55,
                        delay: (index % 4) * 0.06,
                        ease: CALM_EASE,
                      }
                }
              >
                <Link
                  href={destination.href}
                  className="group -mx-3 flex min-h-[44px] flex-1 flex-col rounded-2xl p-3 transition-colors duration-200 hover:bg-white/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6200] sm:-mx-4 sm:p-4"
                >
                  <Icon
                    weight="duotone"
                    size={22}
                    className="shrink-0 text-[#ff8a00]"
                    aria-hidden
                  />

                  <h3 className="mt-4 shrink-0 text-base font-semibold leading-[1.3] tracking-[-0.015em] text-[#f5f5f4]">
                    {feature.title}
                  </h3>

                  <p className="mt-2 flex-1 text-sm leading-[1.65] text-[#a1a1aa]">
                    {feature.teaser}
                  </p>

                  <span className="mt-4 inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-[#8b8b94] transition-colors duration-200 group-hover:text-[#f5f5f4] group-focus-visible:text-[#f5f5f4]">
                    <span>{destination.actionLabel}</span>
                    <ArrowRight
                      weight="bold"
                      size={12}
                      className="shrink-0 text-[#ff8a00] transition-transform duration-200 group-hover:translate-x-1 group-focus-visible:translate-x-1"
                      aria-hidden
                    />
                  </span>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
