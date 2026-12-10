import "server-only";
import OpenAI from "openai";
import type { z } from "zod";

/**
 * LLM routing: local Ollama first (OpenAI-compatible /v1 endpoint), then each OpenRouter
 * free model in order. Any failure (unreachable, timeout, HTTP error, malformed JSON,
 * schema mismatch) moves to the next provider.
 */

const DEFAULT_OPENROUTER_MODELS = [
  "google/gemma-4-31b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "meta/muse-ember-1.1:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
];

interface Target {
  name: string; // e.g. "ollama:qwen3:8b"
  client: OpenAI;
  model: string;
  timeoutMs: number;
  local: boolean;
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
      client: new OpenAI({ baseURL: `${base}/v1`, apiKey: "ollama", maxRetries: 0 }),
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
  if (start < 0 || end <= start) throw new Error("No JSON object in model output");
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
  for (const t of list) {
    try {
      const res = await t.client.chat.completions.create(
        {
          model: t.model,
          temperature: opts.temperature ?? 0.7,
          max_tokens: opts.maxTokens ?? 600,
          response_format: { type: "json_object" },
          messages: [
            // "/no_think" disables Qwen3's reasoning trace locally so turns stay fast.
            { role: "system", content: t.local ? `${opts.system}\n/no_think` : opts.system },
            { role: "user", content: opts.user },
          ],
        },
        { timeout: t.timeoutMs },
      );
      const content = res.choices[0]?.message?.content ?? "";
      const parsed = opts.schema.safeParse(extractJson(content));
      if (!parsed.success) throw new Error(`schema: ${parsed.error.issues[0]?.message ?? "invalid"}`);
      return { data: parsed.data, model: t.name };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push(`${t.name}: ${msg.slice(0, 160)}`);
      console.warn(`[llm] ${t.name} failed: ${msg.slice(0, 200)}`);
      if (t.local) ollamaUp = null; // re-probe next time
    }
  }
  throw new Error(`All LLM providers failed. ${errors.join(" | ")}`);
}
