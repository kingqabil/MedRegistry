import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireUser } from "@/lib/rbac";
import { removeAffiliation, updateAffiliation } from "@/lib/services/records";
import { affiliationUpdateSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Update an affiliation (role, schedule, active flag). Staff or the owning doctor. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const data = await parseJson(request, affiliationUpdateSchema);
    const affiliation = await updateAffiliation(id, data, user, requestMeta(request));
    return NextResponse.json({
      affiliation: {
        id: affiliation.id,
        doctorId: affiliation.doctorId,
        clinicId: affiliation.clinicId,
        role: affiliation.role,
        schedule: affiliation.schedule,
        isActive: affiliation.isActive,
        clinic: affiliation.clinic,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

/** Remove an affiliation. Clinic owners cannot unlink their own facility. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    await removeAffiliation(id, user, requestMeta(request));
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
