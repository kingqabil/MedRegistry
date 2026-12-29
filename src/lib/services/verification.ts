import type { NotificationType, VerificationStatus } from "@prisma/client";
import { ApiError } from "../api";
import { writeAudit, type AuditActor } from "../audit";
import { revalidateClinicSurfaces, revalidateDoctorSurfaces } from "../revalidate";
import { prisma } from "../prisma";
import type { ReviewActionInput } from "../validations";

interface ContextMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

// ─── Doctor checklist ────────────────────────────────────────────────────────

export async function setDoctorCheck(
  doctorId: string,
  check: "IDENTITY" | "LICENSE",
  verified: boolean,
  actor: AuditActor,
  meta: ContextMeta = {},
) {
  const doctor = await prisma.doctor.findUnique({ where: { id: doctorId } });
  if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
  if (doctor.verificationStatus === "REJECTED") {
    throw new ApiError(409, "Reopen this application before verifying its documents.", "INVALID_STATE");
  }

  const now = new Date();
  const data =
    check === "IDENTITY"
      ? {
          identityVerifiedAt: verified ? now : null,
          identityVerifiedById: verified ? actor.id : null,
        }
      : {
          licenseVerifiedAt: verified ? now : null,
          licenseVerifiedById: verified ? actor.id : null,
        };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.doctor.update({ where: { id: doctorId }, data });
    const fieldLabel = check === "IDENTITY" ? "Identity documents" : "Medical license";
    await writeAudit(tx, {
      actor,
      action: verified
        ? check === "IDENTITY"
          ? "DOCTOR_IDENTITY_VERIFIED"
          : "DOCTOR_LICENSE_VERIFIED"
        : check === "IDENTITY"
          ? "DOCTOR_IDENTITY_UNVERIFIED"
          : "DOCTOR_LICENSE_UNVERIFIED",
      entityType: "Doctor",
      entityId: doctorId,
      summary: `${fieldLabel} ${verified ? "verified" : "marked unverified"} for ${doctor.fullName} (${doctor.registrationNumber}).`,
      metadata: { check, verified },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return updated;
  }).then((result) => {
    revalidateDoctorSurfaces(doctorId);
    return result;
  });
}

// ─── Qualification review ────────────────────────────────────────────────────

