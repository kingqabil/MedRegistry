"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { ApiClientError, apiRequest, splitList } from "@/lib/client";
import {
  COMMON_LANGUAGES,
  GENDER_LABELS,
  GENDERS,
  SPECIALTIES,
  type Gender,
} from "@/lib/constants";
import { cn } from "@/lib/format";

export interface DoctorProfileValues {
  fullName: string;
  gender: Gender;
  dateOfBirth: string;
  phone: string;
  email: string;
  primarySpecialization: string;
  subSpecialties: string[];
  biography: string;
  languages: string[];
  yearsOfExperience: number | null;
  licenseNumber: string;
  licenseIssueDate: string;
  licenseExpiryDate: string;
  isAcceptingPatients: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+0-9()\-\s]{7,22}$/;
const LICENSE_RE = /^[A-Z0-9][A-Z0-9/-]{3,39}$/;

/**
 * Profile editor shared by the doctor portal and staff edit screens.
 * Non-admin saves reset the record to PENDING for re-verification; admin
 * saves are applied without resetting verification state.
 */
export function DoctorProfileForm({
  doctorId,
  initial,
  role,
  redirectTo,
}: {
  doctorId: string;
  initial: DoctorProfileValues;
  /** Role of the editor. SUPER_ADMIN edits do not reset verification. */
  role: "SUPER_ADMIN" | "REGISTRATION_OFFICER" | "DOCTOR";
  redirectTo?: string;
}) {
  const router = useRouter();
  const [values, setValues] = useState<DoctorProfileValues>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const err = (k: string) => errors[k]?.[0];
  const set = <K extends keyof DoctorProfileValues>(key: K, value: DoctorProfileValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  function toggleLanguage(lang: string) {
    setValues((v) => ({
      ...v,
      languages: v.languages.includes(lang) ? v.languages.filter((l) => l !== lang) : [...v.languages, lang],
    }));
  }

  function validate(): Record<string, string[]> {
    const e: Record<string, string[]> = {};
    const put = (k: string, m: string) => {
      if (!e[k]) e[k] = [m];
    };
    const name = values.fullName.trim();
    if (name.length < 3) put("fullName", "Enter the doctor's full name");
    else if (!/^[A-Za-z][A-Za-z.'\-\s]+$/.test(name) || name.length > 120) put("fullName", "Use letters, spaces, hyphens and apostrophes only");
    if (!values.dateOfBirth) put("dateOfBirth", "Enter the date of birth");
    else if (new Date(`${values.dateOfBirth}T00:00:00Z`).getTime() >= Date.now()) put("dateOfBirth", "Date of birth must be in the past");
    if (!PHONE_RE.test(values.phone.trim())) put("phone", "Enter a valid phone number (7–22 digits)");
    if (values.email.trim() && !EMAIL_RE.test(values.email.trim())) put("email", "Enter a valid email address");
    if (values.primarySpecialization.trim().length < 2) put("primarySpecialization", "Choose a primary specialization");
    if (values.yearsOfExperience !== null) {
      const y = Number(values.yearsOfExperience);
      if (!Number.isInteger(y) || y < 0 || y > 70) put("yearsOfExperience", "Enter a whole number between 0 and 70");
    }
    if (values.biography.length > 1500) put("biography", "Keep the biography under 1500 characters");
    const ln = values.licenseNumber.trim().toUpperCase();
    if (!LICENSE_RE.test(ln)) put("licenseNumber", "Use 4–40 letters, numbers, hyphens or slashes");
    if (!values.licenseIssueDate) put("licenseIssueDate", "Select the issue date");
    if (!values.licenseExpiryDate) put("licenseExpiryDate", "Select the expiry date");
    if (values.licenseIssueDate && values.licenseExpiryDate && values.licenseExpiryDate < values.licenseIssueDate) {
      put("licenseExpiryDate", "Expiry date must be on or after the issue date");
    }
    return e;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    const local = validate();
    if (Object.keys(local).length > 0) {
      setErrors(local);
      setFormError("Please fix the highlighted fields before saving.");
      return;
    }
    setErrors({});

    const payload = {
      fullName: values.fullName.trim(),
      gender: values.gender,
      dateOfBirth: values.dateOfBirth,
      phone: values.phone.trim(),
      ...(values.email.trim() ? { email: values.email.trim() } : {}),
      primarySpecialization: values.primarySpecialization.trim(),
      subSpecialties: values.subSpecialties.map((s) => s.trim()).filter(Boolean),
      biography: values.biography.trim() || null,
      languages: values.languages.length > 0 ? values.languages : ["English"],
      yearsOfExperience: values.yearsOfExperience === null ? null : Number(values.yearsOfExperience),
      licenseNumber: values.licenseNumber.trim().toUpperCase(),
      licenseIssueDate: values.licenseIssueDate,
      licenseExpiryDate: values.licenseExpiryDate,
      isAcceptingPatients: values.isAcceptingPatients,
    };

    setSubmitting(true);
    try {
      await apiRequest(`/api/doctors/${doctorId}`, { method: "PATCH", json: payload });
      toast.success(
        role === "SUPER_ADMIN"
          ? "Profile updated"
          : "Profile updated and sent for re-verification",
      );
      if (redirectTo) {
        router.push(redirectTo);
      } else {
        router.refresh();
        setSubmitting(false);
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Could not save your changes. Please try again.");
      }
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {formError ? <FormAlert tone="error">{formError}</FormAlert> : null}
      {role !== "SUPER_ADMIN" ? (
        <FormAlert tone="warning">
          <span className="font-semibold">Saving changes triggers re-verification.</span> The record returns to the Authority&apos;s review
          queue before any updated details appear publicly. Toggling patient availability on its own never resets verification.
        </FormAlert>
      ) : null}

      <section className="card-surface p-5 sm:p-6">
        <h2 className="font-display text-xl text-brand-950">Personal details</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="pf-name" error={err("fullName")} required className="sm:col-span-2">
            <Input id="pf-name" value={values.fullName} onChange={(e) => set("fullName", e.target.value)} aria-invalid={Boolean(err("fullName")) || undefined} />
          </Field>
          <Field label="Gender" htmlFor="pf-gender" error={err("gender")} required>
            <Select id="pf-gender" value={values.gender} onChange={(e) => set("gender", e.target.value as Gender)}>
              {GENDERS.map((g) => (
                <option key={g} value={g}>{GENDER_LABELS[g]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Date of birth" htmlFor="pf-dob" error={err("dateOfBirth")} required>
            <Input id="pf-dob" type="date" value={values.dateOfBirth} onChange={(e) => set("dateOfBirth", e.target.value)} aria-invalid={Boolean(err("dateOfBirth")) || undefined} />
          </Field>
          <Field label="Phone" htmlFor="pf-phone" error={err("phone")} required>
            <Input id="pf-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={Boolean(err("phone")) || undefined} />
          </Field>
          <Field label="Professional email (optional)" htmlFor="pf-email" error={err("email")} hint="Shown on the public profile when provided">
            <Input id="pf-email" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} aria-invalid={Boolean(err("email")) || undefined} />
          </Field>
        </div>
      </section>

      <section className="card-surface p-5 sm:p-6">
        <h2 className="font-display text-xl text-brand-950">Professional profile</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Primary specialization" htmlFor="pf-spec" error={err("primarySpecialization")} required>
            <Input id="pf-spec" list="pf-spec-list" value={values.primarySpecialization} onChange={(e) => set("primarySpecialization", e.target.value)} aria-invalid={Boolean(err("primarySpecialization")) || undefined} />
            <datalist id="pf-spec-list">
              {SPECIALTIES.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field label="Years of experience" htmlFor="pf-years" error={err("yearsOfExperience")}>
            <Input
              id="pf-years"
              type="number"
              min={0}
              max={70}
              value={values.yearsOfExperience ?? ""}
              onChange={(e) => set("yearsOfExperience", e.target.value === "" ? null : Number(e.target.value))}
              aria-invalid={Boolean(err("yearsOfExperience")) || undefined}
            />
          </Field>
          <Field label="Sub-specialties" htmlFor="pf-subs" hint="Separate with commas" className="sm:col-span-2">
            <Input
              id="pf-subs"
              value={values.subSpecialties.join(", ")}
              onChange={(e) => set("subSpecialties", splitList(e.target.value))}
              placeholder="e.g. Interventional Cardiology, Echocardiography"
            />
          </Field>
          <div className="sm:col-span-2">
            <p className="text-[13px] font-semibold text-brand-950">Languages spoken</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Languages spoken">
              {Array.from(new Set([...COMMON_LANGUAGES, ...values.languages])).map((lang) => {
                const active = values.languages.includes(lang);
                return (
                  <button
                    key={lang}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleLanguage(lang)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                      active ? "border-brand-700 bg-brand-700 text-white" : "border-sand-300 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-800",
                    )}
                  >
                    {lang}
                  </button>
                );
              })}
            </div>
          </div>
          <Field label="Biography" htmlFor="pf-bio" error={err("biography")} hint={`${values.biography.length}/1500 characters`} className="sm:col-span-2">
            <Textarea id="pf-bio" rows={5} maxLength={1500} value={values.biography} onChange={(e) => set("biography", e.target.value)} />
          </Field>
        </div>
      </section>

      <section className="card-surface p-5 sm:p-6">
        <h2 className="font-display text-xl text-brand-950">Medical licence</h2>
        <p className="mt-1 text-sm text-slate-600">Keep these details current — the Authority checks the expiry date for renewal alerts.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="License number" htmlFor="pf-license" error={err("licenseNumber")} required>
            <Input id="pf-license" value={values.licenseNumber} onChange={(e) => set("licenseNumber", e.target.value.toUpperCase())} className="font-mono uppercase" aria-invalid={Boolean(err("licenseNumber")) || undefined} />
          </Field>
          <Field label="Issue date" htmlFor="pf-lissue" error={err("licenseIssueDate")} required>
            <Input id="pf-lissue" type="date" value={values.licenseIssueDate} onChange={(e) => set("licenseIssueDate", e.target.value)} aria-invalid={Boolean(err("licenseIssueDate")) || undefined} />
          </Field>
          <Field label="Expiry date" htmlFor="pf-lexpiry" error={err("licenseExpiryDate")} required>
            <Input id="pf-lexpiry" type="date" value={values.licenseExpiryDate} onChange={(e) => set("licenseExpiryDate", e.target.value)} aria-invalid={Boolean(err("licenseExpiryDate")) || undefined} />
          </Field>
        </div>
        <div className="mt-4">
          <Checkbox
            checked={values.isAcceptingPatients}
            onChange={(e) => set("isAcceptingPatients", e.target.checked)}
            label={
              <span>
                <span className="font-semibold text-brand-950">Accepting new patients</span>
                <span className="block text-xs text-slate-500">Shown on the public profile. Changing this alone does not reset verification.</span>
              </span>
            }
          />
        </div>
      </section>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Saving…
            </>
          ) : (
            <>
              <Save className="h-4 w-4" aria-hidden /> Save changes
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
