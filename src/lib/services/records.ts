import { Prisma } from "@prisma/client";
import { canAccessDoctor, canManageClinic, isAdmin, isStaff } from "../access";
import { ApiError } from "../api";
import { writeAudit, type AuditActor } from "../audit";
import type { SafeUser } from "../auth";
import { formatOperatingHours, formatSchedule, parseOperatingHours } from "../format";
import { prisma } from "../prisma";
import {
  revalidateClinicSurfaces,
  revalidateDoctorSurfaces,
} from "../revalidate";
import { deleteStoredFiles } from "../storage";
import { storeUpload, type PreparedUpload } from "../uploads";
import type {
  AffiliationCreateInput,
  AffiliationUpdateInput,
  ClinicUpdateInput,
  DoctorUpdateInput,
  QualificationInput,
} from "../validations";
import { parseDateOnly, type RequestContext } from "./registration";

function actorOf(user: SafeUser): AuditActor {
  return { id: user.id, name: user.name, role: user.role };
}

function validationError(fieldErrors: Record<string, string[]>) {
  const first = Object.values(fieldErrors)[0]?.[0] ?? "Please check the highlighted fields.";
  return new ApiError(422, first, "VALIDATION_ERROR", { fieldErrors });
}

function auditContext(meta?: RequestContext) {
  return { ipAddress: meta?.ipAddress ?? null, userAgent: meta?.userAgent ?? null };
}

const reviewResetFields = () => ({
  verificationStatus: "PENDING" as const,
  statusReason: null,
  reviewedAt: null,
  reviewedById: null,
  licenseVerifiedAt: null,
  licenseVerifiedById: null,
  submittedAt: new Date(),
});

async function notifyAdminsResubmission(
  tx: Prisma.TransactionClient,
  input: { entityType: "Doctor" | "Clinic"; entityId: string; title: string; message: string },
) {
  await tx.notification.create({
    data: {
      audience: "ADMINS",
      type: "APPLICATION_SUBMITTED",
      title: input.title,
      message: input.message,
      entityType: input.entityType,
      entityId: input.entityId,
      actionUrl: input.entityType === "Doctor" ? `/admin/doctors/${input.entityId}` : `/admin/clinics/${input.entityId}`,
      severity: "info",
    },
  });
}

// ─── Doctor profile ──────────────────────────────────────────────────────────

