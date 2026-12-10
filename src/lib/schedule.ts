import type { Side } from "@/types/debate";

export const TOTAL_TURNS = 6;
export const ROUND_NAMES = ["Opening", "Rebuttal", "Final"] as const;

/** Turn order. First speaker alternates between rounds to reduce ordering bias: P C | C P | P C. */
export function slot(sequence: number): { round: number; speaker: Side } {
  const round = Math.floor(sequence / 2) + 1;
  const first: Side = round % 2 === 1 ? "pro" : "con";
  const second: Side = first === "pro" ? "con" : "pro";
  return { round, speaker: sequence % 2 === 0 ? first : second };
}
