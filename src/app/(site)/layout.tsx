import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { SiteIntroProvider } from "@/components/layout/SiteIntroContext";
import { SiteIntroOverlay } from "@/components/layout/SiteIntroOverlay";
import { SmoothScroll } from "@/components/layout/SmoothScroll";
import { LiquidEmberBackground } from "@/components/ui/LiquidEmberBackground";

export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <SmoothScroll>
      <SiteIntroProvider>
        <div className="relative flex min-h-full flex-1 flex-col bg-[#050505]">
          <LiquidEmberBackground mode="ambient-page" />
          <Header />
          <main className="relative z-10 flex-1">{children}</main>
          <Footer />
          <SiteIntroOverlay />
        </div>
      </SiteIntroProvider>
    </SmoothScroll>
  );
}
