import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimits } from "@/lib/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows N requests, blocks N+1, and resets after the sliding window", () => {
    const config = { limit: 3, windowMs: 60_000 };
    const start = 1_000_000;

    expect(checkRateLimit("user-1", config, start)).toEqual({
      allowed: true,
      remaining: 2,
      retryAfterSeconds: 0,
    });
    expect(checkRateLimit("user-1", config, start + 1000)).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(checkRateLimit("user-1", config, start + 2000)).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });

    const blocked = checkRateLimit("user-1", config, start + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBe(57);

    // Different key is unaffected
    expect(checkRateLimit("user-2", config, start + 3000).allowed).toBe(true);

    // At start + 60_001, only the first request (at start) has expired, freeing 1 slot
    const partialSlide = checkRateLimit("user-1", config, start + 60_001);
    expect(partialSlide.allowed).toBe(true);
    expect(partialSlide.remaining).toBe(0);

    // After all requests in the window expire, full capacity is restored
    const fullReset = checkRateLimit("user-1", config, start + 125_000);
    expect(fullReset.allowed).toBe(true);
    expect(fullReset.remaining).toBe(2);
  });
});
