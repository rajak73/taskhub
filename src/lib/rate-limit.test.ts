import { afterEach, describe, expect, it, vi } from "vitest";
import { bucketCount, MAX_BUCKETS, rateLimit } from "./rate-limit";

afterEach(() => vi.useRealTimers());

describe("rateLimit", () => {
  it("allows up to the limit in a window, then refuses until it resets", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    for (let i = 0; i < 3; i++) expect(rateLimit("t:a", 3, 1000).ok).toBe(true);
    const blocked = rateLimit("t:a", 3, 1000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterMs).toBe(1000);
    vi.advanceTimersByTime(1000);
    expect(rateLimit("t:a", 3, 1000).ok).toBe(true);
  });

  it("drops expired buckets so memory doesn't grow without bound", () => {
    vi.useFakeTimers({ now: 2_000_000 });
    for (let i = 0; i < 500; i++) rateLimit(`t:spray:${i}`, 1, 1000);
    expect(bucketCount()).toBeGreaterThanOrEqual(500);
    vi.advanceTimersByTime(61_000);
    rateLimit("t:fresh", 1, 1000);
    expect(bucketCount()).toBe(1);
  });

  it("never holds more than MAX_BUCKETS", () => {
    vi.useFakeTimers({ now: 3_000_000 });
    for (let i = 0; i < MAX_BUCKETS + 50; i++) rateLimit(`t:flood:${i}`, 1, 60 * 60_000);
    expect(bucketCount()).toBeLessThanOrEqual(MAX_BUCKETS);
  });
});
