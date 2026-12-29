import { NextRequest } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { FACILITY_TYPE_LABELS, FEE_CURRENCY, REGION_NAME } from "@/lib/constants";
import {
  CLINIC_EXPORT_COLUMNS,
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
import { buildStaffClinicWhere, normalizeFacilityType, normalizeStatus } from "@/lib/queries/admin";
import { requireRole } from "@/lib/rbac";
import { exportFormatSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff: export the filtered clinic registry as CSV, XLSX or PDF (audited). */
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
      type: sp.get("type") ?? undefined,
      district: sp.get("district") ?? undefined,
    };
    const where = buildStaffClinicWhere(filters);
    const maxRows = format === "pdf" ? 400 : 5000;

    const clinics = await prisma.clinic.findMany({
      where,
      orderBy: { name: "asc" },
      take: maxRows + 1,
      select: {
        registrationNumber: true,
        name: true,
        facilityType: true,
        licenseNumber: true,
        licenseExpiryDate: true,
        verificationStatus: true,
        address: true,
        phone: true,
        email: true,
        consultationFeeMin: true,
        consultationFeeMax: true,
        createdAt: true,
        district: { select: { name: true } },
        _count: { select: { affiliations: true } },
      },
    });

    const truncated = clinics.length > maxRows;
    const selected = truncated ? clinics.slice(0, maxRows) : clinics;

    const rows: ExportRow[] = selected.map((c) => ({
      registrationNumber: c.registrationNumber,
      name: c.name,
      facilityType: FACILITY_TYPE_LABELS[c.facilityType],
      licenseNumber: c.licenseNumber,
      licenseExpiry: formatDate(c.licenseExpiryDate),
      status: statusText(c.verificationStatus),
      district: c.district.name,
      address: c.address,
      doctorCount: c._count.affiliations,
      feeRange: `${FEE_CURRENCY} ${c.consultationFeeMin.toLocaleString("en-US")}–${c.consultationFeeMax.toLocaleString("en-US")}`,
      phone: c.phone,
      email: c.email ?? "",
      createdAt: formatDate(c.createdAt),
    }));

    const title = "Clinic & Facility Registry";
    const subtitleParts = [
      REGION_NAME,
      `Generated ${formatDate(new Date())} UTC`,
      `${rows.length} record${rows.length === 1 ? "" : "s"}`,
    ];
    if (filters.status) subtitleParts.push(`Status: ${statusText(normalizeStatus(filters.status) ?? "PENDING")}`);
    if (filters.type) subtitleParts.push(`Type: ${FACILITY_TYPE_LABELS[normalizeFacilityType(filters.type)!]}`);
    if (truncated) subtitleParts.push(`first ${maxRows} shown`);
    const subtitle = subtitleParts.join(" · ");

    let buffer: Buffer;
    if (format === "xlsx") {
      buffer = await toXlsx("Clinics", `${title} — ${REGION_NAME}`, CLINIC_EXPORT_COLUMNS, rows);
    } else if (format === "pdf") {
      buffer = await toPdf({ title, subtitle, columns: CLINIC_EXPORT_COLUMNS, rows, landscape: true });
    } else {
      buffer = Buffer.from(toCsv(CLINIC_EXPORT_COLUMNS, rows), "utf8");
    }

    await writeAudit(prisma, {
      actor: { id: actor.id, name: actor.name, role: actor.role },
      action: "EXPORT_GENERATED",
      entityType: "Export",
      entityId: `clinics:${format}`,
      summary: `${actor.name} exported ${rows.length} clinic record${rows.length === 1 ? "" : "s"} as ${format.toUpperCase()}${truncated ? ` (capped at ${maxRows})` : ""}.`,
      metadata: { resource: "clinics", format, filters, rowCount: rows.length, truncated },
      ...requestMeta(request),
    });

    return binaryResponse(buffer, {
      mimeType: exportContentType(format),
      filename: exportFilename("clinics", format),
      disposition: "attachment",
      cacheControl: "private, no-store, max-age=0",
    });
  } catch (error) {
    return jsonError(error);
  }
}
