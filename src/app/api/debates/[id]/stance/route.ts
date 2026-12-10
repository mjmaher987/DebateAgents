import { db } from "@/lib/supabase/server";
import { getDebateRow } from "@/lib/repo";
import { identityHash } from "@/lib/session";
import { fail, json, UUID_RE } from "@/lib/http";
import { stanceShift, validStance } from "@/lib/scoring";

/** Store the caller's own before/after stance. Private: never included in public projections. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return fail("Not found", 404);
  const body = (await req.json().catch(() => null)) as { before?: unknown; after?: unknown } | null;
  if (!body) return fail("Invalid body");
  const patch: Record<string, number> = {};
  for (const k of ["before", "after"] as const) {
    if (body[k] === undefined) continue;
    if (!validStance(body[k])) return fail("Stance must be an integer from 0 to 100.");
    patch[`${k}_value`] = body[k] as number;
  }
  if (!Object.keys(patch).length) return fail("Nothing to save.");
  try {
    const viewer = await identityHash();
    const row = await getDebateRow(id);
    if (!row || (!row.is_public && row.owner_hash !== viewer)) return fail("Not found", 404);
    const { data, error } = await db()
      .from("stances")
      .upsert({ debate_id: id, identity_hash: viewer, ...patch, updated_at: new Date().toISOString() })
      .select("before_value,after_value")
      .single();
    if (error) throw new Error(error.message);
    return json({ before: data.before_value, after: data.after_value, shift: stanceShift(data.before_value, data.after_value) });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "database error", 500);
  }
}
