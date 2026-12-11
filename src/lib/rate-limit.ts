/**
 * Small fixed-window rate limiter kept in memory. Good for a single server.
 * If you run several servers, replace the Map with Redis — the function
 * signature stays the same so callers don't change.
 *
 * Keys include user-supplied values (IPs, login identifiers), so the map is
 * bounded: expired buckets are swept periodically, and if it still reaches
 * MAX_BUCKETS the oldest entries are dropped.
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export const MAX_BUCKETS = 50_000;
const SWEEP_EVERY_MS = 60_000;
let nextSweepAt = 0;

function sweep(now: number) {
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  // Map iterates in insertion order, so this drops the oldest buckets first. Trim to 90% so a
  // flood of new keys triggers this full pass only once per few thousand requests.
  if (buckets.size < MAX_BUCKETS) return;
  const target = Math.floor(MAX_BUCKETS * 0.9);
  for (const key of buckets.keys()) {
    if (buckets.size <= target) break;
    buckets.delete(key);
  }
}

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  if (now >= nextSweepAt || buckets.size >= MAX_BUCKETS) {
    sweep(now);
    nextSweepAt = now + SWEEP_EVERY_MS;
  }
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.delete(key); // re-insert so insertion order tracks recency
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  bucket.count++;
  if (bucket.count > limit) return { ok: false, retryAfterMs: bucket.resetAt - now };
  return { ok: true, retryAfterMs: 0 };
}

/** For tests: how many buckets are held right now. */
export function bucketCount() {
  return buckets.size;
}
