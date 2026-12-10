import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Baloo_2, Inter } from "next/font/google";
import "./globals.css";

const display = Baloo_2({ variable: "--font-display", subsets: ["latin"], weight: ["600", "800"] });
const body = Inter({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "DebateArena | AI Agents Debate, You Decide",
  description:
    "Ask one question and watch two AI agents argue it out over three rounds, with a neutral AI judge. Track whether the debate changed your mind.",
};

export const viewport: Viewport = { themeColor: "#111827" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${display.variable} ${body.variable} font-sans antialiased`}>
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href="/" className="font-display text-2xl font-extrabold tracking-tight">
            <span className="text-blue">Debate</span>
            <span className="text-crimson">Arena</span>
          </Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/explore" className="rounded-full px-3 py-2 hover:bg-white/10">
              Explore
            </Link>
            <Link href="/" className="rounded-full bg-gold px-4 py-2 text-navy hover:brightness-110">
              New Debate
            </Link>
          </nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-8 text-center text-xs text-white/50">
          AI-generated arguments and assessments. Not a verified fact check. You decide.
        </footer>
      </body>
    </html>
  );
}
