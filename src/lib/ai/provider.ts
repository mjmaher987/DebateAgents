import "server-only";
import OpenAI from "openai";
import type { z } from "zod";

/**
 * LLM routing: local Ollama first (OpenAI-compatible /v1 endpoint), then each OpenRouter
 * free model in order. Any failure (unreachable, timeout, HTTP error, malformed JSON,
 * schema mismatch) moves to the next provider.
 */

// Order verified 2026-12-10: models that answered with reasoning disabled first; gemma variants were
// rate-limited upstream at the time; muse-ember requires reasoning so it is a last resort.
const DEFAULT_OPENROUTER_MODELS = [
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "meta/muse-ember-1.1:free",
];

/** Malformed/empty model output: worth one retry on the same provider. */
class SchemaError extends Error {}

interface Target {
  name: string; // e.g. "ollama:qwen3:8b"
  client: OpenAI | null; // null = local Ollama via its native /api/chat
  baseUrl?: string;
  model: string;
  timeoutMs: number;
  local: boolean;
}

interface CallOpts {
  system: string;
  user: string;
  maxTokens: number;
  temperature: number;
}

/**
 * Ollama's native API is used instead of its OpenAI-compatible /v1 endpoint because only the native
 * API reliably honors think:false for Qwen3; through /v1 the model can spend the whole token budget
 * on a reasoning trace and return empty content.
 */
async function callOllama(t: Target, o: CallOpts): Promise<string> {
  const res = await fetch(`${t.baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(t.timeoutMs),
    body: JSON.stringify({
      model: t.model,
      stream: false,
      think: false,
      format: "json",
      options: { temperature: o.temperature, num_predict: o.maxTokens },
      messages: [
        { role: "system", content: o.system },
        { role: "user", content: o.user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 120)}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return data.message?.content ?? "";
}

/**
 * OpenRouter: ask for reasoning to be disabled so free reasoning models don't burn the token budget
 * and return null content. Some endpoints make reasoning mandatory (HTTP 400); then retry with low
 * effort, the reasoning excluded from the reply, and a larger budget.
 */
async function callOpenAI(t: Target, o: CallOpts): Promise<string> {
  const create = (reasoning: Record<string, unknown>, maxTokens: number) =>
    t.client!.chat.completions.create(
      {
        model: t.model,
        temperature: o.temperature,
        max_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: o.system },
          { role: "user", content: o.user },
        ],
        // OpenRouter-specific field, not in the OpenAI types.
        ...({ reasoning } as object),
      },
      { timeout: t.timeoutMs },
    );
  let res;
  try {
    res = await create({ enabled: false }, o.maxTokens);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (!/reasoning/i.test(msg)) throw e;
    res = await create({ effort: "low", exclude: true }, o.maxTokens * 3);
  }
  const content = res.choices[0]?.message?.content;
  if (!content) throw new SchemaError(`empty content (finish_reason=${res.choices[0]?.finish_reason ?? "?"})`);
  return content;
}

let ollamaUp: { ok: boolean; at: number } | null = null;

async function ollamaAvailable(base: string, model: string): Promise<boolean> {
  if (ollamaUp && Date.now() - ollamaUp.at < 30_000) return ollamaUp.ok;
  let ok = false;
  try {
    const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { models?: { name: string }[] };
      ok = !!data.models?.some((m) => m.name === model || m.name === `${model}:latest`);
    }
  } catch {
    ok = false;
  }
  ollamaUp = { ok, at: Date.now() };
  return ok;
}

async function targets(): Promise<Target[]> {
  const list: Target[] = [];
  const disableLocal = process.env.DISABLE_OLLAMA === "1";
  const base = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
  const localModel = process.env.OLLAMA_MODEL || "qwen3:8b";
  if (!disableLocal && (await ollamaAvailable(base, localModel))) {
    list.push({
      name: `ollama:${localModel}`,
      client: null,
      baseUrl: base,
      model: localModel,
      timeoutMs: 120_000,
      local: true,
    });
  }
  const key = process.env.OPENROUTER_API_KEY;
  if (key) {
    const models = (process.env.OPENROUTER_MODELS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const client = new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: key,
      maxRetries: 0,
      defaultHeaders: { "X-Title": "DebateArena" },
    });
    for (const m of models.length ? models : DEFAULT_OPENROUTER_MODELS) {
      list.push({ name: `openrouter:${m}`, client, model: m, timeoutMs: 45_000, local: false });
    }
  }
  return list;
}

/** Extract the first JSON object from a model reply (strips <think> blocks and code fences). */
export function extractJson(raw: string): unknown {
  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new SchemaError("No JSON object in model output");
  return JSON.parse(cleaned.slice(start, end + 1));
}

export class NoProviderError extends Error {}

export async function generateJson<T extends z.ZodTypeAny>(opts: {
  system: string;
  user: string;
  schema: T;
  maxTokens?: number;
  temperature?: number;
}): Promise<{ data: z.output<T>; model: string }> {
  const list = await targets();
  if (!list.length) {
    throw new NoProviderError(
      "No LLM available: local Ollama is not reachable and OPENROUTER_API_KEY is not set.",
    );
  }
  const errors: string[] = [];
  const call: CallOpts = {
    system: opts.system,
    user: opts.user,
    maxTokens: opts.maxTokens ?? 600,
    temperature: opts.temperature ?? 0.7,
  };
  for (const t of list) {
    // Up to 2 attempts per provider: a second try often fixes malformed JSON; network errors move on.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const content = t.local ? await callOllama(t, call) : await callOpenAI(t, call);
        const parsed = opts.schema.safeParse(extractJson(content));
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          console.warn(`[llm] ${t.name} schema mismatch at ${issue?.path.join(".")}; output starts: ${content.slice(0, 400)}`);
          throw new SchemaError(`schema: ${issue?.path.join(".") || "root"} ${issue?.message ?? "invalid"}`);
        }
        return { data: parsed.data, model: t.name };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push(`${t.name}#${attempt}: ${msg.slice(0, 160)}`);
        console.warn(`[llm] ${t.name} attempt ${attempt} failed: ${msg.slice(0, 200)}`);
        const retryable = e instanceof SchemaError || e instanceof SyntaxError;
        if (!retryable) {
          if (t.local) ollamaUp = null; // re-probe next time
          break;
        }
      }
    }
  }
  throw new Error(`All LLM providers failed. ${errors.join(" | ")}`);
}
