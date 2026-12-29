import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { setDoctorCheck } from "@/lib/services/verification";
import { verifyCheckSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** SUPER_ADMIN: tick/untick the identity or medical-license verification check. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const { check, verified } = await parseJson(request, verifyCheckSchema);
    const doctor = await setDoctorCheck(
      id,
      check,
      verified,
      { id: actor.id, name: actor.name, role: actor.role },
      requestMeta(request),
    );
    return NextResponse.json({
      doctor: {
        id: doctor.id,
        verificationStatus: doctor.verificationStatus,
        identityVerifiedAt: doctor.identityVerifiedAt,
        licenseVerifiedAt: doctor.licenseVerifiedAt,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
