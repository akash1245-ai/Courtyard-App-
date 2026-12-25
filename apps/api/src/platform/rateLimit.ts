export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string): RateLimitResult;
  reset(): void;
}

interface Bucket {
  windowStart: number;
  count: number;
}

/**
 * In-memory fixed-window limiter. The application is a single stateless-API
 * instance per the architecture; replace with shared state / edge policy when
 * scaling horizontally.
 */
export function createFixedWindowLimiter(windowMs: number, maxRequests: number): RateLimiter {
  const buckets = new Map<string, Bucket>();
  let lastSweep = Date.now();

  function sweep(now: number): void {
    if (now - lastSweep < 10_000 && buckets.size < 5000) return;
    lastSweep = now;
    for (const [key, bucket] of buckets) {
      if (bucket.windowStart + windowMs <= now) buckets.delete(key);
    }
  }

  return {
    consume(key: string): RateLimitResult {
      const now = Date.now();
      sweep(now);
      const windowStart = Math.floor(now / windowMs) * windowMs;
      const existing = buckets.get(key);
      if (!existing || existing.windowStart !== windowStart) {
        buckets.set(key, { windowStart, count: 1 });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      existing.count += 1;
      if (existing.count > maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    },
    reset(): void {
      buckets.clear();
    },
  };
}
