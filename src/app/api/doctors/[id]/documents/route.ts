import { NextResponse } from "next/server";
import { canAccessDoctor, isAdmin } from "@/lib/access";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { revalidateDoctorSurfaces } from "@/lib/revalidate";
import { deleteStoredFile, deleteStoredFiles } from "@/lib/storage";
import { prepareUpload, storeUpload } from "@/lib/uploads";

export const runtime = "nodejs";

const ALLOWED_TYPES: DocumentType[] = ["PROFILE_PHOTO", "NATIONAL_ID", "MEDICAL_LICENSE", "OTHER"];

/** Attach a supporting document to a doctor profile (multipart: type, title?, file). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const doctor = await prisma.doctor.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        fullName: true,
        registrationNumber: true,
        verificationStatus: true,
        photoDocument: { select: { id: true, storageKey: true } },
      },
    });
    if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");
    if (!canAccessDoctor(user, doctor)) throw new ApiError(403, "You do not have permission to upload documents for this doctor.", "FORBIDDEN");
    if (!isAdmin(user) && doctor.verificationStatus === "SUSPENDED") {
      throw new ApiError(403, "This record is suspended. Contact the Regional Health Authority before uploading documents.", "RECORD_SUSPENDED");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "Request must be multipart form data.", "INVALID_FORM_DATA");
    }

    const typeRaw = String(form.get("type") ?? "");
    if (!ALLOWED_TYPES.includes(typeRaw as DocumentType)) {
      throw new ApiError(422, "Choose a valid document type.", "VALIDATION_ERROR", {
        fieldErrors: { type: ["Choose Profile photo, National ID, Medical license or Supporting document"] },
      });
    }
    const type = typeRaw as DocumentType;
    const isPhoto = type === "PROFILE_PHOTO";
    const prepared = await prepareUpload(form.get("file"), {
      field: "file",
      label: DOCUMENT_TYPE_LABELS[type],
      imagesOnly: isPhoto,
    });
    const rawTitle = typeof form.get("title") === "string" ? (form.get("title") as string).trim().slice(0, 120) : "";
    const title = rawTitle || DOCUMENT_TYPE_LABELS[type];

    const stored = await storeUpload(prepared);
    const reset = !isAdmin(user) && !isPhoto;
    const meta = requestMeta(request);

    try {
      const result = await prisma.$transaction(async (tx) => {
        const doc = await tx.document.create({
          data: {
            type,
            title,
            ...stored,
            doctorId: doctor.id,
            uploadedById: user.id,
          },
        });

        if (isPhoto) {
          await tx.doctor.update({ where: { id: doctor.id }, data: { photoDocumentId: doc.id } });
          if (doctor.photoDocument) {
            await tx.document.delete({ where: { id: doctor.photoDocument.id } });
          }
        } else if (reset) {
          await tx.doctor.update({
            where: { id: doctor.id },
            data: {
              verificationStatus: "PENDING",
              statusReason: null,
              reviewedAt: null,
              reviewedById: null,
              licenseVerifiedAt: null,
              licenseVerifiedById: null,
              identityVerifiedAt: null,
              identityVerifiedById: null,
              submittedAt: new Date(),
            },
          });
        }

        await writeAudit(tx, {
          actor: { id: user.id, name: user.name, role: user.role },
          action: isPhoto ? "DOCTOR_PHOTO_UPDATED" : "DOCTOR_DOCUMENT_UPLOADED",
          entityType: "Doctor",
          entityId: doctor.id,
          summary: `${title} uploaded for ${doctor.fullName} (${doctor.registrationNumber}).${reset ? " Record reset to pending for re-verification." : ""}`,
          metadata: { documentId: doc.id, type, resetForReview: reset, previousStatus: doctor.verificationStatus },
          ...meta,
        });

        if (reset) {
          await tx.notification.create({
            data: {
              audience: "ADMINS",
              type: "APPLICATION_SUBMITTED",
              title: "New verification document uploaded",
              message: `${doctor.fullName} (${doctor.registrationNumber}) uploaded ${title}. The record needs re-verification.`,
              entityType: "Doctor",
              entityId: doctor.id,
              actionUrl: `/admin/doctors/${doctor.id}`,
              severity: "info",
            },
          });
        }

        return doc;
      });

      if (isPhoto && doctor.photoDocument) {
        await deleteStoredFile(doctor.photoDocument.storageKey).catch(() => undefined);
      }

      revalidateDoctorSurfaces(doctor.id);
      return NextResponse.json(
        {
          document: {
            id: result.id,
            type: result.type,
            title: result.title,
            originalName: result.originalName,
            mimeType: result.mimeType,
            sizeBytes: result.sizeBytes,
            createdAt: result.createdAt,
          },
          verificationStatus: reset ? "PENDING" : doctor.verificationStatus,
        },
        { status: 201 },
      );
    } catch (error) {
      await deleteStoredFiles([stored.storageKey]);
      throw error;
    }
  } catch (error) {
    return jsonError(error);
  }
}
