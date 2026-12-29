import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runExpiryScan } from "@/lib/services/expiry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function secretMatches(expected: string, provided: string | null) {
  if (!provided) return false;
  const a = createHash("sha256").update(expected).digest();
  const b = createHash("sha256").update(provided).digest();
  return timingSafeEqual(a, b);
}

async function handle(request: Request) {
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    return NextResponse.json(
      { error: "Cron endpoint is not configured. Set CRON_SECRET in the environment.", code: "CRON_NOT_CONFIGURED" },
      { status: 503 },
    );
  }
  const auth = request.headers.get("authorization");
  const bearer = auth?.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : null;
  const provided = bearer ?? new URL(request.url).searchParams.get("secret");
  if (!secretMatches(expected, provided)) {
    return NextResponse.json({ error: "Invalid or missing cron secret.", code: "UNAUTHORIZED" }, { status: 401 });
  }
  try {
    const result = await runExpiryScan();
    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[cron] expiry scan failed:", error);
    return NextResponse.json({ error: "Expiry scan failed.", code: "CRON_FAILED" }, { status: 500 });
  }
}

/**
 * Scheduled entry point (Vercel Cron / external scheduler).
 * Configure: GET /api/cron/expiry-alerts with "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: Request) {
  return handle(request);
}

/** Same contract for schedulers that only support POST. */
export async function POST(request: Request) {
  return handle(request);
}
