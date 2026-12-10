import "server-only";
import { db } from "@/lib/supabase/server";
import { generateJson } from "@/lib/ai/provider";
import { JudgeOutput, TurnOutput } from "@/lib/ai/validation";
import { judgePrompt, turnPrompt } from "@/lib/ai/prompts";
import { slot, TOTAL_TURNS } from "@/lib/schedule";
import { winnerOf } from "@/lib/scoring";
import { getDebateRow, getTurns, type DebateRow } from "@/lib/repo";
import type { Persona } from "@/types/debate";

const LOCK_MS = 150_000;

export type AdvanceResult =
  | { kind: "turn"; sequence: number }
  | { kind: "verdict" }
  | { kind: "busy" }
  | { kind: "done" }
  | { kind: "stale" };

/**
 * Atomically claim the debate for one generation step. Only succeeds if current_turn matches the
 * caller's expectation and no unexpired lock exists, so repeated/concurrent requests cannot duplicate turns.
 */
async function claim(row: DebateRow, expected: number): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("debates")
    .update({ lock_until: new Date(Date.now() + LOCK_MS).toISOString(), updated_at: now })
    .eq("id", row.id)
    .eq("current_turn", expected)
    .in("status", ["running", "judging", "failed"])
    .or(`lock_until.is.null,lock_until.lt.${now}`)
    .select("id");
  if (error) throw new Error(`DB claim failed: ${error.message}`);
  return (data?.length ?? 0) === 1;
}

async function release(id: string, patch: Record<string, unknown>) {
  const { error } = await db()
    .from("debates")
    .update({ ...patch, lock_until: null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(`DB update failed: ${error.message}`);
}

export async function advance(id: string, expected: number): Promise<AdvanceResult> {
  const row = await getDebateRow(id);
  if (!row) throw new Error("Debate not found");
  if (row.status === "completed") return { kind: "done" };
  if (row.current_turn !== expected) return { kind: "stale" };
  if (!(await claim(row, expected))) return { kind: "busy" };

  try {
    const turns = await getTurns(id);
    if (expected < TOTAL_TURNS) {
      const { round, speaker } = slot(expected);
      const persona = (speaker === "pro" ? row.pro_persona : row.con_persona) as Persona;
      const p = turnPrompt({ proposition: row.proposition, side: speaker, persona, round, turns });
      const { data, model } = await generateJson({ ...p, schema: TurnOutput, maxTokens: 400 });
      const { error } = await db().from("turns").insert({
        debate_id: id,
        round,
        sequence: expected,
        speaker,
        argument: data.argument,
        concession: data.concession ?? null,
        emotion: data.emotion,
        heat: data.heat ?? null,
        model,
      });
      // 23505 = unique violation: the turn already exists, so just move the pointer forward.
      if (error && error.code !== "23505") throw new Error(`DB insert failed: ${error.message}`);
      const next = expected + 1;
      await release(id, { current_turn: next, status: next === TOTAL_TURNS ? "judging" : "running", last_error: null });
      return { kind: "turn", sequence: expected };
    }

    const p = judgePrompt({ proposition: row.proposition, turns });
    const { data, model } = await generateJson({ ...p, schema: JudgeOutput, maxTokens: 900, temperature: 0.2 });
    const w = winnerOf(data.scores.pro, data.scores.con);
    const { error } = await db().from("verdicts").upsert({
      debate_id: id,
      score_pro: data.scores.pro,
      score_con: data.scores.con,
      mean_pro: w.mean_pro,
      mean_con: w.mean_con,
      winner: w.winner,
      summary: data.summary,
      strongest_pro: data.strongestPro ?? null,
      strongest_con: data.strongestCon ?? null,
      agreements: data.agreements,
      uncertainties: data.uncertainties,
      model,
    });
    if (error) throw new Error(`DB insert failed: ${error.message}`);
    await release(id, { status: "completed", last_error: null });
    return { kind: "verdict" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Keep prior turns, release the lock and mark failed so the owner can retry the same step.
    await release(id, { status: "failed", last_error: msg.slice(0, 500) }).catch(() => {});
    throw e;
  }
}
