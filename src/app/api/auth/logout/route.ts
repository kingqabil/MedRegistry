import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (user) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { tokenVersion: { increment: 1 } } });
        await writeAudit(tx, {
          actor: { id: user.id, name: user.name, role: user.role },
          action: "LOGOUT",
          entityType: "User",
          entityId: user.id,
          summary: `${user.name} signed out. All active sessions were revoked.`,
          ...requestMeta(request),
        });
      });
    }
    const response = NextResponse.json({ success: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
