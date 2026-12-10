import { CRITERIA, type Scores, type Winner } from "@/types/debate";

export const TIE_MARGIN = 0.3;

export function mean(s: Scores): number {
  const m = CRITERIA.reduce((a, k) => a + s[k], 0) / CRITERIA.length;
  return Math.round(m * 100) / 100;
}

/** Winner computed server-side from mean scores; a difference below TIE_MARGIN is a tie. */
export function winnerOf(pro: Scores, con: Scores): { mean_pro: number; mean_con: number; winner: Winner } {
  const mean_pro = mean(pro);
  const mean_con = mean(con);
  const diff = mean_pro - mean_con;
  const winner: Winner = Math.abs(diff) < TIE_MARGIN ? "tie" : diff > 0 ? "pro" : "con";
  return { mean_pro, mean_con, winner };
}

/** Opinion shift in percentage points. Returns null if either value is missing. */
export function stanceShift(before: number | null, after: number | null): { signed: number; absolute: number } | null {
  if (before == null || after == null) return null;
  const signed = after - before;
  return { signed, absolute: Math.abs(signed) };
}

export function validStance(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 100;
}