export async function reviewQualification(
  qualificationId: string,
  status: "VERIFIED" | "REJECTED",
  note: string | undefined,
  actor: AuditActor,
  meta: ContextMeta = {},
) {
  const qualification = await prisma.qualification.findUnique({
    where: { id: qualificationId },
    include: {
      doctor: {
        select: { id: true, fullName: true, registrationNumber: true, userId: true, verificationStatus: true },
      },
    },
  });
  if (!qualification) throw new ApiError(404, "Qualification not found.", "NOT_FOUND");
  if (qualification.doctor.verificationStatus === "REJECTED") {
    throw new ApiError(409, "Reopen this application before reviewing its qualifications.", "INVALID_STATE");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.qualification.update({
      where: { id: qualificationId },
      data: {
        status,
        reviewNote: status === "REJECTED" ? (note ?? null) : note || null,
        verifiedAt: status === "VERIFIED" ? new Date() : null,
        verifiedById: status === "VERIFIED" ? actor.id : null,
      },
      include: { documents: true },
    });

    await writeAudit(tx, {
      actor,
      action: status === "VERIFIED" ? "QUALIFICATION_VERIFIED" : "QUALIFICATION_REJECTED",
      entityType: "Qualification",
      entityId: qualificationId,
      summary: `${qualification.title} (${qualification.institution}) ${status === "VERIFIED" ? "verified" : "rejected"} for ${qualification.doctor.fullName}.`,
      metadata: {
        doctorId: qualification.doctor.id,
        status,
        reviewNote: note ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (qualification.doctor.userId) {
      await tx.notification.create({
        data: {
          audience: "DOCTOR",
          recipientId: qualification.doctor.userId,
          type: status === "VERIFIED" ? "DOCUMENT_VERIFIED" : "DOCUMENT_REJECTED",
          title: status === "VERIFIED" ? "Qualification verified" : "Qualification needs attention",
          message:
            status === "VERIFIED"
              ? `Your qualification "${qualification.title}" has been verified.`
              : `Your qualification "${qualification.title}" was not accepted. ${note ? `Reason: ${note}` : "Please upload a clearer certificate."}`,
          entityType: "Doctor",
          entityId: qualification.doctor.id,
          actionUrl: "/portal/qualifications",
          severity: status === "VERIFIED" ? "success" : "warning",
        },
      });
    }

    return updated;
  }).then((result) => {
    revalidateDoctorSurfaces(qualification.doctor.id);
    return result;
  });
}

// ─── Doctor status transitions ───────────────────────────────────────────────

export async function transitionDoctorStatus(
  doctorId: string,
  input: ReviewActionInput,
  actor: AuditActor,
  meta: ContextMeta = {},
) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    include: {
      qualifications: { select: { id: true, status: true } },
    },
  });
  if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");

  const from = doctor.verificationStatus;
  const { action, note } = input;
  const now = new Date();

  let nextStatus: VerificationStatus;
  if (action === "APPROVE") {
    if (from === "REJECTED") {
      throw new ApiError(409, "Reopen a rejected application before approving it.", "INVALID_STATE");
    }
    if (from === "VERIFIED") {
      throw new ApiError(409, "This doctor is already verified.", "INVALID_STATE");
    }
    const missing: string[] = [];
    if (!doctor.licenseVerifiedAt) missing.push("medical license verification");
    if (!doctor.identityVerifiedAt) missing.push("identity verification");
    if (!doctor.qualifications.some((q) => q.status === "VERIFIED")) missing.push("at least one verified qualification");
    if (doctor.licenseExpiryDate.getTime() <= now.getTime()) missing.push("a renewed, unexpired license (update the expiry date first)");
    if (missing.length > 0) {
      throw new ApiError(409, `Cannot approve yet. Complete: ${missing.join(", ")}.`, "CHECKLIST_INCOMPLETE", { missing });
    }
    nextStatus = "VERIFIED";
  } else if (action === "REJECT") {
    if (from !== "PENDING") throw new ApiError(409, "Only pending applications can be rejected.", "INVALID_STATE");
    nextStatus = "REJECTED";
  } else if (action === "SUSPEND") {
    if (from !== "VERIFIED") throw new ApiError(409, "Only verified doctors can be suspended.", "INVALID_STATE");
    nextStatus = "SUSPENDED";
  } else {
    // REOPEN -> PENDING
    if (from === "PENDING" || from === "VERIFIED") {
      throw new ApiError(409, "Only rejected, suspended or expired records can be reopened for review.", "INVALID_STATE");
    }
    nextStatus = "PENDING";
  }

  const actionName: Record<ReviewActionInput["action"], string> = {
    APPROVE: "DOCTOR_APPROVED",
    REJECT: "DOCTOR_REJECTED",
    SUSPEND: "DOCTOR_SUSPENDED",
    REOPEN: "DOCTOR_REOPENED",
  };
  const summaryVerb: Record<ReviewActionInput["action"], string> = {
    APPROVE: "approved and published in the public directory",
    REJECT: "rejected",
    SUSPEND: "suspended and hidden from the public directory",
    REOPEN: "reopened for verification",
  };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.doctor.update({
      where: { id: doctorId },
      data: {
        verificationStatus: nextStatus,
        statusReason: action === "REJECT" || action === "SUSPEND" ? (note ?? null) : null,
        reviewedAt: action === "REOPEN" ? null : now,
        reviewedById: action === "REOPEN" ? null : actor.id,
        submittedAt: action === "REOPEN" ? now : doctor.submittedAt,
      },
    });

    await writeAudit(tx, {
      actor,
      action: actionName[action],
      entityType: "Doctor",
      entityId: doctorId,
      summary: `${doctor.fullName} (${doctor.registrationNumber}) ${summaryVerb[action]}.`,
      metadata: { from, to: nextStatus, note: note ?? null, action },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    if (doctor.userId) {
      const typeMap: Record<ReviewActionInput["action"], NotificationType> = {
        APPROVE: from === "SUSPENDED" || from === "EXPIRED" ? "RECORD_REINSTATED" : "APPLICATION_APPROVED",
        REJECT: "APPLICATION_REJECTED",
        SUSPEND: "RECORD_SUSPENDED",
        REOPEN: "SYSTEM",
      };
      const titleMap: Record<ReviewActionInput["action"], string> = {
        APPROVE: "Your registration is verified",
        REJECT: "Your application was not approved",
        SUSPEND: "Your registration has been suspended",
        REOPEN: "Your application is back under review",
      };
      const messageMap: Record<ReviewActionInput["action"], string> = {
        APPROVE: "Your profile is now live in the public doctor directory. Keep your license and clinic details up to date.",
        REJECT: `Your application was not approved. ${note ? `Reason: ${note}` : ""}`,
        SUSPEND: `Your registration has been suspended and removed from the public directory. ${note ? `Reason: ${note}` : ""}`,
        REOPEN: "The Regional Health Authority has reopened your record for verification. No action is needed unless you are contacted.",
      };
      await tx.notification.create({
        data: {
          audience: "DOCTOR",
          recipientId: doctor.userId,
          type: typeMap[action],
          title: titleMap[action],
          message: messageMap[action],
          entityType: "Doctor",
          entityId: doctorId,
          actionUrl: "/portal",
          severity: action === "APPROVE" ? "success" : action === "REOPEN" ? "info" : "warning",
        },
      });
    }

    return updated;
  }).then((result) => {
    revalidateDoctorSurfaces(doctorId);
    return result;
  });
}

