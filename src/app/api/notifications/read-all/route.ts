import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";

export const runtime = "nodejs";

/** Mark all of the current user's visible notifications as read. */
export async function POST() {
  try {
    const user = await requireUser();
    if (user.role === "REGISTRATION_OFFICER") {
      return NextResponse.json({ success: true, updated: 0 });
    }
    const where =
      user.role === "SUPER_ADMIN"
        ? { audience: "ADMINS" as const, readAt: null }
        : { audience: "DOCTOR" as const, recipientId: user.id, readAt: null };
    const { count } = await prisma.notification.updateMany({ where, data: { readAt: new Date() } });
    return NextResponse.json({ success: true, updated: count });
  } catch (error) {
    return jsonError(error);
  }
}
