import { advance } from "@/lib/orchestrator";
import { getDebateRow, publicDebate } from "@/lib/repo";
import { identityHash } from "@/lib/session";
import { clientIp, fail, json, UUID_RE } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export const maxDuration = 300;

/** Owner-only: generate exactly the expected next step (turn 0-5, or 6 = judge). Idempotent. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return fail("Not found", 404);
  if (!rateLimit(`next:${clientIp(req)}`, 30, 60_000)) return fail("Too many requests. Slow down a little.", 429);
  const body = (await req.json().catch(() => null)) as { expected?: unknown } | null;
  const expected = body?.expected;
  if (typeof expected !== "number" || !Number.isInteger(expected) || expected < 0 || expected > 6) {
    return fail("Invalid expected turn.");
  }
  try {
    const viewer = await identityHash();
    const row = await getDebateRow(id);
    if (!row) return fail("Not found", 404);
    if (row.owner_hash !== viewer) return fail("Only the person who started this debate can advance it.", 403);
    const result = await advance(id, expected);
    const debate = await publicDebate(id, viewer);
    return json({ result: result.kind, debate }, result.kind === "busy" ? 409 : 200);
  } catch (e) {
    const debate = await publicDebate(id, await identityHash()).catch(() => null);
    return json({ error: e instanceof Error ? e.message : "Generation failed", debate }, 502);
  }
}
