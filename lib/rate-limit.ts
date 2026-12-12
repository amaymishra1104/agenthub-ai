export type RateLimitConfig = {
  limit: number;
  windowMs: number;
};

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

// Sliding-window timestamp store keyed by caller-provided identifier
// (e.g., "chat:<userId>"). Per-process in-memory only.
const requestLog = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  config: RateLimitConfig,
  now = Date.now()
): RateLimitResult {
  const windowStart = now - config.windowMs;
  const existing = requestLog.get(key) ?? [];
  const active = existing.filter((timestamp) => timestamp > windowStart);

  if (active.length >= config.limit) {
    requestLog.set(key, active);
    const oldestInWindow = active[0];
    const retryAfterMs = Math.max(oldestInWindow + config.windowMs - now, 1000);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  active.push(now);
  requestLog.set(key, active);

  // Periodically prune stale keys to keep memory bounded.
  if (requestLog.size > 1000) {
    for (const [entryKey, timestamps] of requestLog.entries()) {
      const stillActive = timestamps.filter((t) => t > windowStart);
      if (stillActive.length === 0) {
        requestLog.delete(entryKey);
      } else {
        requestLog.set(entryKey, stillActive);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(config.limit - active.length, 0),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimits(): void {
  requestLog.clear();
}

export const CHAT_RATE_LIMIT: RateLimitConfig = {
  limit: 30,
  windowMs: 10 * 60 * 1000,
};

export const KNOWLEDGE_RATE_LIMIT: RateLimitConfig = {
  limit: 20,
  windowMs: 60 * 60 * 1000,
};
