import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { transitionClinicStatus } from "@/lib/services/verification";
import { reviewActionSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** SUPER_ADMIN: approve, reject, suspend or reopen a clinic record. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const input = await parseJson(request, reviewActionSchema);
    const clinic = await transitionClinicStatus(
      id,
      input,
      { id: actor.id, name: actor.name, role: actor.role },
      requestMeta(request),
    );
    return NextResponse.json({
      clinic: {
        id: clinic.id,
        verificationStatus: clinic.verificationStatus,
        statusReason: clinic.statusReason,
        reviewedAt: clinic.reviewedAt,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
