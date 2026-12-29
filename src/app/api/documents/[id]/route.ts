import { NextResponse } from "next/server";
import { canAccessDocument, documentAccessInclude } from "@/lib/access";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { binaryResponse } from "@/lib/file-response";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { readStoredFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Authenticated document delivery. Documents live outside /public and are only
 * streamed after a record-level authorization check (staff/admin, the doctor
 * who owns the profile/qualification, or a doctor affiliated with the clinic).
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const doc = await prisma.document.findUnique({
      where: { id },
      include: documentAccessInclude,
    });
    if (!doc) throw new ApiError(404, "Document not found.", "NOT_FOUND");
    if (!canAccessDocument(user, doc)) {
      throw new ApiError(403, "You do not have permission to view this document.", "FORBIDDEN");
    }

    let buffer: Buffer;
    try {
      buffer = await readStoredFile(doc.storageKey);
    } catch {
      throw new ApiError(404, "The stored file for this document is missing.", "FILE_MISSING");
    }

    await writeAudit(prisma, {
      actor: { id: user.id, name: user.name, role: user.role },
      action: "DOCUMENT_VIEWED",
      entityType: "Document",
      entityId: doc.id,
      summary: `${user.name} viewed "${doc.title}" (${doc.originalName}).`,
      metadata: {
        documentId: doc.id,
        documentType: doc.type,
        mimeType: doc.mimeType,
        doctorId: doc.doctorId ?? null,
        clinicId: doc.clinicId ?? null,
      },
      ...requestMeta(request),
    });

    return binaryResponse(buffer, {
      mimeType: doc.mimeType,
      filename: doc.originalName,
      cacheControl: "private, no-store, max-age=0",
    });
  } catch (error) {
    return jsonError(error);
  }
}
