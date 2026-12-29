import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { decryptPII } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/rbac";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * SUPER_ADMIN only: reveal the decrypted national ID / passport number for
 * identity verification. Every reveal is written to the immutable audit log
 * BEFORE the value is returned.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await requireRole("SUPER_ADMIN");
    const { id } = await params;
    const doctor = await prisma.doctor.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        registrationNumber: true,
        nationalIdType: true,
        nationalIdEncrypted: true,
        nationalIdLast4: true,
      },
    });
    if (!doctor) throw new ApiError(404, "Doctor not found.", "NOT_FOUND");

    let nationalId: string;
    try {
      nationalId = decryptPII(doctor.nationalIdEncrypted);
    } catch {
      throw new ApiError(500, "The stored identity number could not be decrypted. Check PII_ENCRYPTION_KEY.", "DECRYPTION_FAILED");
    }

    await writeAudit(prisma, {
      actor: { id: actor.id, name: actor.name, role: actor.role },
      action: "PII_ACCESSED",
      entityType: "Doctor",
      entityId: doctor.id,
      summary: `${actor.name} revealed the national ID / passport number for ${doctor.fullName} (${doctor.registrationNumber}).`,
      metadata: { field: "nationalId", doctorId: doctor.id, nationalIdType: doctor.nationalIdType },
      ...requestMeta(request),
    });

    return NextResponse.json(
      {
        nationalId,
        nationalIdType: doctor.nationalIdType,
        last4: doctor.nationalIdLast4,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
