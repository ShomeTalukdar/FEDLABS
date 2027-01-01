"use client";

import { UnifyApp } from "@/components/product/UnifyApp";

export function UnifyProductDemo({ className = "" }: { className?: string }) {
  return <UnifyApp embedded className={className} />;
}
