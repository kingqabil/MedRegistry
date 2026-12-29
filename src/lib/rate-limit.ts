import { createHash } from "node:crypto";

/**
 * Rate limiter with two interchangeable backends:
 *
 * - in-memory (default) — a sliding set of counters in module scope. Works for
 *   local development and single-instance servers; on serverless platforms each
 *   warm instance keeps its own counters, so limits are approximate.
 * - Upstash Redis (optional) — used automatically when
 *   `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set. Counters
 *   are shared across every serverless instance and region through the Upstash
 *   REST API (plain `fetch`, no SDK). If Upstash is unreachable the limiter
 *   fails open to the in-memory backend rather than blocking sign-ins.
 *
 * Keys are hashed with SHA-256 before being sent to Redis so no IP addresses or
 * email addresses are stored in the Redis keyspace.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function memoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  existing.count += 1;
  if (existing.count > limit) {
    return {
      success: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  return { success: true, remaining: limit - existing.count, retryAfterSeconds: 0 };
}

function memoryReset(key: string) {
  buckets.delete(key);
}

// ─── Optional Upstash Redis REST backend ─────────────────────────────────────

type UpstashConfig = { url: string; token: string; timeoutMs: number };

function upstashConfig(): UpstashConfig | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, "");
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  return { url, token, timeoutMs: 2000 };
}

function redisKey(key: string) {
  return `medreg:ratelimit:${createHash("sha256").update(key).digest("hex")}`;
}

async function upstashCommand<T>(config: UpstashConfig, command: string[]): Promise<T> {
  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(config.timeoutMs),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as { result?: T; error?: string } | null;
  if (!response.ok || !payload || payload.error !== undefined) {
    throw new Error(payload?.error || `Upstash request failed with status ${response.status}`);
  }
  return payload.result as T;
}

/**
 * Atomic fixed-window counter: INCR the key, set the expiry on first hit, and
 * return both the new count and the remaining TTL in one round trip.
 */
const WINDOW_SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('PTTL', KEYS[1])",
  "if ttl < 0 then ttl = tonumber(ARGV[1]) end",
  "return {count, ttl}",
].join("\n");

async function upstashRateLimit(
  config: UpstashConfig,
  key: string,
  limit: number,
  windowMs: number,
): Promise<RateLimitResult> {
  const result = await upstashCommand<[number, number]>(config, [
    "EVAL",
    WINDOW_SCRIPT,
    "1",
    redisKey(key),
    String(windowMs),
  ]);
  if (!Array.isArray(result) || result.length < 2) {
    throw new Error("Unexpected Upstash response.");
  }
  const count = Number(result[0]);
  const ttlMs = Number(result[1]);
  if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) {
    throw new Error("Unexpected Upstash response.");
  }
  if (count > limit) {
    return { success: false, remaining: 0, retryAfterSeconds: Math.max(1, Math.ceil(ttlMs / 1000)) };
  }
  return { success: true, remaining: limit - count, retryAfterSeconds: 0 };
}

let lastUpstashErrorLog = 0;

function logUpstashFailure(error: unknown) {
  const now = Date.now();
  if (now - lastUpstashErrorLog < 60_000) return;
  lastUpstashErrorLog = now;
  console.error("[rate-limit] Upstash Redis unavailable; falling back to the in-memory limiter:", error);
}

// ─── Public interface ────────────────────────────────────────────────────────

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const config = upstashConfig();
  if (!config) return memoryRateLimit(key, limit, windowMs);
  try {
    return await upstashRateLimit(config, key, limit, windowMs);
  } catch (error) {
    logUpstashFailure(error);
    return memoryRateLimit(key, limit, windowMs);
  }
}

export async function resetRateLimit(key: string): Promise<void> {
  memoryReset(key);
  const config = upstashConfig();
  if (!config) return;
  try {
    await upstashCommand(config, ["DEL", redisKey(key)]);
  } catch (error) {
    logUpstashFailure(error);
  }
}

export function getClientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
