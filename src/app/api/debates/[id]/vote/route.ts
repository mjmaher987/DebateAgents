import { db } from "@/lib/supabase/server";
import { getDebateRow } from "@/lib/repo";
import { identityHash } from "@/lib/session";
import { clientIp, fail, json, UUID_RE } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

/** One ballot per debate per anonymous identity; re-voting changes the choice, never inflates totals. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return fail("Not found", 404);
  if (!rateLimit(`vote:${clientIp(req)}`, 20, 60_000)) return fail("Too many requests.", 429);
  const body = (await req.json().catch(() => null)) as { choice?: unknown } | null;
  const choice = body?.choice;
  if (choice !== "pro" && choice !== "con" && choice !== "tie") return fail("Invalid choice.");
  try {
    const viewer = await identityHash();
    const row = await getDebateRow(id);
    if (!row || !row.is_public) return fail("Not found", 404);
    if (row.status !== "completed") return fail("Voting opens when the debate is finished.");
    const { error } = await db()
      .from("votes")
      .upsert({ debate_id: id, identity_hash: viewer, choice, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    const { data } = await db().from("votes").select("choice").eq("debate_id", id);
    const votes = { pro: 0, con: 0, tie: 0 };
    for (const v of (data ?? []) as { choice: "pro" | "con" | "tie" }[]) votes[v.choice]++;
    return json({ votes, my_vote: choice });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "database error", 500);
  }
}
