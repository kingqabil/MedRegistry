import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";

export const runtime = "nodejs";

/** Mark a single notification as read (scoped to the current user's own inbox). */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    if (user.role === "REGISTRATION_OFFICER") {
      return NextResponse.json({ success: true, updated: 0 });
    }
    const result = await prisma.notification.updateMany({
      where:
        user.role === "SUPER_ADMIN"
          ? { id, audience: "ADMINS" }
          : { id, audience: "DOCTOR", recipientId: user.id },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ success: true, updated: result.count });
  } catch (error) {
    return jsonError(error);
  }
}
