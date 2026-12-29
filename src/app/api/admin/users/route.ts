import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { adminUserSelect, sortAdminUsers, toAdminUserRow } from "@/lib/queries/users";
import { requireRole } from "@/lib/rbac";
import { adminUserCreateSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** SUPER_ADMIN: list every account with login metadata (never password hashes). */
export async function GET() {
  try {
    await requireRole("SUPER_ADMIN");
    const users = await prisma.user.findMany({
      select: adminUserSelect,
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ users: sortAdminUsers(users.map(toAdminUserRow)) });
  } catch (error) {
    return jsonError(error);
  }
}

/** SUPER_ADMIN: create a staff account (SUPER_ADMIN or REGISTRATION_OFFICER). */
export async function POST(request: Request) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const input = await parseJson(request, adminUserCreateSchema);

    const existing = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new ApiError(409, "An account with this email already exists.", "DUPLICATE_RECORD", {
        fieldErrors: { email: ["This email is already registered"] },
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone ?? null,
          role: input.role,
          passwordHash,
          isActive: input.isActive,
        },
        select: adminUserSelect,
      });
      await writeAudit(tx, {
        actor: { id: actor.id, name: actor.name, role: actor.role },
        action: "USER_CREATED",
        entityType: "User",
        entityId: user.id,
        summary: `${actor.name} created ${input.role} account for ${user.name} (${user.email}).`,
        metadata: { email: user.email, role: user.role, isActive: user.isActive },
        ...requestMeta(request),
      });
      return user;
    });

    return NextResponse.json({ user: toAdminUserRow(created) }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
