import "server-only";
import { db } from "@/lib/supabase/server";
import type { PublicDebate, Turn, Verdict, Winner } from "@/types/debate";

export interface DebateRow {
  id: string;
  owner_hash: string;
  topic: string;
  proposition: string;
  pro_persona: string;
  con_persona: string;
  status: string;
  current_turn: number;
  is_public: boolean;
  lock_until: string | null;
  last_error: string | null;
  created_at: string;
}

export async function getDebateRow(id: string): Promise<DebateRow | null> {
  const { data, error } = await db().from("debates").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`DB read failed: ${error.message}`);
  return data as DebateRow | null;
}

export async function getTurns(id: string): Promise<Turn[]> {
  const { data, error } = await db()
    .from("turns")
    .select("round,sequence,speaker,argument,concession,emotion,heat,model")
    .eq("debate_id", id)
    .order("sequence");
  if (error) throw new Error(`DB read failed: ${error.message}`);
  return (data ?? []) as Turn[];
}

export async function getVerdict(id: string): Promise<Verdict | null> {
  const { data, error } = await db()
    .from("verdicts")
    .select("score_pro,score_con,mean_pro,mean_con,winner,summary,strongest_pro,strongest_con,agreements,uncertainties,model")
    .eq("debate_id", id)
    .maybeSingle();
  if (error) throw new Error(`DB read failed: ${error.message}`);
  if (!data) return null;
  return { ...data, mean_pro: Number(data.mean_pro), mean_con: Number(data.mean_con) } as Verdict;
}

/** Public-safe projection. Owner and identity hashes never leave the server. */
export async function publicDebate(id: string, viewer: string): Promise<PublicDebate | null> {
  const row = await getDebateRow(id);
  if (!row) return null;
  const isOwner = row.owner_hash === viewer;
  if (!row.is_public && !isOwner) return null;
  const [turns, verdict, votesRes, stanceRes, myVoteRes] = await Promise.all([
    getTurns(id),
    getVerdict(id),
    db().from("votes").select("choice").eq("debate_id", id),
    db().from("stances").select("before_value,after_value").eq("debate_id", id).eq("identity_hash", viewer).maybeSingle(),
    db().from("votes").select("choice").eq("debate_id", id).eq("identity_hash", viewer).maybeSingle(),
  ]);
  const votes = { pro: 0, con: 0, tie: 0 };
  for (const v of (votesRes.data ?? []) as { choice: Winner }[]) votes[v.choice]++;
  return {
    id: row.id,
    topic: row.topic,
    proposition: row.proposition,
    pro_persona: row.pro_persona as PublicDebate["pro_persona"],
    con_persona: row.con_persona as PublicDebate["con_persona"],
    status: row.status as PublicDebate["status"],
    current_turn: row.current_turn,
    last_error: row.last_error,
    created_at: row.created_at,
    turns,
    verdict,
    votes,
    is_owner: isOwner,
    my_stance: stanceRes.data ? { before: stanceRes.data.before_value, after: stanceRes.data.after_value } : null,
    my_vote: (myVoteRes.data?.choice as Winner) ?? null,
  };
}
