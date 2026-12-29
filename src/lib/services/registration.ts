import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ApiError } from "../api";
import { writeAudit, type AuditActor } from "../audit";
import type { SafeUser } from "../auth";
import { protectNationalId } from "../crypto";
import { prisma } from "../prisma";
import { revalidateClinicSurfaces, revalidateDoctorSurfaces } from "../revalidate";
import { deleteStoredFiles } from "../storage";
import {
  storeUpload,
  type PreparedUpload,
  type StoredDocumentInput,
} from "../uploads";
import type { DoctorRegistrationInput } from "../validations";

export type RegistrationMode = "self" | "staff";

export interface RegistrationFiles {
  nationalIdDoc: PreparedUpload;
  licenseDoc: PreparedUpload;
  photo?: PreparedUpload;
  qualificationDocs: PreparedUpload[];
  newClinicLicenseDocs: PreparedUpload[];
}

export interface RequestContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export function parseDateOnly(value: string) {
  return new Date(`${value}T00:00:00.000Z`);
}

export function dateKey(value: Date) {
  return value.toISOString().slice(0, 10);
}

/** Atomic human-readable identifier generator: DOC-2026-0001 / CLN-2026-0001. */
export async function nextHumanId(tx: Prisma.TransactionClient, kind: "doctor" | "clinic") {
  const year = new Date().getUTCFullYear();
  const key = `${kind}:${year}`;
  const counter = await tx.counter.upsert({
    where: { key },
    create: { key, value: 1 },
    update: { value: { increment: 1 } },
  });
  const prefix = kind === "doctor" ? "DOC" : "CLN";
  return `${prefix}-${year}-${String(counter.value).padStart(4, "0")}`;
}

function fieldConflict(field: string, message: string) {
  return new ApiError(409, message, "DUPLICATE_RECORD", { fieldErrors: { [field]: [message] } });
}

export function doctorToAuditActor(user: { id: string; fullName: string }): AuditActor {
  return { id: user.id, name: user.fullName, role: "DOCTOR" };
}