export async function updateDoctorProfile(
  doctorId: string,
  data: DoctorUpdateInput,
  actor: SafeUser,
  meta?: RequestContext,
) {
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: {
      id: true,
      registrationNumber: true,
      userId: true,
      fullName: true,
      verificationStatus: true,
      licenseNumber: true,
      licenseIssueDate: true,
      licenseExpiryDate: true,
    },
  });
  if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
  if (!canAccessDoctor(actor, doctor)) throw new ApiError(403, "You do not have permission to edit this profile.", "FORBIDDEN");
  if (!isAdmin(actor) && doctor.verificationStatus === "SUSPENDED") {
    throw new ApiError(403, "This record is suspended. Contact the Regional Health Authority before making changes.", "RECORD_SUSPENDED");
  }

  const update: Prisma.DoctorUpdateInput = {};
  const changedFields: string[] = [];

  if (data.fullName !== undefined) {
    update.fullName = data.fullName;
    changedFields.push("fullName");
  }
  if (data.gender !== undefined) {
    update.gender = data.gender;
    changedFields.push("gender");
  }
  if (data.dateOfBirth !== undefined) {
    const dob = parseDateOnly(data.dateOfBirth);
    if (dob.getTime() >= Date.now()) throw validationError({ dateOfBirth: ["Date of birth must be in the past"] });
    update.dateOfBirth = dob;
    changedFields.push("dateOfBirth");
  }
  if (data.phone !== undefined) {
    update.phone = data.phone;
    changedFields.push("phone");
  }
  if (data.email !== undefined) {
    update.email = data.email;
    changedFields.push("email");
  }
  if (data.primarySpecialization !== undefined) {
    update.primarySpecialization = data.primarySpecialization;
    changedFields.push("primarySpecialization");
  }
  if (data.subSpecialties !== undefined) {
    update.subSpecialties = data.subSpecialties;
    changedFields.push("subSpecialties");
  }
  if (data.biography !== undefined) {
    update.biography = data.biography === null ? null : data.biography || null;
    changedFields.push("biography");
  }
  if (data.languages !== undefined) {
    update.languages = data.languages;
    changedFields.push("languages");
  }
  if (data.yearsOfExperience !== undefined) {
    update.yearsOfExperience = data.yearsOfExperience;
    changedFields.push("yearsOfExperience");
  }
  if (data.licenseNumber !== undefined) {
    update.licenseNumber = data.licenseNumber;
    changedFields.push("licenseNumber");
  }
  if (data.licenseIssueDate !== undefined) {
    update.licenseIssueDate = parseDateOnly(data.licenseIssueDate);
    changedFields.push("licenseIssueDate");
  }
  if (data.licenseExpiryDate !== undefined) {
    update.licenseExpiryDate = parseDateOnly(data.licenseExpiryDate);
    changedFields.push("licenseExpiryDate");
  }
  if (data.isAcceptingPatients !== undefined) {
    update.isAcceptingPatients = data.isAcceptingPatients;
    changedFields.push("isAcceptingPatients");
  }

  if (changedFields.length === 0) throw validationError({ form: ["No changes were provided"] });

  const nextIssue = data.licenseIssueDate ? parseDateOnly(data.licenseIssueDate) : doctor.licenseIssueDate;
  const nextExpiry = data.licenseExpiryDate ? parseDateOnly(data.licenseExpiryDate) : doctor.licenseExpiryDate;
  if (nextExpiry.getTime() < nextIssue.getTime()) {
    throw validationError({ licenseExpiryDate: ["Expiry date must be on or after the issue date"] });
  }

  if (data.licenseNumber && data.licenseNumber !== doctor.licenseNumber) {
    const duplicate = await prisma.doctor.findUnique({ where: { licenseNumber: data.licenseNumber }, select: { id: true } });
    if (duplicate && duplicate.id !== doctorId) {
      throw validationError({ licenseNumber: ["This medical license number is already registered"] });
    }
  }

  const reset = !isAdmin(actor);
  if (reset) Object.assign(update, reviewResetFields());

  const auditActor = actorOf(actor);

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.doctor.update({ where: { id: doctorId }, data: update });
    if (data.fullName && doctor.userId) {
      await tx.user.update({ where: { id: doctor.userId }, data: { name: data.fullName } });
    }
    await writeAudit(tx, {
      actor: auditActor,
      action: "DOCTOR_UPDATED",
      entityType: "Doctor",
      entityId: doctorId,
      summary: `${result.fullName} (${result.registrationNumber}) updated: ${changedFields.join(", ")}.${reset ? " Reset to pending for re-verification." : ""}`,
      metadata: {
        changedFields,
        previousStatus: doctor.verificationStatus,
        resetForReview: reset,
      },
      ...auditContext(meta),
    });
    if (reset) {
      await notifyAdminsResubmission(tx, {
        entityType: "Doctor",
        entityId: doctorId,
        title: "Doctor record updated — review required",
        message: `${result.fullName} (${result.registrationNumber}) was updated and needs re-verification before it appears publicly.`,
      });
    }
    return result;
  });

  revalidateDoctorSurfaces(doctorId);
  return updated;
}

// ─── Qualifications ──────────────────────────────────────────────────────────

