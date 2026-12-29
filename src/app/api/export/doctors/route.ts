import { NextRequest } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { REGION_NAME } from "@/lib/constants";
import {
  DOCTOR_EXPORT_COLUMNS,
  exportContentType,
  exportFilename,
  statusText,
  toCsv,
  toPdf,
  toXlsx,
  type ExportRow,
} from "@/lib/exports";
import { binaryResponse } from "@/lib/file-response";
import { formatDate } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { buildStaffDoctorWhere, normalizeStatus } from "@/lib/queries/admin";
import { requireRole } from "@/lib/rbac";
import { exportFormatSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff: export the filtered doctor registry as CSV, XLSX or PDF (audited). */
export async function GET(request: NextRequest) {
  try {
    const actor = await requireRole("SUPER_ADMIN", "REGISTRATION_OFFICER");
    const sp = request.nextUrl.searchParams;

    const formatParsed = exportFormatSchema.safeParse(sp.get("format") ?? "csv");
    if (!formatParsed.success) {
      return jsonError(new ApiError(400, "Unsupported export format. Use csv, xlsx or pdf.", "INVALID_FORMAT"));
    }
    const format = formatParsed.data;
    const filters = {
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      specialty: sp.get("specialty") ?? undefined,
      district: sp.get("district") ?? undefined,
      clinic: sp.get("clinic") ?? undefined,
    };
    const where = buildStaffDoctorWhere(filters);
    const maxRows = format === "pdf" ? 400 : 5000;

    const doctors = await prisma.doctor.findMany({
      where,
      orderBy: { fullName: "asc" },
      take: maxRows + 1,
      select: {
        id: true,
        registrationNumber: true,
        fullName: true,
        primarySpecialization: true,
        licenseNumber: true,
        licenseExpiryDate: true,
        verificationStatus: true,
        phone: true,
        email: true,
        createdAt: true,
        qualifications: {
          orderBy: [{ graduationYear: "desc" }],
          select: { title: true, institution: true, graduationYear: true },
        },
        affiliations: {
          where: { isActive: true },
          select: { clinic: { select: { name: true, verificationStatus: true } } },
        },
      },
    });

    const truncated = doctors.length > maxRows;
    const selected = truncated ? doctors.slice(0, maxRows) : doctors;

    const rows: ExportRow[] = selected.map((d) => ({
      registrationNumber: d.registrationNumber,
      fullName: d.fullName,
      specialization: d.primarySpecialization,
      licenseNumber: d.licenseNumber,
      licenseExpiry: formatDate(d.licenseExpiryDate),
      status: statusText(d.verificationStatus),
      qualifications: d.qualifications
        .map((q) => `${q.title}, ${q.institution} (${q.graduationYear})`)
        .join("; "),
      clinics: d.affiliations
        .map((a) => `${a.clinic.name}${a.clinic.verificationStatus === "VERIFIED" ? "" : ` [${statusText(a.clinic.verificationStatus)}]`}`)
        .join("; "),
      phone: d.phone,
      email: d.email ?? "",
      createdAt: formatDate(d.createdAt),
    }));

    const title = "Doctor Registry";
    const subtitleParts = [
      `${REGION_NAME}`,
      `Generated ${formatDate(new Date())} UTC`,
      `${rows.length} record${rows.length === 1 ? "" : "s"}`,
    ];
    if (filters.status) subtitleParts.push(`Status: ${statusText(normalizeStatus(filters.status) ?? "PENDING")}`);
    if (truncated) subtitleParts.push(`first ${maxRows} shown`);
    const subtitle = subtitleParts.join(" · ");

    let buffer: Buffer;
    if (format === "xlsx") {
      buffer = await toXlsx("Doctors", `${title} — ${REGION_NAME}`, DOCTOR_EXPORT_COLUMNS, rows);
    } else if (format === "pdf") {
      buffer = await toPdf({ title, subtitle, columns: DOCTOR_EXPORT_COLUMNS, rows, landscape: true });
    } else {
      buffer = Buffer.from(toCsv(DOCTOR_EXPORT_COLUMNS, rows), "utf8");
    }

    await writeAudit(prisma, {
      actor: { id: actor.id, name: actor.name, role: actor.role },
      action: "EXPORT_GENERATED",
      entityType: "Export",
      entityId: `doctors:${format}`,
      summary: `${actor.name} exported ${rows.length} doctor record${rows.length === 1 ? "" : "s"} as ${format.toUpperCase()}${truncated ? ` (capped at ${maxRows})` : ""}.`,
      metadata: { resource: "doctors", format, filters, rowCount: rows.length, truncated },
      ...requestMeta(request),
    });

    return binaryResponse(buffer, {
      mimeType: exportContentType(format),
      filename: exportFilename("doctors", format),
      disposition: "attachment",
      cacheControl: "private, no-store, max-age=0",
    });
  } catch (error) {
    return jsonError(error);
  }
}
