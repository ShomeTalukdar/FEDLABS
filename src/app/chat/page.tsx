import type { Metadata } from "next";
import { Suspense } from "react";
import { StandaloneChatApp } from "@/components/product/StandaloneChatApp";

export const metadata: Metadata = {
  title: "Unify | FED Labs",
  description:
    "AI founder operating canvas inside FED Labs for cross-platform research, analytics, content drafting, and approval-gated publishing.",
};

function ChatLoadingShell() {
  return (
    <div
      className="flex h-screen items-center justify-center bg-[#050505] text-xs font-mono tracking-[0.12em] text-[#71717a] uppercase"
      aria-busy="true"
    >
      Loading Unify...
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<ChatLoadingShell />}>
      <StandaloneChatApp />
    </Suspense>
  );
}
