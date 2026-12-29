import { NextResponse } from "next/server";
import { canAccessClinic, clinicAccessInclude } from "@/lib/access";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { updateClinicRecord } from "@/lib/services/records";
import { clinicUpdateSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const clinic = await prisma.clinic.findUnique({
      where: { id },
      include: {
        district: { select: { id: true, name: true, slug: true } },
        documents: {
          orderBy: { createdAt: "asc" },
          select: { id: true, type: true, title: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
        },
        ...clinicAccessInclude,
      },
    });
    if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");
    if (!canAccessClinic(user, clinic)) {
      throw new ApiError(403, "You do not have permission to view this clinic.", "FORBIDDEN");
    }
    const { affiliations, ...rest } = clinic;
    return NextResponse.json({ clinic: rest, affiliations });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const data = await parseJson(request, clinicUpdateSchema);
    const clinic = await updateClinicRecord(id, data, user, requestMeta(request));
    return NextResponse.json({
      clinic: {
        id: clinic.id,
        name: clinic.name,
        registrationNumber: clinic.registrationNumber,
        verificationStatus: clinic.verificationStatus,
        statusReason: clinic.statusReason,
        licenseNumber: clinic.licenseNumber,
        licenseExpiryDate: clinic.licenseExpiryDate,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
