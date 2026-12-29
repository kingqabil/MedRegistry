import { NextResponse } from "next/server";
import { canAccessDoctor, isAdmin, isStaff } from "@/lib/access";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { revalidateDoctorSurfaces } from "@/lib/revalidate";
import { availabilitySchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Toggle "accepting new patients". Does NOT reset verification for any role. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const { isAcceptingPatients } = await parseJson(request, availabilitySchema);
    const doctor = await prisma.doctor.findUnique({
      where: { id },
      select: { id: true, userId: true, fullName: true, registrationNumber: true, isAcceptingPatients: true },
    });
    if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
    if (!canAccessDoctor(user, doctor)) throw new ApiError(403, "You do not have permission to update availability.", "FORBIDDEN");

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.doctor.update({ where: { id }, data: { isAcceptingPatients } });
      await writeAudit(tx, {
        actor: { id: user.id, name: user.name, role: user.role },
        action: "DOCTOR_AVAILABILITY_UPDATED",
        entityType: "Doctor",
        entityId: id,
        summary: `${doctor.fullName} (${doctor.registrationNumber}) is ${isAcceptingPatients ? "now accepting" : "no longer accepting"} new patients.`,
        metadata: { from: doctor.isAcceptingPatients, to: isAcceptingPatients, byStaff: isStaff(user), byAdmin: isAdmin(user) },
        ...requestMeta(request),
      });
      return result;
    });

    revalidateDoctorSurfaces(id);
    return NextResponse.json({ isAcceptingPatients: updated.isAcceptingPatients });
  } catch (error) {
    return jsonError(error);
  }
}
