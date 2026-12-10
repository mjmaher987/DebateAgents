import "server-only";

/**
 * Best-effort in-memory sliding-window limiter. It is per server instance, so on serverless hosts
 * it limits bursts but is not a global guarantee; the DB lock is what prevents duplicate turns.
 */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) {
    hits.set(key, arr);
    return false;
  }
  arr.push(now);
  hits.set(key, arr);
  return true;
}
