import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getAuditLogs } from "@/lib/queries/admin";
import { requireRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** SUPER_ADMIN: search the append-only audit trail. */
export async function GET(request: NextRequest) {
  try {
    await requireRole("SUPER_ADMIN");
    const sp = request.nextUrl.searchParams;
    const page = Number(sp.get("page") ?? "1");
    const pageSize = Number(sp.get("pageSize") ?? "25");
    const result = await getAuditLogs({
      q: sp.get("q") ?? undefined,
      action: sp.get("action") ?? undefined,
      entityType: sp.get("entityType") ?? undefined,
      actorId: sp.get("actorId") ?? undefined,
      from: sp.get("from") ?? undefined,
      to: sp.get("to") ?? undefined,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 25,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
