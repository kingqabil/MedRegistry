import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { getStaffDoctors } from "@/lib/queries/admin";
import { requireRole } from "@/lib/rbac";
import { createDoctorRegistration } from "@/lib/services/registration";
import { parseRegistrationRequest } from "@/lib/services/registration-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Staff: list all doctors with filters. */
export async function GET(request: NextRequest) {
  try {
    await requireRole("SUPER_ADMIN", "REGISTRATION_OFFICER");
    const sp = request.nextUrl.searchParams;
    const page = Number(sp.get("page") ?? "1");
    const pageSize = Number(sp.get("pageSize") ?? "12");
    const result = await getStaffDoctors({
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      specialty: sp.get("specialty") ?? undefined,
      district: sp.get("district") ?? undefined,
      clinic: sp.get("clinic") ?? undefined,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 12,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}

/** Staff: register a doctor (multipart). Optional portal account creation via data.account. */
export async function POST(request: Request) {
  try {
    const actor = await requireRole("SUPER_ADMIN", "REGISTRATION_OFFICER");
    const { data, files } = await parseRegistrationRequest(request, "staff");
    const result = await createDoctorRegistration({
      data,
      files,
      mode: "staff",
      actor,
      meta: requestMeta(request),
    });
    return NextResponse.json(
      {
        doctor: result,
        redirectTo: actor.role === "SUPER_ADMIN" ? `/admin/doctors/${result.id}` : `/officer/doctors/${result.id}`,
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
