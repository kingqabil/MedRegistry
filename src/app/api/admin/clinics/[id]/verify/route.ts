import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { setClinicLicenseVerified } from "@/lib/services/verification";
import { clinicVerifyCheckSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** SUPER_ADMIN: tick/untick the facility-license verification check. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const { verified } = await parseJson(request, clinicVerifyCheckSchema);
    const clinic = await setClinicLicenseVerified(
      id,
      verified,
      { id: actor.id, name: actor.name, role: actor.role },
      requestMeta(request),
    );
    return NextResponse.json({
      clinic: {
        id: clinic.id,
        verificationStatus: clinic.verificationStatus,
        licenseVerifiedAt: clinic.licenseVerifiedAt,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
