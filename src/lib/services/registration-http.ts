import { ApiError } from "../api";
import { prepareUpload, type PreparedUpload } from "../uploads";
import { doctorRegistrationSchema, type DoctorRegistrationInput } from "../validations";
import type { RegistrationFiles, RegistrationMode } from "./registration";

/**
 * Parses a multipart registration submission:
 *   data                – JSON string validated by doctorRegistrationSchema
 *   nationalIdDoc       – PDF/JPG/PNG/WEBP
 *   licenseDoc          – PDF/JPG/PNG/WEBP
 *   photo               – optional image (profile photo)
 *   qualificationDoc_i  – certificate for qualifications[i]
 *   clinicLicenseDoc_i  – facility license for newClinics[i]
 */
export async function parseRegistrationRequest(
  request: Request,
  mode: RegistrationMode,
): Promise<{ data: DoctorRegistrationInput; files: RegistrationFiles }> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new ApiError(400, "Submission must be sent as multipart form data.", "INVALID_FORM_DATA");
  }

  const raw = form.get("data");
  if (typeof raw !== "string") {
    throw new ApiError(400, "Missing registration payload.", "INVALID_FORM_DATA");
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Registration payload is not valid JSON.", "INVALID_FORM_DATA");
  }

  const data = doctorRegistrationSchema.parse(json);
  if (mode === "self" && !data.account) {
    throw new ApiError(422, "An account email and password are required.", "VALIDATION_ERROR", {
      fieldErrors: { "account.email": ["Enter an email address"], "account.password": ["Create a password"] },
    });
  }

  const nationalIdDoc = await prepareUpload(form.get("nationalIdDoc"), {
    field: "nationalIdDoc",
    label: "National ID / passport document",
  });
  const licenseDoc = await prepareUpload(form.get("licenseDoc"), {
    field: "licenseDoc",
    label: "Medical license document",
  });

  const photoInput = form.get("photo");
  let photo: PreparedUpload | undefined;
  if (photoInput instanceof File && photoInput.size > 0) {
    photo = await prepareUpload(photoInput, { field: "photo", label: "Profile photo", imagesOnly: true });
  }

  const qualificationDocs: PreparedUpload[] = [];
  for (let i = 0; i < data.qualifications.length; i += 1) {
    qualificationDocs.push(
      await prepareUpload(form.get(`qualificationDoc_${i}`), {
        field: `qualificationDoc_${i}`,
        label: `Certificate for qualification ${i + 1}`,
      }),
    );
  }

  const newClinicLicenseDocs: PreparedUpload[] = [];
  for (let i = 0; i < data.newClinics.length; i += 1) {
    newClinicLicenseDocs.push(
      await prepareUpload(form.get(`clinicLicenseDoc_${i}`), {
        field: `clinicLicenseDoc_${i}`,
        label: `License document for new clinic ${i + 1}`,
      }),
    );
  }

  return { data, files: { nationalIdDoc, licenseDoc, photo, qualificationDocs, newClinicLicenseDocs } };
}
