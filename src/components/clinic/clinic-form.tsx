"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { FileInput } from "@/components/ui/file-input";
import {
  ClinicFields,
  clinicDraftToPayload,
  emptyClinicDraft,
  type ClinicDraft,
  type DistrictOption,
} from "@/components/forms/clinic-fields";
import { ApiClientError, apiRequest } from "@/lib/client";
import { AFFILIATION_ROLES, AFFILIATION_ROLE_LABELS, type AffiliationRole } from "@/lib/constants";

export interface DoctorOption {
  id: string;
  fullName: string;
  registrationNumber: string;
  primarySpecialization: string;
}

export function ClinicForm({
  mode,
  clinicId,
  initialDraft,
  districts,
  doctorOptions = [],
  redirectAfter,
  cancelHref,
  initialDoctorId = "",
}: {
  mode: "create" | "edit";
  clinicId?: string;
  initialDraft?: ClinicDraft;
  districts: DistrictOption[];
  doctorOptions?: DoctorOption[];
  redirectAfter: string;
  cancelHref: string;
  initialDoctorId?: string;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<ClinicDraft>(initialDraft ?? emptyClinicDraft());
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [doctorId, setDoctorId] = useState(initialDoctorId);
  const [linkRole, setLinkRole] = useState<AffiliationRole>("OWNER");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const err = (k: string) => errors[k]?.[0];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setErrors({});

    if (mode === "create" && !licenseFile) {
      setErrors({ licenseDoc: ["Upload the facility license document"] });
      setFormError("Upload the facility license document to continue.");
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "create") {
        const formData = new FormData();
        formData.append(
          "data",
          JSON.stringify({
            ...clinicDraftToPayload(draft),
            ...(doctorId ? { doctorId, linkRole } : {}),
          }),
        );
        formData.append("licenseDoc", licenseFile as File);
        const result = await apiRequest<{ redirectTo?: string }>("/api/clinics", { method: "POST", formData });
        toast.success("Clinic registered and queued for verification");
        router.push(result.redirectTo ?? redirectAfter);
      } else {
        await apiRequest(`/api/clinics/${clinicId}`, { method: "PATCH", json: clinicDraftToPayload(draft) });
        toast.success("Clinic updated");
        router.push(redirectAfter);
      }
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="card-surface p-5 sm:p-7">
      {formError ? <FormAlert tone="error" className="mb-5">{formError}</FormAlert> : null}

      <ClinicFields
        value={draft}
        onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
        districts={districts}
        errors={errors}
        idPrefix={mode === "create" ? "new-clinic" : "edit-clinic"}
      />

      {mode === "create" ? (
        <div className="mt-6 grid gap-4 border-t border-sand-200 pt-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FileInput
              label="Facility license document"
              file={licenseFile}
              onChange={(f) => {
                setLicenseFile(f);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.licenseDoc;
                  return next;
                });
              }}
              error={err("licenseDoc")}
              required
            />
          </div>
          {doctorOptions.length > 0 ? (
            <>
              <Field label="Link an existing doctor (optional)" htmlFor="clinic-doctor" error={err("doctorId")} hint="The doctor is linked to this facility from the moment it is registered.">
                <Select id="clinic-doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                  <option value="">No doctor linked yet</option>
                  {doctorOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName} — {d.registrationNumber} ({d.primarySpecialization})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Affiliation role" htmlFor="clinic-doctor-role">
                <Select id="clinic-doctor-role" value={linkRole} onChange={(e) => setLinkRole(e.target.value as AffiliationRole)} disabled={!doctorId}>
                  {AFFILIATION_ROLES.map((r) => (
                    <option key={r} value={r}>{AFFILIATION_ROLE_LABELS[r]}</option>
                  ))}
                </Select>
              </Field>
            </>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 flex flex-col-reverse gap-2 border-t border-sand-200 pt-5 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={() => router.push(cancelHref)} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> {mode === "create" ? "Registering…" : "Saving…"}
            </>
          ) : (
            <>
              <Save className="h-4 w-4" aria-hidden /> {mode === "create" ? "Register clinic" : "Save changes"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
