"use client";

import { motion, useReducedMotion } from "framer-motion";
import { products } from "@/lib/content";
import { productIconMap } from "@/lib/product-icons";

const CALM_EASE = [0.22, 1, 0.36, 1] as const;

export function Products() {
  const prefersReducedMotion = useReducedMotion();
  const studioProjects = products.filter((p) => !p.featured);

  return (
    <section
      id="products"
      className="bg-transparent px-4 py-20 sm:px-6 sm:py-24 lg:px-8 lg:py-32"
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
          className="mb-12 max-w-2xl"
        >
          <p className="font-mono text-xs font-medium tracking-[0.12em] text-[#8b8b94] uppercase">
            Studio Index
          </p>
          <h2 className="mt-4 text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.12] tracking-[-0.03em] text-[#f5f5f4]">
            More from FED Labs
          </h2>
          <p className="mt-4 max-w-lg text-base leading-[1.7] text-[#a1a1aa]">
            Beyond Unify, FED Engineering is quietly building the next layer of
            founder tooling.
          </p>
        </motion.div>

        <div className="grid gap-6 sm:grid-cols-2 lg:gap-8">
          {studioProjects.map((product, index) => {
            const Icon = productIconMap[product.icon];

            return (
              <motion.article
                key={product.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                whileInView={
                  prefersReducedMotion ? undefined : { opacity: 1, y: 0 }
                }
                viewport={{ once: true, amount: 0.25 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.55,
                        delay: index * 0.08,
                        ease: CALM_EASE,
                      }
                }
                className="flex flex-col justify-between rounded-2xl border border-white/[0.06] bg-white/[0.025] p-8 transition-colors duration-200 hover:bg-white/[0.045] sm:p-10"
              >
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <Icon
                      weight="duotone"
                      size={24}
                      className="text-[#ff8a00]"
                      aria-hidden
                    />
                    <span className="font-mono text-xs text-[#8b8b94]">
                      In development
                    </span>
                  </div>

                  <h3 className="mt-7 text-xl font-semibold leading-[1.25] tracking-[-0.02em] text-[#f5f5f4] sm:text-2xl">
                    {product.name}
                  </h3>
                  <p className="mt-1.5 text-sm font-medium text-[#d4d4d8]">
                    {product.tagline}
                  </p>
                  <p className="mt-4 max-w-md text-[15px] leading-[1.7] text-[#a1a1aa]">
                    {product.description}
                  </p>
                </div>

                {product.highlights.length > 0 && (
                  <p className="mt-8 font-mono text-xs text-[#71717a]">
                    {product.highlights.join(" · ")}
                  </p>
                )}
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
