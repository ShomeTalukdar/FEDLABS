import type { Metadata } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

const geist = Geist({
  variable: "--font-sans-face",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-display-face",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "FED Labs | Unify - AI Marketing Agents for Founders",
  description:
    "FED Labs by FED Society engineering. Flagship product Unify: connect Reddit, X, and your team in one minimal workspace to run AI marketing agents.",
  openGraph: {
    title: "FED Labs | Unify - AI Marketing Agents for Founders",
    description:
      "Connect social channels and your team in one workspace. AI agents that automate marketing on Reddit, X, and more.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${spaceGrotesk.variable} h-full`}
    >
      <body className="flex min-h-full flex-col bg-page-bg text-text-primary font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
