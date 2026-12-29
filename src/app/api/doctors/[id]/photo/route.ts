import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { binaryResponse } from "@/lib/file-response";
import { prisma } from "@/lib/prisma";
import { readStoredFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public profile photo: served only for VERIFIED doctors with an uploaded image. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const doctor = await prisma.doctor.findFirst({
      where: { id, verificationStatus: "VERIFIED" },
      select: {
        photoDocument: { select: { storageKey: true, mimeType: true, originalName: true } },
      },
    });
    const photo = doctor?.photoDocument;
    if (!photo || !photo.mimeType.startsWith("image/")) {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }
    let buffer: Buffer;
    try {
      buffer = await readStoredFile(photo.storageKey);
    } catch {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }
    return binaryResponse(buffer, {
      mimeType: photo.mimeType,
      filename: "profile-photo",
      cacheControl: "public, max-age=300, stale-while-revalidate=600",
    });
  } catch (error) {
    return jsonError(error);
  }
}
