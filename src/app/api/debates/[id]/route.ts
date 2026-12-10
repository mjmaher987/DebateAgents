import { publicDebate } from "@/lib/repo";
import { identityHash } from "@/lib/session";
import { fail, json, UUID_RE } from "@/lib/http";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return fail("Not found", 404);
  try {
    const d = await publicDebate(id, await identityHash());
    if (!d) return fail("Not found", 404);
    return json(d);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "database error", 500);
  }
}
