"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form";
import { FileInput } from "@/components/ui/file-input";
import {
  ClinicFields,
  clinicDraftToPayload,
  emptyClinicDraft,
  type ClinicDraft,
  type DistrictOption,
} from "@/components/forms/clinic-fields";
import { ApiClientError, apiRequest } from "@/lib/client";

/** Doctor-facing form to register a private clinic they own. */
export function NewOwnClinic({ districts }: { districts: DistrictOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ClinicDraft>(() => emptyClinicDraft());
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const err = (k: string) => errors[k]?.[0];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    setErrors({});
    if (!licenseFile) {
      setErrors({ licenseDoc: ["Upload the facility license document"] });
      setFormError("Upload the facility license document to continue.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("data", JSON.stringify(clinicDraftToPayload(draft)));
      fd.append("licenseDoc", licenseFile);
      const result = await apiRequest<{ redirectTo?: string }>("/api/clinics", { method: "POST", formData: fd });
      toast.success("Clinic registered and queued for verification");
      setOpen(false);
      setDraft(emptyClinicDraft());
      setLicenseFile(null);
      router.push(result.redirectTo ?? "/portal/clinics");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Something went wrong while registering the clinic. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> Register a private clinic
      </Button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-brand-950/45 p-3 backdrop-blur-[2px] sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="own-clinic-title"
        className="mx-auto w-full max-w-4xl rounded-2xl border border-sand-200 bg-white shadow-lift"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-t-2xl border-b border-sand-200 bg-white/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="eyebrow">Private practice</p>
            <h2 id="own-clinic-title" className="mt-1 flex items-center gap-2 font-display text-2xl text-brand-950">
              <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> Register a new clinic
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              You are recorded as the owner. The facility is reviewed separately and appears publicly once approved.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && setOpen(false)}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-sand-200 text-slate-500 hover:bg-sand-50"
            aria-label="Close clinic registration form"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <form onSubmit={onSubmit} noValidate className="p-5 sm:p-6">
          {formError ? <FormAlert tone="error" className="mb-5">{formError}</FormAlert> : null}
          <ClinicFields
            value={draft}
            onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
            districts={districts}
            errors={errors}
            idPrefix="own-clinic"
          />
          <div className="mt-5 border-t border-sand-200 pt-5">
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
          <div className="mt-6 flex flex-col-reverse gap-2 border-t border-sand-200 pt-5 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" size="lg" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Registering…
                </>
              ) : (
                <>
                  <Building2 className="h-4 w-4" aria-hidden /> Register clinic
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