export async function addQualification(input: {
  doctorId: string;
  data: QualificationInput;
  file: PreparedUpload;
  actor: SafeUser;
  meta?: RequestContext;
}) {
  const { doctorId, data, file, actor, meta } = input;
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { id: true, userId: true, fullName: true, registrationNumber: true, verificationStatus: true },
  });
  if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
  if (!canAccessDoctor(actor, doctor)) throw new ApiError(403, "You do not have permission to edit these qualifications.", "FORBIDDEN");
  if (!isAdmin(actor) && doctor.verificationStatus === "SUSPENDED") {
    throw new ApiError(403, "This record is suspended. Contact the Regional Health Authority before making changes.", "RECORD_SUSPENDED");
  }

  const duplicate = await prisma.qualification.findFirst({
    where: {
      doctorId,
      title: { equals: data.title, mode: "insensitive" },
      institution: { equals: data.institution, mode: "insensitive" },
      graduationYear: data.graduationYear,
    },
    select: { id: true },
  });
  if (duplicate) {
    throw new ApiError(409, "This qualification is already listed on the profile.", "DUPLICATE_RECORD", {
      fieldErrors: { title: ["This qualification is already listed"] },
    });
  }

  const stored = await storeUpload(file);
  const reset = !isAdmin(actor);
  try {
    const qualification = await prisma.$transaction(async (tx) => {
      const created = await tx.qualification.create({
        data: {
          doctorId,
          title: data.title,
          institution: data.institution,
          country: data.country,
          graduationYear: data.graduationYear,
          status: "PENDING",
          documents: {
            create: [
              {
                type: "DEGREE_CERTIFICATE",
                title: `${data.title} — ${data.institution}`,
                ...stored,
                uploadedById: actor.id,
              },
            ],
          },
        },
        include: { documents: true },
      });

      if (reset) {
        await tx.doctor.update({
          where: { id: doctorId },
          data: {
            ...reviewResetFields(),
            identityVerifiedAt: null,
            identityVerifiedById: null,
          },
        });
      }

      await writeAudit(tx, {
        actor: actorOf(actor),
        action: "QUALIFICATION_ADDED",
        entityType: "Qualification",
        entityId: created.id,
        summary: `${data.title} (${data.institution}, ${data.graduationYear}) added to ${doctor.fullName}'s profile.${reset ? " Doctor reset to pending for re-verification." : ""}`,
        metadata: { doctorId, title: data.title, institution: data.institution, resetForReview: reset },
        ...auditContext(meta),
      });

      if (reset) {
        await notifyAdminsResubmission(tx, {
          entityType: "Doctor",
          entityId: doctorId,
          title: "Qualification added — review required",
          message: `${doctor.fullName} (${doctor.registrationNumber}) added a qualification. The record needs re-verification.`,
        });
      }

      return created;
    }, { timeout: 20_000 });

    revalidateDoctorSurfaces(doctorId);
    return qualification;
  } catch (error) {
    await deleteStoredFiles([stored.storageKey]);
    throw error;
  }
}

// ─── Clinic edits ────────────────────────────────────────────────────────────

