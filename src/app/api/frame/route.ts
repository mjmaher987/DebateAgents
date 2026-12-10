import { generateJson } from "@/lib/ai/provider";
import { FramingOutput } from "@/lib/ai/validation";
import { framingPrompt } from "@/lib/ai/prompts";
import { clientIp, fail, json } from "@/lib/http";
import { rateLimit } from "@/lib/ratelimit";

export const maxDuration = 60;

/** Turn an open-ended topic into a clear proposition the user can edit before starting. */
export async function POST(req: Request) {
  if (!rateLimit(`frame:${clientIp(req)}`, 10, 60_000)) return fail("Too many requests. Try again in a minute.", 429);
  const body = (await req.json().catch(() => null)) as { topic?: unknown } | null;
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  if (topic.length < 3) return fail("Topic must be at least 3 characters.");
  if (topic.length > 300) return fail("Topic must be at most 300 characters.");
  try {
    const { data, model } = await generateJson({ ...framingPrompt(topic), schema: FramingOutput, maxTokens: 120, temperature: 0.3 });
    return json({ proposition: data.proposition, model });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Framing failed", 502);
  }
}
