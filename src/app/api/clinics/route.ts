import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { getStaffClinics } from "@/lib/queries/admin";
import { requireRole, requireUser } from "@/lib/rbac";
import { createClinicRecord } from "@/lib/services/registration";
import { prepareUpload } from "@/lib/uploads";
import { clinicCreateSchema } from "@/lib/validations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff: list clinics with filters. */
export async function GET(request: NextRequest) {
  try {
    await requireRole("SUPER_ADMIN", "REGISTRATION_OFFICER");
    const sp = request.nextUrl.searchParams;
    const page = Number(sp.get("page") ?? "1");
    const pageSize = Number(sp.get("pageSize") ?? "12");
    const result = await getStaffClinics({
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      type: sp.get("type") ?? undefined,
      district: sp.get("district") ?? undefined,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 12,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}

/**
 * Register a clinic (multipart).
 * Fields: data (JSON string per clinicCreateSchema), licenseDoc (PDF/JPG/PNG/WEBP).
 *  - Staff: may link any doctor via doctorId + linkRole.
 *  - Doctors: register their own private clinic; ownership is forced to their
 *    own record (any supplied doctorId/linkRole is ignored).
 */
export async function POST(request: Request) {
  try {
    const actor = await requireUser();
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Submission must be sent as multipart form data.", code: "INVALID_FORM_DATA" },
        { status: 400 },
      );
    }
    const raw = form.get("data");
    if (typeof raw !== "string") {
      return NextResponse.json({ error: "Missing clinic payload.", code: "INVALID_FORM_DATA" }, { status: 400 });
    }
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Clinic payload is not valid JSON.", code: "INVALID_FORM_DATA" }, { status: 400 });
    }
    const parsed = clinicCreateSchema.parse(json);

    let ownerDoctorId: string | null = parsed.doctorId || null;
    let linkRole = parsed.linkRole;
    let linkSchedule = parsed.linkSchedule ?? null;
    let redirectTo = actor.role === "SUPER_ADMIN" ? "/admin/clinics" : "/officer/clinics";

    if (actor.role === "DOCTOR") {
      const doctor = await prisma.doctor.findUnique({
        where: { userId: actor.id },
        select: { id: true, verificationStatus: true },
      });
      if (!doctor) {
        return NextResponse.json(
          {
            error: "Your account is not linked to a doctor profile, so you cannot register a clinic.",
            code: "FORBIDDEN",
          },
          { status: 403 },
        );
      }
      if (doctor.verificationStatus === "SUSPENDED") {
        return NextResponse.json(
          {
            error: "Your doctor record is suspended. Contact the Regional Health Authority before registering a clinic.",
            code: "RECORD_SUSPENDED",
          },
          { status: 403 },
        );
      }
      ownerDoctorId = doctor.id;
      linkRole = "OWNER";
      linkSchedule = null;
      redirectTo = "/portal/clinics";
    }

    const licenseDoc = await prepareUpload(form.get("licenseDoc"), {
      field: "licenseDoc",
      label: "Facility license document",
    });

    const result = await createClinicRecord({
      clinic: parsed,
      licenseDoc,
      actor,
      ownerDoctorId,
      linkRole,
      linkSchedule,
      meta: requestMeta(request),
    });
    redirectTo = actor.role === "SUPER_ADMIN" ? `/admin/clinics/${result.id}` : actor.role === "REGISTRATION_OFFICER" ? `/officer/clinics/${result.id}` : redirectTo;

    return NextResponse.json(
      {
        clinic: result,
        redirectTo,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
