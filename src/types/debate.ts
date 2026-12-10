export const EMOTIONS = ["neutral", "angry", "happy", "agree", "thinking", "surprised"] as const;
export type Emotion = (typeof EMOTIONS)[number];
export type Side = "pro" | "con";
export type Winner = Side | "tie";

export const PERSONAS = ["Innovator", "Skeptic", "Scientist", "Economist", "Philosopher", "Ethicist", "Pragmatist"] as const;
export type Persona = (typeof PERSONAS)[number];

export const CRITERIA = ["reasoning", "evidence", "rebuttal", "consistency", "clarity"] as const;
export type Criterion = (typeof CRITERIA)[number];
export type Scores = Record<Criterion, number>;

export interface Turn {
  round: number;
  sequence: number;
  speaker: Side;
  argument: string;
  concession: string | null;
  emotion: Emotion;
  heat: number | null;
  model: string | null;
}

export interface Verdict {
  score_pro: Scores;
  score_con: Scores;
  mean_pro: number;
  mean_con: number;
  winner: Winner;
  summary: string;
  strongest_pro: string | null;
  strongest_con: string | null;
  agreements: string[];
  uncertainties: string[];
  model: string | null;
}

export type DebateStatus = "pending" | "running" | "judging" | "completed" | "failed";

/** Public-safe projection: never includes owner/identity hashes or stances. */
export interface PublicDebate {
  id: string;
  topic: string;
  proposition: string;
  pro_persona: Persona;
  con_persona: Persona;
  status: DebateStatus;
  current_turn: number;
  last_error: string | null;
  created_at: string;
  turns: Turn[];
  verdict: Verdict | null;
  votes: { pro: number; con: number; tie: number };
  is_owner: boolean;
  my_stance: { before: number | null; after: number | null } | null;
  my_vote: Winner | null;
}
