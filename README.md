# DebateArena

**One question. Multiple minds. Better decisions.**

Enter a question. Two AI agents with cartoon personas take opposite sides and argue for three rounds (opening, rebuttal, final defense with concessions). A neutral AI judge scores both sides on five criteria. You record your stance before and after, and see how far you moved in percentage points. Every debate is saved in Supabase and can be replayed from a public link without calling the model again.

> AI-generated arguments and assessments. Not a verified fact check.

## Features
- Six real LLM turns per debate, separate role prompts, alternating first speaker per round
- Expressive SVG caricatures (neutral, angry, happy, agree, thinking) driven by the model's acting cue, with reduced-motion support
- Judge Bot: scores 0–10 for reasoning, evidence, rebuttal, consistency, clarity; winner computed server-side from averages (difference < 0.3 = tie)
- Private before/after stance with signed and absolute shift in percentage points
- Audience poll (one vote per anonymous visitor, real totals only), Explore page for public debates
- Persona choice: Innovator, Skeptic, Scientist, Economist, Philosopher, Ethicist, Pragmatist

## LLM routing
1. **Local Ollama** (`OLLAMA_MODEL`, default `qwen3:8b`) via its native `/api/chat` with `think:false` and JSON format.
2. If Ollama is unreachable, the model isn't installed, or a call fails, it falls back through **OpenRouter free models** in order (`OPENROUTER_MODELS`, comma-separated; a built-in list is used when unset).

Each provider gets one retry for malformed JSON; outputs are validated with Zod and clamped.

## Stack
Next.js 15 (App Router, TypeScript, Tailwind v4) · Supabase Postgres · Ollama / OpenRouter

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in values
# Supabase SQL editor: run supabase/migrations/0001_init.sql then 0002_grants.sql
ollama pull qwen3:8b         # optional; otherwise OpenRouter is used
npm run dev
```

## Security model
- All tables have RLS enabled with no anon/authenticated policies; only server routes (secret key) touch the database.
- Anonymous identity is a random id in an HttpOnly cookie; only its HMAC is stored.
- Only the creator can advance a debate. An atomic claim on `(id, current_turn, lock)` plus `unique(debate_id, sequence)` prevents duplicate turns.
- Stances are never included in public responses.
- Topic and transcript are treated as untrusted data in prompts.

## Data model
`debates`, `turns`, `verdicts`, `stances`, `votes` (see `supabase/migrations`).
