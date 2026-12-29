import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { requireUser } from "@/lib/rbac";
import { addQualification } from "@/lib/services/records";
import { prepareUpload } from "@/lib/uploads";
import { qualificationInputSchema } from "@/lib/validations";

export const runtime = "nodejs";

/** Add a qualification (multipart: title, institution, country, graduationYear, file). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError(400, "Request must be multipart form data.", "INVALID_FORM_DATA");
    }
    const data = qualificationInputSchema.parse({
      title: form.get("title"),
      institution: form.get("institution"),
      country: form.get("country"),
      graduationYear: form.get("graduationYear"),
    });
    const file = await prepareUpload(form.get("file"), { field: "file", label: "Certificate document" });

    const qualification = await addQualification({
      doctorId: id,
      data,
      file,
      actor: user,
      meta: requestMeta(request),
    });

    return NextResponse.json(
      {
        qualification: {
          id: qualification.id,
          title: qualification.title,
          institution: qualification.institution,
          country: qualification.country,
          graduationYear: qualification.graduationYear,
          status: qualification.status,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