export async function updateClinicRecord(
  clinicId: string,
  data: ClinicUpdateInput,
  actor: SafeUser,
  meta?: RequestContext,
) {
  const clinic = await prisma.clinic.findUnique({
    where: { id: clinicId },
    include: {
      affiliations: {
        select: { role: true, isActive: true, doctor: { select: { userId: true } } },
      },
    },
  });
  if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");
  if (!canManageClinic(actor, clinic)) {
    throw new ApiError(403, "Only the clinic owner or registration staff can edit this facility.", "FORBIDDEN");
  }
  if (!isAdmin(actor) && clinic.verificationStatus === "SUSPENDED") {
    throw new ApiError(403, "This facility is suspended. Contact the Regional Health Authority before making changes.", "RECORD_SUSPENDED");
  }

  const update: Prisma.ClinicUpdateInput = {};
  const changedFields: string[] = [];
  const assign = <K extends keyof Prisma.ClinicUpdateInput>(key: K, value: Prisma.ClinicUpdateInput[K]) => {
    update[key] = value;
    changedFields.push(String(key));
  };

  if (data.name !== undefined) assign("name", data.name);
  if (data.licenseNumber !== undefined) assign("licenseNumber", data.licenseNumber.toUpperCase());
  if (data.facilityType !== undefined) assign("facilityType", data.facilityType);
  if (data.address !== undefined) assign("address", data.address);
  if (data.latitude !== undefined) assign("latitude", data.latitude);
  if (data.longitude !== undefined) assign("longitude", data.longitude);
  if (data.phone !== undefined) assign("phone", data.phone);
  if (data.email !== undefined) assign("email", data.email);
  if (data.description !== undefined) assign("description", data.description || null);
  if (data.consultationFeeMin !== undefined) assign("consultationFeeMin", data.consultationFeeMin);
  if (data.consultationFeeMax !== undefined) assign("consultationFeeMax", data.consultationFeeMax);
  if (data.licenseIssueDate !== undefined) assign("licenseIssueDate", parseDateOnly(data.licenseIssueDate));
  if (data.licenseExpiryDate !== undefined) assign("licenseExpiryDate", parseDateOnly(data.licenseExpiryDate));

  if (data.districtId !== undefined) {
    const district = await prisma.district.findUnique({ where: { id: data.districtId }, select: { id: true, isActive: true } });
    if (!district) throw validationError({ districtId: ["Choose a valid district"] });
    if (!district.isActive) throw validationError({ districtId: ["This district is not active"] });
    update.district = { connect: { id: data.districtId } };
    changedFields.push("districtId");
  }

  const existingHours = parseOperatingHours(clinic.operatingHours);
  const nextOpen = data.openTime ?? existingHours.openTime;
  const nextClose = data.closeTime ?? existingHours.closeTime;
  const nextDays = data.openDays ?? existingHours.days;
  const nextNotes = data.operatingNotes ?? existingHours.notes;
  const hoursTouched =
    data.openTime !== undefined || data.closeTime !== undefined || data.openDays !== undefined || data.operatingNotes !== undefined;

  const feeMin = data.consultationFeeMin ?? clinic.consultationFeeMin;
  const feeMax = data.consultationFeeMax ?? clinic.consultationFeeMax;
  const issueDate = data.licenseIssueDate ? parseDateOnly(data.licenseIssueDate) : clinic.licenseIssueDate;
  const expiryDate = data.licenseExpiryDate ? parseDateOnly(data.licenseExpiryDate) : clinic.licenseExpiryDate;

  const errors: Record<string, string[]> = {};
  if (nextClose <= nextOpen) errors.closeTime = ["Closing time must be after opening time"];
  if (feeMax < feeMin) errors.consultationFeeMax = ["Maximum fee must be at least the minimum fee"];
  if (expiryDate.getTime() < issueDate.getTime()) errors.licenseExpiryDate = ["Expiry date must be on or after the issue date"];
  if (Object.keys(errors).length > 0) throw validationError(errors);

  if (hoursTouched) {
    update.operatingHours = {
      openTime: nextOpen,
      closeTime: nextClose,
      days: nextDays,
      notes: nextNotes,
    } as Prisma.InputJsonValue;
    changedFields.push("operatingHours");
  }

  if (data.licenseNumber && data.licenseNumber.toUpperCase() !== clinic.licenseNumber) {
    const duplicate = await prisma.clinic.findUnique({
      where: { licenseNumber: data.licenseNumber.toUpperCase() },
      select: { id: true },
    });
    if (duplicate && duplicate.id !== clinicId) {
      throw validationError({ licenseNumber: ["This facility license number is already registered"] });
    }
  }

  if (changedFields.length === 0) throw validationError({ form: ["No changes were provided"] });

  const reset = !isAdmin(actor);
  if (reset) Object.assign(update, reviewResetFields());

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.clinic.update({ where: { id: clinicId }, data: update });
    await writeAudit(tx, {
      actor: actorOf(actor),
      action: "CLINIC_UPDATED",
      entityType: "Clinic",
      entityId: clinicId,
      summary: `${result.name} (${result.registrationNumber}) updated: ${changedFields.join(", ")}.${reset ? " Reset to pending for re-verification." : ""}`,
      metadata: {
        changedFields,
        previousStatus: clinic.verificationStatus,
        resetForReview: reset,
        hoursSummary: formatOperatingHours(result.operatingHours),
      },
      ...auditContext(meta),
    });
    if (reset) {
      await notifyAdminsResubmission(tx, {
        entityType: "Clinic",
        entityId: clinicId,
        title: "Clinic record updated — review required",
        message: `${result.name} (${result.registrationNumber}) was updated and needs re-verification before it appears publicly.`,
      });
    }
    return result;
  });

  revalidateClinicSurfaces(clinicId);
  return updated;
}

// ─── Affiliations ────────────────────────────────────────────────────────────