export async function createDoctorRegistration(input: {
  data: DoctorRegistrationInput;
  files: RegistrationFiles;
  mode: RegistrationMode;
  actor: SafeUser | null;
  meta?: RequestContext;
}) {
  const { data, files, mode, actor, meta } = input;

  if (mode === "self" && !data.account) {
    throw new ApiError(422, "An account email and password are required to register.", "VALIDATION_ERROR", {
      fieldErrors: { "account.email": ["Enter an email address"], "account.password": ["Create a password"] },
    });
  }
  if (mode === "staff" && !actor) {
    throw new ApiError(401, "Authentication required.", "UNAUTHENTICATED");
  }
  if (files.qualificationDocs.length !== data.qualifications.length) {
    throw new ApiError(422, "A certificate document is required for every qualification.", "VALIDATION_ERROR", {
      fieldErrors: { qualifications: ["Upload a certificate for every qualification"] },
    });
  }
  if (files.newClinicLicenseDocs.length !== data.newClinics.length) {
    throw new ApiError(422, "A license document is required for every new clinic.", "VALIDATION_ERROR", {
      fieldErrors: { newClinics: ["Upload a facility license for every new clinic"] },
    });
  }

  const id = protectNationalId(data.nationalId);
  const accountEmail = data.account?.email;
  const licenseNumber = data.licenseNumber.toUpperCase();

  // ── Friendly duplicate pre-checks (DB constraints remain the source of truth) ──
  const duplicateErrors: Record<string, string[]> = {};
  const [existingDoctorId, existingDoctorLicense, existingUser, existingClinicLinks] = await Promise.all([
    prisma.doctor.findUnique({ where: { nationalIdHash: id.hash }, select: { id: true } }),
    prisma.doctor.findUnique({ where: { licenseNumber }, select: { id: true } }),
    accountEmail ? prisma.user.findUnique({ where: { email: accountEmail }, select: { id: true } }) : null,
    data.existingClinics.length > 0
      ? prisma.clinic.findMany({
          where: { id: { in: data.existingClinics.map((c) => c.clinicId) } },
          select: { id: true, verificationStatus: true },
        })
      : Promise.resolve([]),
  ]);
  if (existingDoctorId) duplicateErrors.nationalId = ["A doctor with this national ID or passport number is already registered."];
  if (existingDoctorLicense) duplicateErrors.licenseNumber = ["This medical license number is already registered."];
  if (existingUser) duplicateErrors["account.email"] = ["An account with this email already exists. Sign in instead."];

  const verifiedIds = new Set(existingClinicLinks.filter((c) => c.verificationStatus === "VERIFIED").map((c) => c.id));
  if (data.existingClinics.some((c) => !verifiedIds.has(c.clinicId))) {
    duplicateErrors.existingClinics = ["One or more selected clinics are not available for linking. Choose verified clinics only."];
  }

  const newLicenseNumbers = data.newClinics.map((c) => c.licenseNumber.toUpperCase());
  if (new Set(newLicenseNumbers).size !== newLicenseNumbers.length) {
    duplicateErrors.newClinics = ["The same facility license number was used for more than one new clinic."];
  } else if (newLicenseNumbers.length > 0) {
    const taken = await prisma.clinic.findFirst({
      where: { licenseNumber: { in: newLicenseNumbers } },
      select: { licenseNumber: true },
    });
    if (taken) {
      duplicateErrors.newClinics = [`Facility license ${taken.licenseNumber} is already registered. Link the existing clinic or correct the license number.`];
    }
  }

  if (Object.keys(duplicateErrors).length > 0) {
    throw new ApiError(409, Object.values(duplicateErrors)[0][0], "DUPLICATE_RECORD", { fieldErrors: duplicateErrors });
  }

  // ── Persist uploaded documents (outside DB) before opening the transaction ──
  const storedKeys: string[] = [];
  const store = async (file: PreparedUpload) => {
    const stored = await storeUpload(file);
    storedKeys.push(stored.storageKey);
    return stored;
  };

  let nationalIdDoc: StoredDocumentInput;
  let licenseDoc: StoredDocumentInput;
  let photoDoc: StoredDocumentInput | undefined;
  let qualificationDocs: StoredDocumentInput[];
  let clinicLicenseDocs: StoredDocumentInput[];

  try {
    nationalIdDoc = await store(files.nationalIdDoc);
    licenseDoc = await store(files.licenseDoc);
    photoDoc = files.photo ? await store(files.photo) : undefined;
    qualificationDocs = [];
    for (const doc of files.qualificationDocs) qualificationDocs.push(await store(doc));
    clinicLicenseDocs = [];
    for (const doc of files.newClinicLicenseDocs) clinicLicenseDocs.push(await store(doc));
  } catch (error) {
    await deleteStoredFiles(storedKeys);
    throw error;
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        let portalUser: { id: string; email: string; name: string; role: string } | null = null;

        if (data.account) {
          const passwordHash = await bcrypt.hash(data.account.password, 10);
          portalUser = await tx.user.create({
            data: {
              email: data.account.email,
              passwordHash,
              name: data.fullName,
              role: "DOCTOR",
              phone: data.phone,
            },
            select: { id: true, email: true, name: true, role: true },
          });
        }

        const auditActor: AuditActor = actor
          ? { id: actor.id, name: actor.name, role: actor.role }
          : { id: portalUser!.id, name: data.fullName, role: "DOCTOR" };

        const registrationNumber = await nextHumanId(tx, "doctor");

        const doctor = await tx.doctor.create({
          data: {
            registrationNumber,
            userId: portalUser?.id ?? null,
            fullName: data.fullName,
            nationalIdType: data.nationalIdType,
            nationalIdEncrypted: id.encrypted,
            nationalIdHash: id.hash,
            nationalIdLast4: id.last4,
            gender: data.gender,
            dateOfBirth: parseDateOnly(data.dateOfBirth),
            phone: data.phone,
            email: data.email ?? data.account?.email ?? null,
            primarySpecialization: data.primarySpecialization,
            subSpecialties: data.subSpecialties,
            biography: data.biography || null,
            languages: data.languages,
            yearsOfExperience: data.yearsOfExperience ?? null,
            licenseNumber,
            licenseIssueDate: parseDateOnly(data.licenseIssueDate),
            licenseExpiryDate: parseDateOnly(data.licenseExpiryDate),
            isAcceptingPatients: data.isAcceptingPatients,
            verificationStatus: "PENDING",
            submittedAt: now,
            createdById: actor?.id ?? null,
            documents: {
              create: [
                {
                  type: "NATIONAL_ID",
                  title: data.nationalIdType === "PASSPORT" ? "Passport bio page" : "National ID card",
                  ...nationalIdDoc,
                  uploadedById: actor?.id ?? portalUser?.id ?? null,
                },
                {
                  type: "MEDICAL_LICENSE",
                  title: "Medical license / registration certificate",
                  ...licenseDoc,
                  uploadedById: actor?.id ?? portalUser?.id ?? null,
                },
              ],
            },
            qualifications: {
              create: data.qualifications.map((q, index) => ({
                title: q.title,
                institution: q.institution,
                country: q.country,
                graduationYear: q.graduationYear,
                status: "PENDING",
                documents: {
                  create: [
                    {
                      type: "DEGREE_CERTIFICATE",
                      title: `${q.title} — ${q.institution}`,
                      ...qualificationDocs[index],
                      uploadedById: actor?.id ?? portalUser?.id ?? null,
                    },
                  ],
                },
              })),
            },
          },
        });

        if (photoDoc) {
          const photo = await tx.document.create({
            data: {
              type: "PROFILE_PHOTO",
              title: "Profile photo",
              ...photoDoc,
              doctorId: doctor.id,
              uploadedById: actor?.id ?? portalUser?.id ?? null,
            },
          });
          await tx.doctor.update({ where: { id: doctor.id }, data: { photoDocumentId: photo.id } });
        }

        await writeAudit(tx, {
          actor: auditActor,
          action: "DOCTOR_REGISTERED",
          entityType: "Doctor",
          entityId: doctor.id,
          summary: `${data.fullName} (${registrationNumber}) ${mode === "self" ? "self-registered" : "was registered by staff"} with ${data.qualifications.length} qualification(s).`,
          metadata: {
            registrationNumber,
            source: mode === "self" ? "doctor_portal" : "staff_desk",
            primarySpecialization: data.primarySpecialization,
            qualificationCount: data.qualifications.length,
            newClinicCount: data.newClinics.length,
            linkedClinicCount: data.existingClinics.length,
            portalAccountCreated: Boolean(portalUser),
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        });

        await tx.notification.create({
          data: {
            audience: "ADMINS",
            type: "APPLICATION_SUBMITTED",
            title: "New doctor application",
            message: `${data.fullName} · ${data.primarySpecialization} — submitted for verification (${registrationNumber}).`,
            entityType: "Doctor",
            entityId: doctor.id,
            actionUrl: `/admin/doctors/${doctor.id}`,
            severity: "info",
          },
        });

        // Link existing verified clinics
        if (data.existingClinics.length > 0) {
          const clinics = await tx.clinic.findMany({
            where: { id: { in: data.existingClinics.map((c) => c.clinicId) } },
            select: { id: true, name: true },
          });
          const nameById = new Map(clinics.map((c) => [c.id, c.name]));
          for (const link of data.existingClinics) {
            await tx.doctorClinic.create({
              data: {
                doctorId: doctor.id,
                clinicId: link.clinicId,
                role: link.role,
                schedule: link.schedule ? ({ ...link.schedule } as Prisma.InputJsonValue) : undefined,
                isActive: true,
              },
            });
            await writeAudit(tx, {
              actor: auditActor,
              action: "AFFILIATION_CREATED",
              entityType: "Doctor",
              entityId: doctor.id,
              summary: `${data.fullName} linked to ${nameById.get(link.clinicId) ?? "clinic"} as ${link.role}.`,
              metadata: { clinicId: link.clinicId, role: link.role },
              ipAddress: meta?.ipAddress,
              userAgent: meta?.userAgent,
            });
          }
        }

        // Create new clinics (pending verification) with an OWNER affiliation
        for (let i = 0; i < data.newClinics.length; i++) {
          const c = data.newClinics[i];
          const clinicRegistrationNumber = await nextHumanId(tx, "clinic");
          const clinic = await tx.clinic.create({
            data: {
              registrationNumber: clinicRegistrationNumber,
              name: c.name,
              licenseNumber: c.licenseNumber.toUpperCase(),
              facilityType: c.facilityType,
              districtId: c.districtId,
              address: c.address,
              latitude: c.latitude,
              longitude: c.longitude,
              phone: c.phone,
              email: c.email ?? null,
              description: c.description || null,
              operatingHours: {
                openTime: c.openTime,
                closeTime: c.closeTime,
                days: c.openDays,
                notes: c.operatingNotes ?? "",
              } as Prisma.InputJsonValue,
              consultationFeeMin: c.consultationFeeMin,
              consultationFeeMax: c.consultationFeeMax,
              licenseIssueDate: parseDateOnly(c.licenseIssueDate),
              licenseExpiryDate: parseDateOnly(c.licenseExpiryDate),
              verificationStatus: "PENDING",
              submittedAt: now,
              createdById: actor?.id ?? null,
              documents: {
                create: [
                  {
                    type: "CLINIC_LICENSE",
                    title: `${c.name} facility license`,
                    ...clinicLicenseDocs[i],
                    uploadedById: actor?.id ?? portalUser?.id ?? null,
                  },
                ],
              },
            },
          });

          await tx.doctorClinic.create({
            data: { doctorId: doctor.id, clinicId: clinic.id, role: "OWNER", isActive: true },
          });

          await writeAudit(tx, {
            actor: auditActor,
            action: "CLINIC_CREATED",
            entityType: "Clinic",
            entityId: clinic.id,
            summary: `${c.name} (${clinicRegistrationNumber}) was registered alongside ${data.fullName} and is awaiting verification.`,
            metadata: {
              registrationNumber: clinicRegistrationNumber,
              linkedDoctorId: doctor.id,
              facilityType: c.facilityType,
              districtId: c.districtId,
            },
            ipAddress: meta?.ipAddress,
            userAgent: meta?.userAgent,
          });

          await tx.notification.create({
            data: {
              audience: "ADMINS",
              type: "APPLICATION_SUBMITTED",
              title: "New clinic application",
              message: `${c.name} was registered with ${data.fullName} and needs facility verification (${clinicRegistrationNumber}).`,
              entityType: "Clinic",
              entityId: clinic.id,
              actionUrl: `/admin/clinics/${clinic.id}`,
              severity: "info",
            },
          });
        }

        return {
          id: doctor.id,
          registrationNumber: doctor.registrationNumber,
          fullName: doctor.fullName,
          verificationStatus: doctor.verificationStatus,
          userId: portalUser?.id ?? null,
          userEmail: portalUser?.email ?? null,
        };
      },
      { timeout: 30_000, maxWait: 10_000 },
    );

    revalidateDoctorSurfaces(result.id);
    return result;
  } catch (error) {
    await deleteStoredFiles(storedKeys);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw fieldConflict("doctor", "A record with these unique details already exists. Please check for duplicates.");
    }
    throw error;
  }
}

