import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { runExpiryScan } from "@/lib/services/expiry";

export const runtime = "nodejs";

/** SUPER_ADMIN: trigger the licence-expiry scan on demand (same job the cron runs). */
export async function POST(request: Request) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const result = await runExpiryScan({
      actor: { id: actor.id, name: actor.name, role: actor.role },
      ...requestMeta(request),
    });
    return NextResponse.json({ result });
  } catch (error) {
    return jsonError(error);
  }
}
