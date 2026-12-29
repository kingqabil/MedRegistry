import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { createAffiliationForClinic } from "@/lib/services/records";
import { affiliationClinicCreateSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Staff: link an existing doctor to this clinic. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN", "REGISTRATION_OFFICER");
    const { id: clinicId } = await params;
    const { doctorId, role, schedule } = await parseJson(request, affiliationClinicCreateSchema);
    const affiliation = await createAffiliationForClinic({
      clinicId,
      doctorId,
      role,
      schedule: schedule ?? null,
      actor,
      meta: requestMeta(request),
    });
    return NextResponse.json(
      {
        affiliation: {
          id: affiliation.id,
          doctorId: affiliation.doctorId,
          role: affiliation.role,
          schedule: affiliation.schedule,
          isActive: affiliation.isActive,
          doctor: affiliation.doctor,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