export async function createClinicRecord(input: {
  clinic: {
    name: string;
    licenseNumber: string;
    facilityType: "PRIVATE_CLINIC" | "POLYCLINIC" | "HOSPITAL" | "DIAGNOSTIC_CENTER";
    districtId: string;
    address: string;
    latitude: number;
    longitude: number;
    phone: string;
    email?: string;
    description?: string;
    openTime: string;
    closeTime: string;
    openDays: string[];
    operatingNotes?: string;
    consultationFeeMin: number;
    consultationFeeMax: number;
    licenseIssueDate: string;
    licenseExpiryDate: string;
  };
  licenseDoc: PreparedUpload;
  actor: SafeUser;
  ownerDoctorId?: string | null;
  linkRole?: "OWNER" | "VISITING_CONSULTANT" | "FULL_TIME_PRACTITIONER";
  linkSchedule?: { days: string[]; start: string; end: string; notes?: string } | null;
  meta?: RequestContext;
}) {
  const { clinic: c, licenseDoc, actor, meta } = input;
  const licenseNumber = c.licenseNumber.toUpperCase();

  const [duplicate, district] = await Promise.all([
    prisma.clinic.findUnique({ where: { licenseNumber }, select: { id: true, name: true } }),
    prisma.district.findUnique({ where: { id: c.districtId }, select: { id: true, isActive: true } }),
  ]);
  if (duplicate) {
    throw fieldConflict("licenseNumber", `Facility license ${licenseNumber} is already registered${duplicate.name ? ` to ${duplicate.name}` : ""}.`);
  }
  if (!district) {
    throw new ApiError(422, "Choose a valid district.", "VALIDATION_ERROR", {
      fieldErrors: { districtId: ["Choose a valid district"] },
    });
  }
  if (!district.isActive) {
    throw new ApiError(422, "This district is not active.", "VALIDATION_ERROR", {
      fieldErrors: { districtId: ["This district is not active"] },
    });
  }

  let ownerDoctor: { id: string; fullName: string } | null = null;
  if (input.ownerDoctorId) {
    ownerDoctor = await prisma.doctor.findUnique({
      where: { id: input.ownerDoctorId },
      select: { id: true, fullName: true },
    });
    if (!ownerDoctor) {
      throw new ApiError(422, "The doctor selected for this clinic could not be found.", "VALIDATION_ERROR", {
        fieldErrors: { doctorId: ["Doctor not found"] },
      });
    }
  }

  const stored = await storeUpload(licenseDoc);
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        const registrationNumber = await nextHumanId(tx, "clinic");
        const auditActor: AuditActor = { id: actor.id, name: actor.name, role: actor.role };
        const clinic = await tx.clinic.create({
          data: {
            registrationNumber,
            name: c.name,
            licenseNumber,
            facilityType: c.facilityType,
            districtId: c.districtId,
            address: c.address,
            latitude: c.latitude,
            longitude: c.longitude,
            phone: c.phone,
            email: c.email ?? null,
            description: c.description || null,
            operatingHours: {
              openTime: c.openTime,
              closeTime: c.closeTime,
              days: c.openDays,
              notes: c.operatingNotes ?? "",
            } as Prisma.InputJsonValue,
            consultationFeeMin: c.consultationFeeMin,
            consultationFeeMax: c.consultationFeeMax,
            licenseIssueDate: parseDateOnly(c.licenseIssueDate),
            licenseExpiryDate: parseDateOnly(c.licenseExpiryDate),
            verificationStatus: "PENDING",
            submittedAt: now,
            createdById: actor.id,
            documents: {
              create: [
                {
                  type: "CLINIC_LICENSE",
                  title: `${c.name} facility license`,
                  ...stored,
                  uploadedById: actor.id,
                },
              ],
            },
          },
        });

        if (ownerDoctor) {
          await tx.doctorClinic.create({
            data: {
              doctorId: ownerDoctor.id,
              clinicId: clinic.id,
              role: input.linkRole ?? "OWNER",
              schedule: input.linkSchedule ? ({ ...input.linkSchedule } as Prisma.InputJsonValue) : undefined,
              isActive: true,
            },
          });
        }

        await writeAudit(tx, {
          actor: auditActor,
          action: "CLINIC_CREATED",
          entityType: "Clinic",
          entityId: clinic.id,
          summary: `${c.name} (${registrationNumber}) was registered${ownerDoctor ? ` and linked to ${ownerDoctor.fullName}` : ""}. Awaiting verification.`,
          metadata: {
            registrationNumber,
            facilityType: c.facilityType,
            districtId: c.districtId,
            linkedDoctorId: ownerDoctor?.id ?? null,
            licenseExpiryDate: c.licenseExpiryDate,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        });

        await tx.notification.create({
          data: {
            audience: "ADMINS",
            type: "APPLICATION_SUBMITTED",
            title: "New clinic application",
            message: `${c.name} (${registrationNumber}) was submitted for facility verification.`,
            entityType: "Clinic",
            entityId: clinic.id,
            actionUrl: `/admin/clinics/${clinic.id}`,
            severity: "info",
          },
        });

        return { id: clinic.id, registrationNumber: clinic.registrationNumber, name: clinic.name };
      },
      { timeout: 20_000 },
    );

    revalidateClinicSurfaces(result.id);
    return result;
  } catch (error) {
    await deleteStoredFiles([stored.storageKey]);
    throw error;
  }
}
