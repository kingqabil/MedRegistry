import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminUserSelect, toAdminUserRow } from "@/lib/queries/users";
import { requireRole } from "@/lib/rbac";
import { adminUserUpdateSchema } from "@/lib/validations";

export const runtime = "nodejs";

/**
 * SUPER_ADMIN: update an account's profile, role or active status.
 * Email, role and active-status changes revoke the account's sessions.
 * Passwords are never returned or editable here — use the password reset endpoint.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const input = await parseJson(request, adminUserUpdateSchema);

    const existing = await prisma.user.findUnique({
      where: { id },
      select: { ...adminUserSelect, tokenVersion: true },
    });
    if (!existing) throw new ApiError(404, "User not found.", "NOT_FOUND");

    const isSelf = id === actor.id;

    if (isSelf && input.role !== undefined && input.role !== existing.role) {
      throw new ApiError(422, "You cannot change your own role.", "SELF_ROLE_CHANGE", {
        fieldErrors: { role: ["You cannot change your own role."] },
      });
    }
    if (isSelf && input.isActive === false) {
      throw new ApiError(422, "You cannot deactivate your own account.", "SELF_DEACTIVATION", {
        fieldErrors: { isActive: ["You cannot deactivate your own account."] },
      });
    }

    if (input.role !== undefined && input.role !== existing.role) {
      if (existing.role === "DOCTOR" || input.role === "DOCTOR") {
        throw new ApiError(
          422,
          "Doctor accounts are managed through doctor records and cannot be converted to or from staff roles here.",
          "ROLE_TRANSITION_NOT_ALLOWED",
          {
            fieldErrors: {
              role: ["Doctor accounts are linked to practitioner records and cannot be converted here."],
            },
          },
        );
      }
    }

    const willLoseAdmin =
      existing.role === "SUPER_ADMIN" &&
      existing.isActive &&
      (input.role === "REGISTRATION_OFFICER" || input.isActive === false);
    if (willLoseAdmin) {
      const activeAdmins = await prisma.user.count({
        where: { role: "SUPER_ADMIN", isActive: true },
      });
      if (activeAdmins <= 1) {
        throw new ApiError(
          409,
          "At least one active Regional Health Authority account must remain.",
          "LAST_SUPER_ADMIN",
          {
            fieldErrors: {
              [input.isActive === false ? "isActive" : "role"]: [
                "Keep at least one active Regional Health Authority account.",
              ],
            },
          },
        );
      }
    }

    if (input.email !== undefined && input.email !== existing.email) {
      const clash = await prisma.user.findUnique({
        where: { email: input.email },
        select: { id: true },
      });
      if (clash && clash.id !== id) {
        throw new ApiError(409, "Another account already uses this email.", "DUPLICATE_RECORD", {
          fieldErrors: { email: ["This email is already in use"] },
        });
      }
    }

    const changedFields: string[] = [];
    if (input.name !== undefined && input.name !== existing.name) changedFields.push("name");
    if (input.email !== undefined && input.email !== existing.email) changedFields.push("email");
    if (input.phone !== undefined && (input.phone ?? null) !== existing.phone) changedFields.push("phone");
    if (input.role !== undefined && input.role !== existing.role) changedFields.push("role");
    if (input.isActive !== undefined && input.isActive !== existing.isActive) changedFields.push("isActive");

    if (changedFields.length === 0) {
      const { tokenVersion: _tokenVersion, doctor, ...unchanged } = existing;
      void _tokenVersion;
      return NextResponse.json({ user: toAdminUserRow({ ...unchanged, doctor }) });
    }

    const revokeSessions = changedFields.some((field) =>
      ["email", "role", "isActive"].includes(field),
    );

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone ?? null } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(revokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: { ...adminUserSelect, tokenVersion: true },
      });
      await writeAudit(tx, {
        actor: { id: actor.id, name: actor.name, role: actor.role },
        action: "USER_UPDATED",
        entityType: "User",
        entityId: id,
        summary: `${actor.name} updated ${user.name} (${user.email}): ${changedFields.join(", ")}.`,
        metadata: {
          changedFields,
          role: user.role,
          isActive: user.isActive,
          sessionsRevoked: revokeSessions,
        },
        ...requestMeta(request),
      });
      return user;
    });

    const response = NextResponse.json({ user: toAdminUserRow(updated) });
    if (isSelf && revokeSessions) {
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