// ─── Clinic checklist & status transitions ───────────────────────────────────

export async function setClinicLicenseVerified(
  clinicId: string,
  verified: boolean,
  actor: AuditActor,
  meta: ContextMeta = {},
) {
  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
  if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");
  if (clinic.verificationStatus === "REJECTED") {
    throw new ApiError(409, "Reopen this application before verifying its license.", "INVALID_STATE");
  }

  const now = new Date();
  return prisma.$transaction(async (tx) => {
    const updated = await tx.clinic.update({
      where: { id: clinicId },
      data: {
        licenseVerifiedAt: verified ? now : null,
        licenseVerifiedById: verified ? actor.id : null,
      },
    });
    await writeAudit(tx, {
      actor,
      action: verified ? "CLINIC_LICENSE_VERIFIED" : "CLINIC_LICENSE_UNVERIFIED",
      entityType: "Clinic",
      entityId: clinicId,
      summary: `Facility license ${verified ? "verified" : "marked unverified"} for ${clinic.name} (${clinic.registrationNumber}).`,
      metadata: { verified },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return updated;
  }).then((result) => {
    revalidateClinicSurfaces(clinicId);
    return result;
  });
}

export async function transitionClinicStatus(
  clinicId: string,
  input: ReviewActionInput,
  actor: AuditActor,
  meta: ContextMeta = {},
) {
  const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
  if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");

  const from = clinic.verificationStatus;
  const { action, note } = input;
  const now = new Date();
  let nextStatus: VerificationStatus;

  if (action === "APPROVE") {
    if (from === "REJECTED") throw new ApiError(409, "Reopen a rejected application before approving it.", "INVALID_STATE");
    if (from === "VERIFIED") throw new ApiError(409, "This clinic is already verified.", "INVALID_STATE");
    const missing: string[] = [];
    if (!clinic.licenseVerifiedAt) missing.push("facility license verification");
    if (clinic.licenseExpiryDate.getTime() <= now.getTime()) missing.push("a renewed, unexpired facility license (update the expiry date first)");
    if (missing.length > 0) {
      throw new ApiError(409, `Cannot approve yet. Complete: ${missing.join(", ")}.`, "CHECKLIST_INCOMPLETE", { missing });
    }
    nextStatus = "VERIFIED";
  } else if (action === "REJECT") {
    if (from !== "PENDING") throw new ApiError(409, "Only pending applications can be rejected.", "INVALID_STATE");
    nextStatus = "REJECTED";
  } else if (action === "SUSPEND") {
    if (from !== "VERIFIED") throw new ApiError(409, "Only verified clinics can be suspended.", "INVALID_STATE");
    nextStatus = "SUSPENDED";
  } else {
    if (from === "PENDING" || from === "VERIFIED") {
      throw new ApiError(409, "Only rejected, suspended or expired clinics can be reopened for review.", "INVALID_STATE");
    }
    nextStatus = "PENDING";
  }

  const actionName: Record<ReviewActionInput["action"], string> = {
    APPROVE: "CLINIC_APPROVED",
    REJECT: "CLINIC_REJECTED",
    SUSPEND: "CLINIC_SUSPENDED",
    REOPEN: "CLINIC_REOPENED",
  };
  const verb: Record<ReviewActionInput["action"], string> = {
    APPROVE: "approved and published in the public directory",
    REJECT: "rejected",
    SUSPEND: "suspended and hidden from the public directory",
    REOPEN: "reopened for verification",
  };

  return prisma.$transaction(async (tx) => {
    const updated = await tx.clinic.update({
      where: { id: clinicId },
      data: {
        verificationStatus: nextStatus,
        statusReason: action === "REJECT" || action === "SUSPEND" ? (note ?? null) : null,
        reviewedAt: action === "REOPEN" ? null : now,
        reviewedById: action === "REOPEN" ? null : actor.id,
        submittedAt: action === "REOPEN" ? now : clinic.submittedAt,
      },
    });

    await writeAudit(tx, {
      actor,
      action: actionName[action],
      entityType: "Clinic",
      entityId: clinicId,
      summary: `${clinic.name} (${clinic.registrationNumber}) ${verb[action]}.`,
      metadata: { from, to: nextStatus, note: note ?? null, action },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return updated;
  }).then((result) => {
    revalidateClinicSurfaces(clinicId);
    return result;
  });
}