export async function createAffiliation(input: {
  doctorId: string;
  data: AffiliationCreateInput;
  actor: SafeUser;
  meta?: RequestContext;
}) {
  const { doctorId, data, actor, meta } = input;
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { id: true, userId: true, fullName: true, registrationNumber: true, verificationStatus: true },
  });
  if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
  if (!canAccessDoctor(actor, doctor)) {
    throw new ApiError(403, "You do not have permission to manage this doctor's clinics.", "FORBIDDEN");
  }
  if (!isStaff(actor) && doctor.verificationStatus === "SUSPENDED") {
    throw new ApiError(403, "This record is suspended. Contact the Regional Health Authority before making changes.", "RECORD_SUSPENDED");
  }
  if (!isStaff(actor) && data.role === "OWNER") {
    throw new ApiError(403, "Ownership can only be assigned when registering a new facility.", "FORBIDDEN");
  }

  const clinic = await prisma.clinic.findUnique({
    where: { id: data.clinicId },
    select: { id: true, name: true, verificationStatus: true },
  });
  if (!clinic) throw validationError({ clinicId: ["Choose a valid clinic"] });
  if (!isStaff(actor) && clinic.verificationStatus !== "VERIFIED") {
    throw new ApiError(422, "Only verified clinics from the directory can be linked. Register the clinic to submit it for verification.", "CLINIC_NOT_VERIFIED", {
      fieldErrors: { clinicId: ["This clinic is not verified yet"] },
    });
  }

  const existing = await prisma.doctorClinic.findUnique({
    where: { doctorId_clinicId: { doctorId, clinicId: data.clinicId } },
    select: { id: true },
  });
  if (existing) {
    throw new ApiError(409, "This clinic is already linked to the doctor. Update the existing affiliation instead.", "DUPLICATE_RECORD");
  }

  const affiliation = await prisma.$transaction(async (tx) => {
    const created = await tx.doctorClinic.create({
      data: {
        doctorId,
        clinicId: data.clinicId,
        role: data.role,
        schedule: data.schedule ? ({ ...data.schedule } as Prisma.InputJsonValue) : undefined,
        isActive: data.isActive,
      },
      include: { clinic: { select: { id: true, name: true } } },
    });
    await writeAudit(tx, {
      actor: actorOf(actor),
      action: "AFFILIATION_CREATED",
      entityType: "Doctor",
      entityId: doctorId,
      summary: `${doctor.fullName} linked to ${clinic.name} as ${data.role}.`,
      metadata: { affiliationId: created.id, clinicId: clinic.id, role: data.role },
      ...auditContext(meta),
    });
    return created;
  });

  revalidateDoctorSurfaces(doctorId);
  revalidateClinicSurfaces(clinic.id);
  return affiliation;
}

export async function updateAffiliation(
  affiliationId: string,
  data: AffiliationUpdateInput,
  actor: SafeUser,
  meta?: RequestContext,
) {
  const affiliation = await prisma.doctorClinic.findUnique({
    where: { id: affiliationId },
    include: {
      doctor: { select: { id: true, userId: true, fullName: true, verificationStatus: true } },
      clinic: { select: { id: true, name: true, verificationStatus: true } },
    },
  });
  if (!affiliation) throw new ApiError(404, "Affiliation not found.", "NOT_FOUND");

  const isOwnerDoctor = actor.role === "DOCTOR" && affiliation.doctor.userId === actor.id;
  if (!isStaff(actor) && !isOwnerDoctor) {
    throw new ApiError(403, "You do not have permission to update this affiliation.", "FORBIDDEN");
  }
  if (isOwnerDoctor && data.role === "OWNER" && affiliation.role !== "OWNER") {
    throw new ApiError(403, "Only registration staff can assign clinic ownership.", "FORBIDDEN");
  }
  if (isOwnerDoctor && affiliation.doctor.verificationStatus === "SUSPENDED") {
    throw new ApiError(403, "This doctor record is suspended. Contact the Regional Health Authority for changes.", "RECORD_SUSPENDED");
  }

  const update: Prisma.DoctorClinicUpdateInput = {};
  const changedFields: string[] = [];
  if (data.role !== undefined) {
    update.role = data.role;
    changedFields.push("role");
  }
  if (data.schedule !== undefined) {
    update.schedule = data.schedule === null ? Prisma.DbNull : ({ ...data.schedule } as Prisma.InputJsonValue);
    changedFields.push("schedule");
  }
  if (data.isActive !== undefined) {
    update.isActive = data.isActive;
    changedFields.push("isActive");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.doctorClinic.update({
      where: { id: affiliationId },
      data: update,
      include: { clinic: { select: { id: true, name: true } } },
    });
    await writeAudit(tx, {
      actor: actorOf(actor),
      action: "AFFILIATION_UPDATED",
      entityType: "Doctor",
      entityId: affiliation.doctor.id,
      summary: `${affiliation.doctor.fullName}'s affiliation at ${affiliation.clinic.name} updated: ${changedFields.join(", ")}.`,
      metadata: { affiliationId, clinicId: affiliation.clinic.id, changedFields },
      ...auditContext(meta),
    });
    return result;
  });

  revalidateDoctorSurfaces(affiliation.doctor.id);
  revalidateClinicSurfaces(affiliation.clinic.id);
  return updated;
}

