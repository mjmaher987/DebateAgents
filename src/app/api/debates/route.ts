import { db } from "@/lib/supabase/server";
import { identityHash } from "@/lib/session";
import { CreateDebateInput } from "@/lib/ai/validation";
import { clientIp, fail, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";
import { validStance } from "@/lib/scoring";

export async function POST(req: Request) {
  if (!rateLimit(`create:${clientIp(req)}`, 5, 60_000)) return fail("Too many debates started. Try again in a minute.", 429);
  const body = await req.json().catch(() => null);
  const parsed = CreateDebateInput.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid input");
  const { topic, proposition, proPersona, conPersona, isPublic } = parsed.data;
  if (proPersona === conPersona) return fail("Choose two different personas.");
  const before = (body as { before?: unknown })?.before;
  if (before != null && !validStance(before)) return fail("Stance must be an integer from 0 to 100.");

  try {
    const owner = await identityHash();
    const { data, error } = await db()
      .from("debates")
      .insert({
        owner_hash: owner,
        topic,
        proposition: proposition || topic,
        pro_persona: proPersona,
        con_persona: conPersona,
        is_public: isPublic,
        status: "running",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    if (before != null) {
      const { error: sErr } = await db()
        .from("stances")
        .upsert({ debate_id: data.id, identity_hash: owner, before_value: before, updated_at: new Date().toISOString() });
      if (sErr) throw new Error(sErr.message);
    }
    return json({ id: data.id }, 201);
  } catch (e) {
    return fail(`Could not save the debate: ${e instanceof Error ? e.message : "database error"}`, 500);
  }
}

/** List recent public debates (explore page). */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  try {
    let query = db()
      .from("debates")
      .select("id,topic,proposition,pro_persona,con_persona,status,created_at")
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(30);
    if (q) query = query.ilike("proposition", `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return json({ debates: data ?? [] });
  } catch (e) {
    return fail(`Could not load debates: ${e instanceof Error ? e.message : "database error"}`, 500);
  }
}
