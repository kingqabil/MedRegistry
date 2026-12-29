import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/rbac";
import { revalidateRegistry } from "@/lib/revalidate";
import { districtUpdateSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** SUPER_ADMIN: update or (de)activate a district. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const input = await parseJson(request, districtUpdateSchema);
    if (Object.keys(input).length === 0) {
      throw new ApiError(422, "Provide at least one field to update.", "VALIDATION_ERROR");
    }
    const existing = await prisma.district.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "District not found.", "NOT_FOUND");

    if (input.slug && input.slug !== existing.slug) {
      const clash = await prisma.district.findUnique({ where: { slug: input.slug }, select: { id: true } });
      if (clash) {
        throw new ApiError(409, "Another district already uses this slug.", "DUPLICATE_RECORD", {
          fieldErrors: { slug: ["This slug is already in use"] },
        });
      }
    }
    if (input.name && input.name.toLowerCase() !== existing.name.toLowerCase()) {
      const clash = await prisma.district.findFirst({
        where: { name: { equals: input.name, mode: "insensitive" }, id: { not: id } },
        select: { id: true },
      });
      if (clash) {
        throw new ApiError(409, "Another district already uses this name.", "DUPLICATE_RECORD", {
          fieldErrors: { name: ["This district name is already in use"] },
        });
      }
    }

    const changedFields = Object.keys(input);
    const district = await prisma.$transaction(async (tx) => {
      const updated = await tx.district.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.slug !== undefined ? { slug: input.slug } : {}),
          ...(input.city !== undefined ? { city: input.city } : {}),
          ...(input.region !== undefined ? { region: input.region } : {}),
          ...(input.description !== undefined ? { description: input.description || null } : {}),
          ...(input.latitude !== undefined ? { latitude: input.latitude ?? null } : {}),
          ...(input.longitude !== undefined ? { longitude: input.longitude ?? null } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      await writeAudit(tx, {
        actor: { id: actor.id, name: actor.name, role: actor.role },
        action: "DISTRICT_UPDATED",
        entityType: "District",
        entityId: id,
        summary: `District "${updated.name}" was updated: ${changedFields.join(", ")}.`,
        metadata: { changedFields, isActive: updated.isActive },
        ...requestMeta(request),
      });
      return updated;
    });
    revalidateRegistry();
    return NextResponse.json({ district });
  } catch (error) {
    return jsonError(error);
  }
}
