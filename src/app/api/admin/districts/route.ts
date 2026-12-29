import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/rbac";
import { revalidateRegistry } from "@/lib/revalidate";
import { districtCreateSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** SUPER_ADMIN: list districts with live usage counts. */
export async function GET() {
  try {
    await requireRole("SUPER_ADMIN");
    const districts = await prisma.district.findMany({
      orderBy: { name: "asc" },
      include: {
        _count: { select: { clinics: true } },
      },
    });
    return NextResponse.json({ districts });
  } catch (error) {
    return jsonError(error);
  }
}

/** SUPER_ADMIN: create a district. */
export async function POST(request: Request) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const input = await parseJson(request, districtCreateSchema);
    const duplicate = await prisma.district.findFirst({
      where: { OR: [{ slug: input.slug }, { name: { equals: input.name, mode: "insensitive" } }] },
      select: { id: true, name: true, slug: true },
    });
    if (duplicate) {
      throw new ApiError(409, "A district with this name or slug already exists.", "DUPLICATE_RECORD", {
        fieldErrors: {
          [duplicate.slug === input.slug ? "slug" : "name"]: ["This district already exists"],
        },
      });
    }
    const district = await prisma.$transaction(async (tx) => {
      const created = await tx.district.create({
        data: {
          name: input.name,
          slug: input.slug,
          city: input.city,
          region: input.region,
          description: input.description || null,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          isActive: input.isActive,
        },
      });
      await writeAudit(tx, {
        actor: { id: actor.id, name: actor.name, role: actor.role },
        action: "DISTRICT_CREATED",
        entityType: "District",
        entityId: created.id,
        summary: `District "${created.name}" (${created.city}) was created.`,
        metadata: { slug: created.slug, city: created.city, region: created.region, isActive: created.isActive },
        ...requestMeta(request),
      });
      return created;
    });
    revalidateRegistry();
    return NextResponse.json({ district }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