export async function removeAffiliation(affiliationId: string, actor: SafeUser, meta?: RequestContext) {
  const affiliation = await prisma.doctorClinic.findUnique({
    where: { id: affiliationId },
    include: {
      doctor: { select: { id: true, userId: true, fullName: true } },
      clinic: { select: { id: true, name: true } },
    },
  });
  if (!affiliation) throw new ApiError(404, "Affiliation not found.", "NOT_FOUND");

  const isOwnerDoctor = actor.role === "DOCTOR" && affiliation.doctor.userId === actor.id;
  if (!isStaff(actor) && !isOwnerDoctor) {
    throw new ApiError(403, "You do not have permission to remove this affiliation.", "FORBIDDEN");
  }
  if (isOwnerDoctor && affiliation.role === "OWNER") {
    throw new ApiError(403, "Clinic owners cannot unlink their own facility. Mark the affiliation inactive instead.", "FORBIDDEN");
  }

  await prisma.$transaction(async (tx) => {
    await tx.doctorClinic.delete({ where: { id: affiliationId } });
    await writeAudit(tx, {
      actor: actorOf(actor),
      action: "AFFILIATION_REMOVED",
      entityType: "Doctor",
      entityId: affiliation.doctor.id,
      summary: `${affiliation.doctor.fullName} was unlinked from ${affiliation.clinic.name}.`,
      metadata: { affiliationId, clinicId: affiliation.clinic.id, previousRole: affiliation.role },
      ...auditContext(meta),
    });
  });

  revalidateDoctorSurfaces(affiliation.doctor.id);
  revalidateClinicSurfaces(affiliation.clinic.id);
  return { success: true };
}

/** Used by the staff workspace to link an existing doctor to a clinic. */
export async function createAffiliationForClinic(input: {
  clinicId: string;
  doctorId: string;
  role: "OWNER" | "VISITING_CONSULTANT" | "FULL_TIME_PRACTITIONER";
  schedule?: { days: string[]; start: string; end: string; notes?: string } | null;
  actor: SafeUser;
  meta?: RequestContext;
}) {
  const { clinicId, doctorId, role, schedule, actor, meta } = input;
  const [clinic, doctor, existing] = await Promise.all([
    prisma.clinic.findUnique({ where: { id: clinicId }, select: { id: true, name: true } }),
    prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true, fullName: true, registrationNumber: true } }),
    prisma.doctorClinic.findUnique({ where: { doctorId_clinicId: { doctorId, clinicId } }, select: { id: true } }),
  ]);
  if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");
  if (!doctor) throw validationError({ doctorId: ["Choose a valid doctor"] });
  if (existing) throw new ApiError(409, "This doctor is already linked to the clinic.", "DUPLICATE_RECORD");

  const created = await prisma.$transaction(async (tx) => {
    const link = await tx.doctorClinic.create({
      data: {
        doctorId,
        clinicId,
        role,
        schedule: schedule ? ({ ...schedule } as Prisma.InputJsonValue) : undefined,
        isActive: true,
      },
    });
    await writeAudit(tx, {
      actor: actorOf(actor),
      action: "AFFILIATION_CREATED",
      entityType: "Clinic",
      entityId: clinicId,
      summary: `${doctor.fullName} linked to ${clinic.name} as ${role}.`,
      metadata: { affiliationId: link.id, doctorId, role },
      ...auditContext(meta),
    });
    return link;
  });

  revalidateClinicSurfaces(clinicId);
  revalidateDoctorSurfaces(doctorId);
  return { ...created, doctor, clinic, scheduleSummary: schedule ? formatSchedule(schedule) : null };
}
