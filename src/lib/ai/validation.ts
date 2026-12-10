import { z } from "zod";
import { EMOTIONS } from "@/types/debate";

const clampInt = (lo: number, hi: number) =>
  z.coerce.number().transform((n) => Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo))));

const text = (max: number) => z.string().trim().min(1).transform((s) => (s.length > max ? s.slice(0, max).trimEnd() + "…" : s));

export const TurnOutput = z.object({
  argument: text(900),
  emotion: z
    .string()
    .transform((e) => e.toLowerCase().trim())
    .transform((e) => ((EMOTIONS as readonly string[]).includes(e) ? (e as (typeof EMOTIONS)[number]) : "neutral"))
    .catch("neutral"),
  heat: clampInt(0, 100).optional().catch(undefined),
  concession: z.string().trim().max(400).nullish().catch(null),
});

const Score = clampInt(0, 10);
const ScoreSet = z.object({ reasoning: Score, evidence: Score, rebuttal: Score, consistency: Score, clarity: Score });

export const JudgeOutput = z.object({
  scores: z.object({ pro: ScoreSet, con: ScoreSet }),
  summary: text(1200),
  strongestPro: z.string().trim().max(500).nullish().catch(null),
  strongestCon: z.string().trim().max(500).nullish().catch(null),
  agreements: z.array(z.string().trim().max(300)).max(5).catch([]),
  uncertainties: z.array(z.string().trim().max(300)).max(5).catch([]),
});

export const FramingOutput = z.object({
  proposition: z.string().trim().min(3).max(400),
});

export const CreateDebateInput = z.object({
  topic: z.string().trim().min(3, "Topic must be at least 3 characters.").max(300, "Topic must be at most 300 characters."),
  proposition: z.string().trim().min(3).max(400).optional(),
  proPersona: z.enum(["Innovator", "Skeptic", "Scientist", "Economist", "Philosopher", "Ethicist", "Pragmatist"]).default("Innovator"),
  conPersona: z.enum(["Innovator", "Skeptic", "Scientist", "Economist", "Philosopher", "Ethicist", "Pragmatist"]).default("Skeptic"),
  isPublic: z.boolean().default(true),
});
