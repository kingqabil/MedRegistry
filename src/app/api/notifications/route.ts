import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Role-aware notifications feed:
 *  - SUPER_ADMIN: registry-wide admin alerts (audience ADMINS)
 *  - DOCTOR: alerts addressed to this user
 *  - REGISTRATION_OFFICER: no notification inbox (empty list)
 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireUser();
    const rawLimit = Number(request.nextUrl.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 30;

    if (user.role === "REGISTRATION_OFFICER") {
      return NextResponse.json({ notifications: [], unreadCount: 0 });
    }

    const where =
      user.role === "SUPER_ADMIN"
        ? { audience: "ADMINS" as const }
        : { audience: "DOCTOR" as const, recipientId: user.id };

    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, take: limit }),
      prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);

    return NextResponse.json({ notifications, unreadCount });
  } catch (error) {
    return jsonError(error);
  }
}
