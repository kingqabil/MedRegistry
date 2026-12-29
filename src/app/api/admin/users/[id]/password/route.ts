import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/rbac";
import { adminPasswordResetSchema } from "@/lib/validations";

export const runtime = "nodejs";

/**
 * SUPER_ADMIN: set a new password for any account (including another admin).
 * Existing passwords are stored as one-way bcrypt hashes and can never be
 * viewed — this is the supported way to regain access for an account.
 * Every session for the target account is revoked immediately.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const { newPassword } = await parseJson(request, adminPasswordResetSchema);

    const target = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, role: true },
    });
    if (!target) throw new ApiError(404, "User not found.", "NOT_FOUND");

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: { passwordHash, tokenVersion: { increment: 1 } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          tokenVersion: true,
        },
      });
      await writeAudit(tx, {
        actor: { id: actor.id, name: actor.name, role: actor.role },
        action: "USER_PASSWORD_RESET",
        entityType: "User",
        entityId: id,
        summary: `${actor.name} reset the password for ${target.name} (${target.email}). All sessions were revoked.`,
        metadata: { role: target.role, self: id === actor.id },
        ...requestMeta(request),
      });
      return user;
    });

    const response = NextResponse.json({ success: true });
    if (id === actor.id) {
      const token = await createSessionToken({
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: updated.role,
        tokenVersion: updated.tokenVersion,
      });
      setSessionCookie(response, token);
    }
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
