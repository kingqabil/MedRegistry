import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getAdminMetrics } from "@/lib/queries/admin";
import { requireRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** SUPER_ADMIN: registry analytics snapshot. */
export async function GET() {
  try {
    await requireRole("SUPER_ADMIN");
    const metrics = await getAdminMetrics();
    return NextResponse.json({ metrics });
  } catch (error) {
    return jsonError(error);
  }
}
