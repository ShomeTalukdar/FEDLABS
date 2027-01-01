import Link from "next/link";
import { ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { BrandMark } from "@/components/layout/BrandMark";
import {
  footerExploreLinks,
  siteConfig,
  socialLinks,
} from "@/lib/content";

const footerProductLinks = [
  { label: "Unify Chat", href: "/chat" },
  { label: "Workspace", href: "/dashboard" },
  { label: "Approval Studio", href: "/approvals" },
  { label: "Analytics", href: "/dashboard/analytics" },
];

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer
      id="contact"
      className="relative z-10 border-t border-white/[0.06] bg-gradient-to-b from-[#09090b]/75 via-[#060608]/95 to-[#050505]"
    >
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_2fr] lg:gap-16">
          <div className="flex flex-col gap-5">
            <BrandMark logoSize={36} />
            <p className="max-w-xs text-sm leading-[1.65] text-[#8b8b94]">
              The product studio of FED Society — building calm, practical
              software for founders.
            </p>
            <a
              href={siteConfig.fedMainUrl}
              className="group inline-flex min-h-[44px] w-fit items-center gap-1 text-sm font-medium text-[#d4d4d8] transition-colors hover:text-[#f5f5f4] sm:min-h-0"
            >
              <span>FED Society</span>
              <ArrowUpRight
                weight="bold"
                size={14}
                className="text-[#ff8a00] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden
              />
            </a>
          </div>

          <div className="grid gap-10 sm:grid-cols-3 sm:gap-8">
            <div>
              <h4 className="mb-4 text-xs font-medium text-[#71717a]">
                FED Labs
              </h4>
              <ul className="flex flex-col gap-1">
                {footerExploreLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="inline-flex min-h-[44px] items-center text-sm text-[#a1a1aa] transition-colors hover:text-[#f5f5f4] sm:min-h-0 sm:py-1"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-xs font-medium text-[#71717a]">
                Product
              </h4>
              <ul className="flex flex-col gap-1">
                {footerProductLinks.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="inline-flex min-h-[44px] items-center text-sm text-[#a1a1aa] transition-colors hover:text-[#f5f5f4] sm:min-h-0 sm:py-1"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-xs font-medium text-[#71717a]">
                Community
              </h4>
              <ul className="flex flex-col gap-1">
                {socialLinks.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center text-sm text-[#a1a1aa] transition-colors hover:text-[#f5f5f4] sm:min-h-0 sm:py-1"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-white/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#71717a]">
            © {year} FED Society · Built by FED Engineering
          </p>
          <p className="font-mono text-[11px] tracking-[0.08em] text-[#71717a]">
            FED Labs
          </p>
        </div>
      </div>
    </footer>
  );
}
