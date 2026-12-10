import { z } from "zod";
import { CRITERIA, EMOTIONS } from "@/types/debate";

/** Accepts numbers or strings like "8", "8/10", "7.5 out of 10"; clamps to [lo, hi]. */
const clampInt = (lo: number, hi: number) =>
  z
    .union([z.number(), z.string()])
    .transform((v, ctx) => {
      const n = typeof v === "number" ? v : Number(String(v).match(/-?\d+(\.\d+)?/)?.[0]);
      if (!Number.isFinite(n)) {
        ctx.addIssue({ code: "custom", message: `not a number: ${String(v).slice(0, 20)}` });
        return z.NEVER;
      }
      return Math.min(hi, Math.max(lo, Math.round(n)));
    });

/** Models often write "None"/"N/A" instead of null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((s) => (!s || /^(none|null|n\/a|na|-|no concession\.?)$/i.test(s) ? null : s))
    .catch(null);

const text = (max: number) => z.string().trim().min(1).transform((s) => (s.length > max ? s.slice(0, max).trimEnd() + "…" : s));

export const TurnOutput = z.object({
  argument: text(900),
  emotion: z
    .string()
    .transform((e) => e.toLowerCase().trim())
    .transform((e) => ((EMOTIONS as readonly string[]).includes(e) ? (e as (typeof EMOTIONS)[number]) : "neutral"))
    .catch("neutral"),
  heat: clampInt(0, 100).optional().catch(undefined),
  concession: optionalText(400),
});

const Score = clampInt(0, 10);
/** Tolerate small key typos from local models ("rebut,", "Evidence Quality") by matching on prefix. */
function normalizeScoreKeys(v: unknown): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    const key = k.toLowerCase().replace(/[^a-z]/g, "");
    const hit = CRITERIA.find((c) => key.startsWith(c.slice(0, 5)));
    if (hit && !(hit in out)) out[hit] = val;
  }
  return out;
}
const ScoreSet = z.preprocess(
  normalizeScoreKeys,
  z.object({ reasoning: Score, evidence: Score, rebuttal: Score, consistency: Score, clarity: Score }),
);

export const JudgeOutput = z.object({
  scores: z.object({ pro: ScoreSet, con: ScoreSet }),
  summary: text(1200),
  strongestPro: optionalText(500),
  strongestCon: optionalText(500),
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
