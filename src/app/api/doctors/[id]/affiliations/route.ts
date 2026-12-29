import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireUser } from "@/lib/rbac";
import { createAffiliation } from "@/lib/services/records";
import { affiliationCreateSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Link a doctor to an existing verified clinic. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const data = await parseJson(request, affiliationCreateSchema);
    const affiliation = await createAffiliation({
      doctorId: id,
      data,
      actor: user,
      meta: requestMeta(request),
    });
    return NextResponse.json(
      {
        affiliation: {
          id: affiliation.id,
          clinicId: affiliation.clinicId,
          role: affiliation.role,
          schedule: affiliation.schedule,
          isActive: affiliation.isActive,
          clinic: affiliation.clinic,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
