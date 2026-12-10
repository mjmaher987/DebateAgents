import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DebateView } from "@/components/DebateView";
import { publicDebate } from "@/lib/repo";
import { identityHash } from "@/lib/session";
import { UUID_RE } from "@/lib/http";

export const dynamic = "force-dynamic";

async function load(id: string) {
  if (!UUID_RE.test(id)) return null;
  // Read-only: avoid setting cookies during render; identity is created on first API call.
  return publicDebate(id, await identityHash().catch(() => ""));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = await load(id).catch(() => null);
  if (!d) return { title: "Debate not found | DebateArena" };
  return {
    title: `${d.proposition} | DebateArena`,
    description: `Two AI agents debate: "${d.proposition}". Watch the rounds and the AI judge's verdict, then decide for yourself.`,
  };
}

export default async function DebatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await load(id);
  if (!d) notFound();
  return <DebateView initial={d} />;
}
