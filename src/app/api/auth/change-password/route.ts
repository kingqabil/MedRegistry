import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { changePasswordSchema } from "@/lib/validations";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const { currentPassword, newPassword } = await parseJson(request, changePasswordSchema);
    const record = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    const matches = await bcrypt.compare(currentPassword, record.passwordHash);
    if (!matches) throw new ApiError(400, "Your current password is incorrect.", "INVALID_PASSWORD");
    if (await bcrypt.compare(newPassword, record.passwordHash)) {
      throw new ApiError(400, "Choose a new password that is different from your current one.", "SAME_PASSWORD");
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await prisma.$transaction(async (tx) => {
      const account = await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
        select: { id: true, email: true, name: true, role: true, tokenVersion: true },
      });
      await writeAudit(tx, {
        actor: { id: user.id, name: user.name, role: user.role },
        action: "PASSWORD_CHANGED",
        entityType: "User",
        entityId: user.id,
        summary: `${user.name} changed their password. Other sessions were revoked.`,
        ...requestMeta(request),
      });
      return account;
    });

    const token = await createSessionToken({
      id: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      tokenVersion: updated.tokenVersion,
    });
    const response = NextResponse.json({ success: true });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
