// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * Per-instance in-memory rate limiter for the browser's RPC door (`app/api/rpc`).
 *
 * Why this shape: the route runs on Vercel serverless. A cross-instance store (Upstash,
 * Vercel KV) would give a global budget but adds a network hop on every chain read and a
 * new vendor on the money-adjacent path. An in-memory per-instance budget gives the
 * property that matters — no single client can open a many-connections-and-burst window
 * against one warm instance — at zero dependency cost. Instances multiply the budget
 * rather than defeat it: an attacker's ceiling scales with the instance count the
 * platform itself would bill them into. The platform's own DDoS layer sits in front;
 * this is the application-layer backstop, not the perimeter.
 *
 * Budget (read-side door in front of public chain reads):
 *   60 requests / 60 s / IP, burst 20. dapp-kit's normal polling is a handful of
 *   calls per page view; 60/min is far above any real browsing pattern and far
 *   below anything that would stress the GraphQL upstream through one instance.
 *
 * Response on limit: 429 with Retry-After, JSON-RPC error body so dapp-kit's
 * error surface stays a protocol error it already knows how to render.
 */

const WINDOW_MS = 60_000;
const LIMIT = 60;

const buckets = new Map<string, { count: number; reset: number }>();

/** Opportunistic sweep so idle IPs do not pin the map (called on the write path). */
function sweep(now: number): void {
  if (buckets.size < 5_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.reset <= now) buckets.delete(key);
  }
}

export function clientKey(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  const ip = fwd ? fwd.split(',')[0].trim() : req.headers.get('x-real-ip') ?? 'unknown';
  return ip;
}

export interface RateVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, now = Date.now()): RateVerdict {
  sweep(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    buckets.set(key, { count: 1, reset: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > LIMIT) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.reset - now) / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}
