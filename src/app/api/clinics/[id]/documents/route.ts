import { NextResponse } from "next/server";
import { canManageClinic, clinicAccessInclude, isAdmin } from "@/lib/access";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { revalidateClinicSurfaces } from "@/lib/revalidate";
import { deleteStoredFiles } from "@/lib/storage";
import { prepareUpload, storeUpload } from "@/lib/uploads";
import { DOCUMENT_TYPE_LABELS, type DocumentType } from "@/lib/constants";

export const runtime = "nodejs";

const ALLOWED_TYPES: DocumentType[] = ["CLINIC_LICENSE", "OTHER"];

/** Upload a facility document (multipart: type, title?, file). Non-admin uploads reset to PENDING. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const clinic = await prisma.clinic.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        registrationNumber: true,
        verificationStatus: true,
        ...clinicAccessInclude,
      },
    });
    if (!clinic) throw new ApiError(404, "Clinic not found.", "NOT_FOUND");
    if (!canManageClinic(user, clinic)) {
      throw new ApiError(403, "Only the clinic owner or registration staff can upload facility documents.", "FORBIDDEN");
    }
    if (!isAdmin(user) && clinic.verificationStatus === "SUSPENDED") {
      throw new ApiError(403, "This facility is suspended. Contact the Regional Health Authority before uploading documents.", "RECORD_SUSPENDED");
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "Request must be multipart form data.", "INVALID_FORM_DATA");
    }

    const typeRaw = String(form.get("type") ?? "CLINIC_LICENSE");
    if (!ALLOWED_TYPES.includes(typeRaw as DocumentType)) {
      throw new ApiError(422, "Choose a valid document type.", "VALIDATION_ERROR", {
        fieldErrors: { type: ["Choose Facility license or Supporting document"] },
      });
    }
    const type = typeRaw as DocumentType;
    const prepared = await prepareUpload(form.get("file"), {
      field: "file",
      label: DOCUMENT_TYPE_LABELS[type],
    });
    const rawTitle = typeof form.get("title") === "string" ? (form.get("title") as string).trim().slice(0, 120) : "";
    const title = rawTitle || DOCUMENT_TYPE_LABELS[type];

    const stored = await storeUpload(prepared);
    const reset = !isAdmin(user);
    const meta = requestMeta(request);

    try {
      const doc = await prisma.$transaction(async (tx) => {
        const created = await tx.document.create({
          data: {
            type,
            title,
            ...stored,
            clinicId: clinic.id,
            uploadedById: user.id,
          },
        });
        if (reset) {
          await tx.clinic.update({
            where: { id: clinic.id },
            data: {
              verificationStatus: "PENDING",
              statusReason: null,
              reviewedAt: null,
              reviewedById: null,
              licenseVerifiedAt: null,
              licenseVerifiedById: null,
              submittedAt: new Date(),
            },
          });
        }
        await writeAudit(tx, {
          actor: { id: user.id, name: user.name, role: user.role },
          action: "CLINIC_DOCUMENT_UPLOADED",
          entityType: "Clinic",
          entityId: clinic.id,
          summary: `${title} uploaded for ${clinic.name} (${clinic.registrationNumber}).${reset ? " Facility reset to pending for re-verification." : ""}`,
          metadata: { documentId: created.id, type, resetForReview: reset, previousStatus: clinic.verificationStatus },
          ...meta,
        });
        if (reset) {
          await tx.notification.create({
            data: {
              audience: "ADMINS",
              type: "APPLICATION_SUBMITTED",
              title: "Clinic document uploaded — review required",
              message: `${clinic.name} (${clinic.registrationNumber}) uploaded ${title}. The facility needs re-verification.`,
              entityType: "Clinic",
              entityId: clinic.id,
              actionUrl: `/admin/clinics/${clinic.id}`,
              severity: "info",
            },
          });
        }
        return created;
      });

      revalidateClinicSurfaces(clinic.id);
      return NextResponse.json(
        {
          document: {
            id: doc.id,
            type: doc.type,
            title: doc.title,
            originalName: doc.originalName,
            mimeType: doc.mimeType,
            sizeBytes: doc.sizeBytes,
            createdAt: doc.createdAt,
          },
          verificationStatus: reset ? "PENDING" : clinic.verificationStatus,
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
