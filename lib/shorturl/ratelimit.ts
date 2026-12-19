/**
 * Best-effort in-memory sliding-window limiter (per Worker isolate).
 * It costs no KV operations. It is NOT a global guarantee: each isolate keeps its own counts,
 * so pair it with a Cloudflare WAF rate-limiting rule for hard protection.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 60_000;

export function checkIpRateLimit(ip: string, limitPerMinute: number, now = Date.now()): boolean {
  if (limitPerMinute <= 0) return true;

  if (buckets.size > 5000) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  const bucket = buckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (bucket.count >= limitPerMinute) return false;
  bucket.count += 1;
  return true;
}

export function resetIpRateLimitForTests(): void {
  buckets.clear();
}
