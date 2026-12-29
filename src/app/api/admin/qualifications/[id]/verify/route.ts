import { NextResponse } from "next/server";
import { jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireRole } from "@/lib/rbac";
import { reviewQualification } from "@/lib/services/verification";
import { qualificationReviewSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** SUPER_ADMIN: verify or reject a single qualification. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const { status, note } = await parseJson(request, qualificationReviewSchema);
    const qualification = await reviewQualification(
      id,
      status,
      note,
      { id: actor.id, name: actor.name, role: actor.role },
      requestMeta(request),
    );
    return NextResponse.json({
      qualification: {
        id: qualification.id,
        status: qualification.status,
        reviewNote: qualification.reviewNote,
        verifiedAt: qualification.verifiedAt,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
