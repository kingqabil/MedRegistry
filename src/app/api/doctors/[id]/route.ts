import { NextResponse } from "next/server";
import { canAccessDoctor } from "@/lib/access";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { maskNationalId } from "@/lib/format";
import { updateDoctorProfile } from "@/lib/services/records";
import { doctorUpdateSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const doctor = await prisma.doctor.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
        qualifications: {
          orderBy: { createdAt: "asc" },
          include: { documents: { select: { id: true, type: true, title: true, originalName: true, mimeType: true, sizeBytes: true } } },
        },
        affiliations: {
          orderBy: { createdAt: "asc" },
          include: { clinic: { include: { district: { select: { id: true, name: true, slug: true } } } } },
        },
        documents: {
          where: { qualificationId: null },
          orderBy: { createdAt: "asc" },
          select: { id: true, type: true, title: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
        },
      },
    });
    if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
    if (!canAccessDoctor(user, doctor)) throw new ApiError(403, "You do not have permission to view this doctor.", "FORBIDDEN");

    return NextResponse.json({
      doctor: {
        id: doctor.id,
        registrationNumber: doctor.registrationNumber,
        fullName: doctor.fullName,
        nationalIdType: doctor.nationalIdType,
        nationalIdMasked: maskNationalId(doctor.nationalIdLast4),
        gender: doctor.gender,
        dateOfBirth: doctor.dateOfBirth,
        phone: doctor.phone,
        email: doctor.email,
        primarySpecialization: doctor.primarySpecialization,
        subSpecialties: doctor.subSpecialties,
        biography: doctor.biography,
        languages: doctor.languages,
        yearsOfExperience: doctor.yearsOfExperience,
        licenseNumber: doctor.licenseNumber,
        licenseIssueDate: doctor.licenseIssueDate,
        licenseExpiryDate: doctor.licenseExpiryDate,
        isAcceptingPatients: doctor.isAcceptingPatients,
        verificationStatus: doctor.verificationStatus,
        statusReason: doctor.statusReason,
        licenseVerifiedAt: doctor.licenseVerifiedAt,
        identityVerifiedAt: doctor.identityVerifiedAt,
        reviewedAt: doctor.reviewedAt,
        submittedAt: doctor.submittedAt,
        createdAt: doctor.createdAt,
        user: doctor.user,
        qualifications: doctor.qualifications,
        affiliations: doctor.affiliations,
        documents: doctor.documents,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const data = await parseJson(request, doctorUpdateSchema);
    const doctor = await updateDoctorProfile(id, data, user, requestMeta(request));
    return NextResponse.json({
      doctor: {
        id: doctor.id,
        fullName: doctor.fullName,
        registrationNumber: doctor.registrationNumber,
        verificationStatus: doctor.verificationStatus,
        statusReason: doctor.statusReason,
        licenseNumber: doctor.licenseNumber,
        licenseExpiryDate: doctor.licenseExpiryDate,
        isAcceptingPatients: doctor.isAcceptingPatients,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
