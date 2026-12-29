"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CircleAlert,
  GraduationCap,
  Loader2,
  Plus,
  Send,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { FileInput } from "@/components/ui/file-input";
import { ScheduleFields } from "@/components/forms/schedule-fields";
import {
  ClinicFields,
  clinicDraftToPayload,
  emptyClinicDraft,
  type ClinicDraft,
  type DistrictOption,
} from "@/components/forms/clinic-fields";
import { ApiClientError, apiRequest, splitList } from "@/lib/client";
import {
  AFFILIATION_ROLES,
  AFFILIATION_ROLE_LABELS,
  COMMON_COUNTRIES,
  COMMON_LANGUAGES,
  FACILITY_TYPE_LABELS,
  GENDER_LABELS,
  GENDERS,
  SPECIALTIES,
  type AffiliationRole,
  type FacilityType,
} from "@/lib/constants";
import { cn, formatFileSize } from "@/lib/format";

type StepId = "account" | "personal" | "licence" | "clinics" | "review";

const STEP_META: Record<StepId, { label: string; blurb: string }> = {
  account: { label: "Portal account", blurb: "Sign-in details for the doctor portal" },
  personal: { label: "Personal details", blurb: "Identity, contact and specialty" },
  licence: { label: "Licence & qualifications", blurb: "Medical licence, degrees and documents" },
  clinics: { label: "Clinics & schedule", blurb: "Optional: link or register facilities" },
  review: { label: "Review & submit", blurb: "Check everything, consent and submit" },
};

const STEP_ICONS: Record<StepId, typeof UserRound> = {
  account: ShieldCheck,
  personal: UserRound,
  licence: GraduationCap,
  clinics: Building2,
  review: Send,
};

interface QualificationDraft {
  title: string;
  institution: string;
  country: string;
  graduationYear: string;
  file: File | null;
}

interface ClinicLinkDraft {
  key: string;
  clinicId: string;
  role: "VISITING_CONSULTANT" | "FULL_TIME_PRACTITIONER";
  useSchedule: boolean;
  days: string[];
  start: string;
  end: string;
}

interface NewClinicDraft {
  key: string;
  draft: ClinicDraft;
  file: File | null;
}

interface VerifiedClinicOption {
  id: string;
  name: string;
  facilityType: string;
  address: string;
  district: { name: string };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LICENSE_RE = /^[A-Z0-9][A-Z0-9/-]{3,39}$/;
const PHONE_RE = /^[+0-9()\-\s]{7,22}$/;
const ID_RE = /^[A-Za-z0-9-]+$/;
const NAME_RE = /^[A-Za-z][A-Za-z.'\-\s]+$/;

function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return "Use at least 8 characters";
  if (!/[A-Z]/.test(pw)) return "Include at least one uppercase letter";
  if (!/[a-z]/.test(pw)) return "Include at least one lowercase letter";
  if (!/[0-9]/.test(pw)) return "Include at least one number";
  return null;
}

function emptyQualification(): QualificationDraft {
  return { title: "", institution: "", country: "Pakistan", graduationYear: "", file: null };
}

function key() {
  return Math.random().toString(36).slice(2, 10);
}

export function DoctorRegistrationWizard({
  mode,
  districts,
  verifiedClinics,
}: {
  mode: "self" | "staff";
  districts: DistrictOption[];
  verifiedClinics: VerifiedClinicOption[];
}) {
  const router = useRouter();
  const steps: StepId[] = mode === "self" ? ["account", "personal", "licence", "clinics", "review"] : ["personal", "licence", "clinics", "review"];
  const [stepIndex, setStepIndex] = useState(0);
  const [maxVisited, setMaxVisited] = useState(0);
  const step = steps[stepIndex];
  const topRef = useRef<HTMLDivElement>(null);

  // ── Form state ─────────────────────────────────────────────────────────────
  const [account, setAccount] = useState({ email: "", password: "", confirm: "" });
  const [personal, setPersonal] = useState({
    fullName: "",
    gender: "",
    dateOfBirth: "",
    nationalIdType: "NATIONAL_ID",
    nationalId: "",
    phone: "",
    email: "",
    primarySpecialization: "",
    subSpecialties: "",
    yearsOfExperience: "",
    biography: "",
  });
  const [languages, setLanguages] = useState<string[]>(["English"]);
  const [license, setLicense] = useState({
    licenseNumber: "",
    licenseIssueDate: "",
    licenseExpiryDate: "",
    isAcceptingPatients: true,
  });
  const [nationalIdDoc, setNationalIdDoc] = useState<File | null>(null);
  const [licenseDoc, setLicenseDoc] = useState<File | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [qualifications, setQualifications] = useState<QualificationDraft[]>([emptyQualification()]);
  const [links, setLinks] = useState<ClinicLinkDraft[]>([]);
  const [newClinics, setNewClinics] = useState<NewClinicDraft[]>([]);
  const [staffAccount, setStaffAccount] = useState({ enabled: false, email: "", password: "" });
  const [consent, setConsent] = useState(false);

  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const err = (k: string) => errors[k]?.[0];

  function goTo(index: number) {
    setStepIndex(index);
    setMaxVisited((m) => Math.max(m, index));
    window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const currentIndexFor = (id: StepId) => steps.indexOf(id);

  // ── Client-side validation ─────────────────────────────────────────────────
  function validateStep(id: StepId): Record<string, string[]> {
    const e: Record<string, string[]> = {};
    const put = (k: string, message: string) => {
      if (!e[k]) e[k] = [message];
    };

    if (id === "account") {
      if (!account.email.trim()) put("account.email", "Enter an email address");
      else if (!EMAIL_RE.test(account.email.trim())) put("account.email", "Enter a valid email address");
      const pw = passwordProblem(account.password);
      if (!account.password) put("account.password", "Create a password");
      else if (pw) put("account.password", pw);
      if (account.confirm !== account.password) put("account.confirm", "Passwords do not match");
    }

    if (id === "personal") {
      const name = personal.fullName.trim();
      if (name.length < 3) put("fullName", "Enter the doctor's full name");
      else if (!NAME_RE.test(name) || name.length > 120) put("fullName", "Use letters, spaces, hyphens and apostrophes only");
      if (!personal.gender) put("gender", "Choose a gender");
      if (!personal.dateOfBirth) put("dateOfBirth", "Enter the date of birth");
      else if (new Date(`${personal.dateOfBirth}T00:00:00Z`).getTime() >= Date.now()) put("dateOfBirth", "Date of birth must be in the past");
      const nid = personal.nationalId.trim();
      if (nid.length < 5) put("nationalId", "Enter the national ID or passport number");
      else if (!ID_RE.test(nid) || nid.length > 24) put("nationalId", "Use 5–24 letters, numbers and hyphens only");
      if (!PHONE_RE.test(personal.phone.trim())) put("phone", "Enter a valid phone number (7–22 digits)");
      if (personal.email.trim() && !EMAIL_RE.test(personal.email.trim())) put("email", "Enter a valid email address");
      if (personal.primarySpecialization.trim().length < 2) put("primarySpecialization", "Choose a primary specialization");
      if (personal.yearsOfExperience !== "") {
        const y = Number(personal.yearsOfExperience);
        if (!Number.isInteger(y) || y < 0 || y > 70) put("yearsOfExperience", "Enter a whole number between 0 and 70");
      }
      if (personal.biography.length > 1500) put("biography", "Keep the biography under 1500 characters");
    }

    if (id === "licence") {
      const ln = license.licenseNumber.trim().toUpperCase();
      if (!ln) put("licenseNumber", "Enter the medical license number");
      else if (!LICENSE_RE.test(ln)) put("licenseNumber", "Use 4–40 letters, numbers, hyphens or slashes");
      if (!license.licenseIssueDate) put("licenseIssueDate", "Select the issue date");
      if (!license.licenseExpiryDate) put("licenseExpiryDate", "Select the expiry date");
      if (license.licenseIssueDate && license.licenseExpiryDate && license.licenseExpiryDate < license.licenseIssueDate) {
        put("licenseExpiryDate", "Expiry date must be on or after the issue date");
      }
      if (!nationalIdDoc) put("nationalIdDoc", `${personal.nationalIdType === "PASSPORT" ? "Passport" : "National ID"} document is required`);
      if (!licenseDoc) put("licenseDoc", "Medical license document is required");
      if (qualifications.length === 0) put("qualifications", "Add at least one qualification");
      if (qualifications.length > 8) put("qualifications", "You can add up to 8 qualifications");
      qualifications.forEach((q, i) => {
        if (q.title.trim().length < 2) put(`qualifications.${i}.title`, "Enter the degree or certification title");
        if (q.institution.trim().length < 2) put(`qualifications.${i}.institution`, "Enter the issuing institution");
        if (q.country.trim().length < 2) put(`qualifications.${i}.country`, "Enter the country");
        const year = Number(q.graduationYear);
        const currentYear = new Date().getUTCFullYear();
        if (!q.graduationYear || !Number.isInteger(year) || year < 1950 || year > currentYear + 1) {
          put(`qualifications.${i}.graduationYear`, `Enter a year between 1950 and ${currentYear + 1}`);
        }
        if (!q.file) put(`qualifications.${i}.file`, "Upload the certificate for this qualification");
      });
    }

    if (id === "clinics") {
      const seen = new Set<string>();
      links.forEach((l, i) => {
        if (!l.clinicId) put(`existingClinics.${i}.clinicId`, "Choose a verified clinic");
        else if (seen.has(l.clinicId)) put(`existingClinics.${i}.clinicId`, "This clinic is already linked above");
        seen.add(l.clinicId);
        if (l.useSchedule) {
          if (l.days.length === 0) put(`existingClinics.${i}.schedule.days`, "Choose at least one consultation day");
          if (l.end <= l.start) put(`existingClinics.${i}.schedule.end`, "End time must be after start time");
        }
      });
      if (newClinics.length > 5) put("newClinics", "You can add up to 5 new clinics");
      newClinics.forEach((c, i) => {
        const p = `newClinics.${i}`;
        const d = c.draft;
        if (d.name.trim().length < 2) put(`${p}.name`, "Enter the clinic or facility name");
        if (!LICENSE_RE.test(d.licenseNumber.trim().toUpperCase())) put(`${p}.licenseNumber`, "Use 4–40 letters, numbers, hyphens or slashes");
        if (!d.districtId) put(`${p}.districtId`, "Choose a district");
        if (d.address.trim().length < 5) put(`${p}.address`, "Enter the physical address");
        if (!PHONE_RE.test(d.phone.trim())) put(`${p}.phone`, "Enter a valid phone number (7–22 digits)");
        if (d.email.trim() && !EMAIL_RE.test(d.email.trim())) put(`${p}.email`, "Enter a valid email address");
        const lat = Number(d.latitude);
        const lng = Number(d.longitude);
        if (d.latitude === "" || !Number.isFinite(lat) || lat < -90 || lat > 90) put(`${p}.latitude`, "Enter a latitude between -90 and 90");
        if (d.longitude === "" || !Number.isFinite(lng) || lng < -180 || lng > 180) put(`${p}.longitude`, "Enter a longitude between -180 and 180");
        if (d.openTime && d.closeTime && d.closeTime <= d.openTime) put(`${p}.closeTime`, "Closing time must be after opening time");
        if (d.openDays.length === 0) put(`${p}.openDays`, "Choose at least one open day");
        const feeMin = Number(d.consultationFeeMin);
        const feeMax = Number(d.consultationFeeMax);
        if (d.consultationFeeMin === "" || !Number.isInteger(feeMin) || feeMin < 0) put(`${p}.consultationFeeMin`, "Enter a whole fee of 0 or more");
        if (d.consultationFeeMax === "" || !Number.isInteger(feeMax) || feeMax < 0) put(`${p}.consultationFeeMax`, "Enter a whole fee of 0 or more");
        else if (feeMax < feeMin) put(`${p}.consultationFeeMax`, "Maximum fee must be at least the minimum fee");
        if (!d.licenseIssueDate) put(`${p}.licenseIssueDate`, "Select the issue date");
        if (!d.licenseExpiryDate) put(`${p}.licenseExpiryDate`, "Select the expiry date");
        else if (d.licenseIssueDate && d.licenseExpiryDate < d.licenseIssueDate) put(`${p}.licenseExpiryDate`, "Expiry date must be on or after the issue date");
        if (!c.file) put(`${p}.licenseDoc`, "Upload the facility license document");
      });
    }

    if (id === "review") {
      if (mode === "staff" && staffAccount.enabled) {
        if (!EMAIL_RE.test(staffAccount.email.trim())) put("account.email", "Enter a valid email for the portal account");
        const pw = passwordProblem(staffAccount.password);
        if (!staffAccount.password) put("account.password", "Create a password");
        else if (pw) put("account.password", pw);
      }
      if (!consent) put("consent", "Confirm that the information provided is accurate");
    }

    return e;
  }

  function clearErrorsFor(prefixes: string[]) {
    setErrors((prev) => {
      const next: Record<string, string[]> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (!prefixes.some((p) => k === p || k.startsWith(`${p}.`))) next[k] = v;
      }
      return next;
    });
  }

  function handleNext() {
    setFormError(null);
    const e = validateStep(step);
    if (Object.keys(e).length > 0) {
      setErrors((prev) => ({ ...prev, ...e }));
      return;
    }
    clearErrorsFor([step]);
    goTo(Math.min(steps.length - 1, stepIndex + 1));
  }

  function handleBack() {
    setFormError(null);
    if (stepIndex > 0) goTo(stepIndex - 1);
  }

  function stepForErrorKey(k: string): StepId {
    const root = k.split(".")[0];
    if (root === "account") return mode === "self" ? "account" : "review";
    if (["fullName", "gender", "dateOfBirth", "nationalIdType", "nationalId", "phone", "email", "primarySpecialization", "subSpecialties", "biography", "languages", "yearsOfExperience"].includes(root)) {
      return "personal";
    }
    if (["qualifications", "licenseNumber", "licenseIssueDate", "licenseExpiryDate", "isAcceptingPatients", "nationalIdDoc", "licenseDoc", "photo"].includes(root)) {
      return "licence";
    }
    if (["existingClinics", "newClinics"].includes(root)) return "clinics";
    return "review";
  }

  const allErrors = useMemo(() => {
    const out: string[] = [];
    for (const [k, list] of Object.entries(errors)) {
      for (const message of list ?? []) {
        const text = `${humanKey(k)}: ${message}`;
        if (!out.includes(text)) out.push(text);
      }
    }
    return out;
  }, [errors]);

  function humanKey(k: string) {
    const labels: Record<string, string> = {
      "account.email": "Account email",
      "account.password": "Account password",
      "account.confirm": "Confirm password",
      nationalIdDoc: "ID document",
      licenseDoc: "License document",
      photo: "Profile photo",
      consent: "Declaration",
      qualifications: "Qualifications",
      existingClinics: "Linked clinics",
      newClinics: "New clinics",
    };
    if (labels[k]) return labels[k];
    const parts = k.split(".");
    return parts
      .map((p) => (/^\d+$/.test(p) ? `#${Number(p) + 1}` : p.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())))
      .join(" ");
  }

  // ── Dynamic rows ───────────────────────────────────────────────────────────
  function updateQualification(index: number, patch: Partial<QualificationDraft>) {
    setQualifications((list) => list.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }

  function addLink() {
    setLinks((list) => [
      ...list,
      { key: key(), clinicId: "", role: "FULL_TIME_PRACTITIONER", useSchedule: false, days: ["Mon", "Wed", "Fri"], start: "10:00", end: "14:00" },
    ]);
  }

  function updateLink(k: string, patch: Partial<ClinicLinkDraft>) {
    setLinks((list) => list.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  }

  function addNewClinic() {
    setNewClinics((list) => [...list, { key: key(), draft: emptyClinicDraft(), file: null }]);
  }

  function updateNewClinic(k: string, patch: Partial<NewClinicDraft>) {
    setNewClinics((list) => list.map((c) => (c.key === k ? { ...c, ...patch } : c)));
  }

  // ── Submit ─────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    if (step !== "review") {
      handleNext();
      return;
    }
    setFormError(null);

    // Validate every step before sending so nothing is missed.
    const all: Record<string, string[]> = {};
    for (const id of ["account", "personal", "licence", "clinics", "review"] as StepId[]) {
      if (!steps.includes(id)) continue;
      Object.assign(all, { ...all, ...validateStep(id) });
    }
    if (Object.keys(all).length > 0) {
      setErrors(all);
      setFormError("Please fix the highlighted items before submitting.");
      const first = Object.keys(all)[0];
      goTo(currentIndexFor(stepForErrorKey(first)));
      return;
    }

    const data = {
      ...(mode === "self"
        ? { account: { email: account.email.trim(), password: account.password } }
        : staffAccount.enabled
          ? { account: { email: staffAccount.email.trim(), password: staffAccount.password } }
          : {}),
      fullName: personal.fullName.trim(),
      gender: personal.gender,
      dateOfBirth: personal.dateOfBirth,
      nationalIdType: personal.nationalIdType,
      nationalId: personal.nationalId.trim(),
      phone: personal.phone.trim(),
      email: personal.email.trim() || undefined,
      primarySpecialization: personal.primarySpecialization.trim(),
      subSpecialties: splitList(personal.subSpecialties),
      biography: personal.biography.trim() || undefined,
      languages: languages.length > 0 ? languages : ["English"],
      yearsOfExperience: personal.yearsOfExperience === "" ? undefined : Number(personal.yearsOfExperience),
      licenseNumber: license.licenseNumber.trim().toUpperCase(),
      licenseIssueDate: license.licenseIssueDate,
      licenseExpiryDate: license.licenseExpiryDate,
      isAcceptingPatients: license.isAcceptingPatients,
      qualifications: qualifications.map((q) => ({
        title: q.title.trim(),
        institution: q.institution.trim(),
        country: q.country.trim(),
        graduationYear: Number(q.graduationYear),
      })),
      existingClinics: links.map((l) => ({
        clinicId: l.clinicId,
        role: l.role,
        ...(l.useSchedule ? { schedule: { days: l.days, start: l.start, end: l.end } } : {}),
      })),
      newClinics: newClinics.map((c) => clinicDraftToPayload(c.draft)),
      consent: true as const,
    };

    const formData = new FormData();
    formData.append("data", JSON.stringify(data));
    formData.append("nationalIdDoc", nationalIdDoc as File);
    formData.append("licenseDoc", licenseDoc as File);
    if (photo) formData.append("photo", photo);
    qualifications.forEach((q, i) => formData.append(`qualificationDoc_${i}`, q.file as File));
    newClinics.forEach((c, i) => formData.append(`clinicLicenseDoc_${i}`, c.file as File));

    setSubmitting(true);
    try {
      const result = await apiRequest<{ redirectTo?: string }>(
        mode === "self" ? "/api/registrations/doctor" : "/api/doctors",
        { method: "POST", formData },
      );
      toast.success(mode === "self" ? "Application submitted — your account is ready" : "Doctor registered successfully");
      router.push(result.redirectTo ?? (mode === "self" ? "/portal?welcome=1" : "/admin/doctors"));
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
        const firstKey = Object.keys(error.fieldErrors)[0];
        if (firstKey) goTo(currentIndexFor(stepForErrorKey(firstKey)));
      } else {
        setFormError("Something went wrong while submitting. Please try again.");
      }
      setSubmitting(false);
      window.requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  const lastStep = stepIndex === steps.length - 1;
  const percent = Math.round(((stepIndex + 1) / steps.length) * 100);
  const usedClinicIds = new Set(links.map((l) => l.clinicId).filter(Boolean));

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
      {/* Stepper */}
      <aside className="lg:sticky lg:top-24">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between lg:hidden">
            <p className="text-[13px] font-bold text-brand-950">
              Step {stepIndex + 1} of {steps.length} · {STEP_META[step].label}
            </p>
            <span className="text-xs font-semibold text-brand-700">{percent}%</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sand-200 lg:hidden">
            <div className="h-full rounded-full bg-brand-700 transition-all" style={{ width: `${percent}%` }} />
          </div>

          <ol className="mt-5 hidden space-y-1 lg:block">
            {steps.map((id, index) => {
              const Icon = STEP_ICONS[id];
              const active = index === stepIndex;
              const done = index < stepIndex;
              const unlocked = index <= maxVisited;
              return (
                <li key={id}>
                  <button
                    type="button"
                    disabled={!unlocked}
                    onClick={() => unlocked && goTo(index)}
                    aria-current={active ? "step" : undefined}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                      active ? "bg-brand-50 ring-1 ring-brand-200" : unlocked ? "hover:bg-sand-50" : "cursor-not-allowed opacity-55",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                        active
                          ? "bg-brand-700 text-white"
                          : done
                            ? "bg-brand-100 text-brand-800"
                            : "bg-sand-100 text-slate-500",
                      )}
                    >
                      {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Icon className="h-3.5 w-3.5" aria-hidden />}
                    </span>
                    <span className="min-w-0">
                      <span className={cn("block text-[13px] font-bold", active ? "text-brand-900" : "text-slate-700")}>{STEP_META[id].label}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">{STEP_META[id].blurb}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="mt-5 hidden rounded-xl border border-sand-200 bg-sand-50/70 p-3.5 text-[11px] leading-relaxed text-slate-600 lg:block">
            <p className="flex items-center gap-1.5 font-bold text-brand-950">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" aria-hidden /> Your data is protected
            </p>
            <p className="mt-1">
              ID numbers are encrypted at rest and only revealed to authorised reviewers when it is logged in the audit trail.
            </p>
          </div>
        </div>
      </aside>

      {/* Content */}
      <div ref={topRef} className="min-w-0 scroll-mt-24">
        <div className="card-surface p-5 sm:p-7">
          <div className="mb-5">
            <p className="eyebrow">
              {mode === "self" ? "Doctor registration" : "Registration desk"} · Step {stepIndex + 1} of {steps.length}
            </p>
            <h2 className="mt-1.5 font-display text-[26px] leading-tight text-brand-950 sm:text-[30px]">{STEP_META[step].label}</h2>
          </div>

          {formError ? (
            <FormAlert tone="error" className="mb-5">
              <p className="font-semibold">{formError}</p>
              {allErrors.length > 0 ? (
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[13px]">
                  {allErrors.slice(0, 6).map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                  {allErrors.length > 6 ? <li>…and {allErrors.length - 6} more</li> : null}
                </ul>
              ) : null}
            </FormAlert>
          ) : null}

          {/* ── Account ─────────────────────────────────────────────────────── */}
          {step === "account" ? (
            <div className="space-y-5">
              <FormAlert tone="info">
                This email and password sign you in to the doctor portal after submission, so you can track your verification and manage
                your profile.
              </FormAlert>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email address" htmlFor="reg-email" error={err("account.email")} required className="sm:col-span-2">
                  <Input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={account.email}
                    onChange={(e) => setAccount((a) => ({ ...a, email: e.target.value }))}
                    placeholder="doctor@example.org"
                    aria-invalid={Boolean(err("account.email")) || undefined}
                  />
                </Field>
                <Field
                  label="Password"
                  htmlFor="reg-password"
                  error={err("account.password")}
                  hint="At least 8 characters with uppercase, lowercase and a number"
                  required
                >
                  <Input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    value={account.password}
                    onChange={(e) => setAccount((a) => ({ ...a, password: e.target.value }))}
                    aria-invalid={Boolean(err("account.password")) || undefined}
                  />
                </Field>
                <Field label="Confirm password" htmlFor="reg-confirm" error={err("account.confirm")} required>
                  <Input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={account.confirm}
                    onChange={(e) => setAccount((a) => ({ ...a, confirm: e.target.value }))}
                    aria-invalid={Boolean(err("account.confirm")) || undefined}
                  />
                </Field>
              </div>
              <p className="text-sm text-slate-600">
                Already registered?{" "}
                <Link href="/login" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Sign in to your portal
                </Link>
              </p>
            </div>
          ) : null}

          {/* ── Personal ────────────────────────────────────────────────────── */}
          {step === "personal" ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" htmlFor="reg-name" error={err("fullName")} required className="sm:col-span-2">
                  <Input
                    id="reg-name"
                    value={personal.fullName}
                    onChange={(e) => setPersonal((p) => ({ ...p, fullName: e.target.value }))}
                    placeholder="e.g. Dr. Ayesha R. Siddiqui"
                    aria-invalid={Boolean(err("fullName")) || undefined}
                  />
                </Field>
                <Field label="Gender" htmlFor="reg-gender" error={err("gender")} required>
                  <Select
                    id="reg-gender"
                    value={personal.gender}
                    onChange={(e) => setPersonal((p) => ({ ...p, gender: e.target.value }))}
                    aria-invalid={Boolean(err("gender")) || undefined}
                  >
                    <option value="">Select…</option>
                    {GENDERS.map((g) => (
                      <option key={g} value={g}>{GENDER_LABELS[g]}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Date of birth" htmlFor="reg-dob" error={err("dateOfBirth")} required>
                  <Input
                    id="reg-dob"
                    type="date"
                    value={personal.dateOfBirth}
                    onChange={(e) => setPersonal((p) => ({ ...p, dateOfBirth: e.target.value }))}
                    aria-invalid={Boolean(err("dateOfBirth")) || undefined}
                  />
                </Field>
                <Field label="ID document type" htmlFor="reg-idtype">
                  <Select
                    id="reg-idtype"
                    value={personal.nationalIdType}
                    onChange={(e) => setPersonal((p) => ({ ...p, nationalIdType: e.target.value }))}
                  >
                    <option value="NATIONAL_ID">National ID card</option>
                    <option value="PASSPORT">Passport</option>
                  </Select>
                </Field>
                <Field
                  label={personal.nationalIdType === "PASSPORT" ? "Passport number" : "National ID number"}
                  htmlFor="reg-nid"
                  error={err("nationalId")}
                  hint="Encrypted at rest · never shown publicly"
                  required
                >
                  <Input
                    id="reg-nid"
                    value={personal.nationalId}
                    onChange={(e) => setPersonal((p) => ({ ...p, nationalId: e.target.value }))}
                    placeholder={personal.nationalIdType === "PASSPORT" ? "AB1234567" : "35202-1234567-8"}
                    autoComplete="off"
                    aria-invalid={Boolean(err("nationalId")) || undefined}
                  />
                </Field>
                <Field label="Phone" htmlFor="reg-phone" error={err("phone")} required>
                  <Input
                    id="reg-phone"
                    type="tel"
                    value={personal.phone}
                    onChange={(e) => setPersonal((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+92 300 1234567"
                    aria-invalid={Boolean(err("phone")) || undefined}
                  />
                </Field>
                <Field label="Professional email (optional)" htmlFor="reg-pemail" error={err("email")} hint="Shown on your public profile if provided">
                  <Input
                    id="reg-pemail"
                    type="email"
                    value={personal.email}
                    onChange={(e) => setPersonal((p) => ({ ...p, email: e.target.value }))}
                    placeholder="clinic@example.org"
                    aria-invalid={Boolean(err("email")) || undefined}
                  />
                </Field>
              </div>

              <div className="border-t border-sand-200 pt-5">
                <h3 className="flex items-center gap-2 font-display text-xl text-brand-950">
                  <Stethoscope className="h-5 w-5 text-brand-600" aria-hidden /> Professional summary
                </h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Primary specialization" htmlFor="reg-spec" error={err("primarySpecialization")} required>
                    <Input
                      id="reg-spec"
                      list="reg-spec-list"
                      value={personal.primarySpecialization}
                      onChange={(e) => setPersonal((p) => ({ ...p, primarySpecialization: e.target.value }))}
                      placeholder="Start typing or pick from the list"
                      aria-invalid={Boolean(err("primarySpecialization")) || undefined}
                    />
                    <datalist id="reg-spec-list">
                      {SPECIALTIES.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </Field>
                  <Field label="Years of experience (optional)" htmlFor="reg-years" error={err("yearsOfExperience")}>
                    <Input
                      id="reg-years"
                      type="number"
                      min={0}
                      max={70}
                      value={personal.yearsOfExperience}
                      onChange={(e) => setPersonal((p) => ({ ...p, yearsOfExperience: e.target.value }))}
                      placeholder="e.g. 12"
                      aria-invalid={Boolean(err("yearsOfExperience")) || undefined}
                    />
                  </Field>
                  <Field
                    label="Sub-specialties (optional)"
                    htmlFor="reg-subs"
                    hint="Separate with commas, e.g. Interventional Cardiology, Echocardiography"
                    className="sm:col-span-2"
                  >
                    <Input
                      id="reg-subs"
                      value={personal.subSpecialties}
                      onChange={(e) => setPersonal((p) => ({ ...p, subSpecialties: e.target.value }))}
                      placeholder="Interventional Cardiology, Echocardiography"
                    />
                  </Field>
                </div>

                <div className="mt-4">
                  <p className="text-[13px] font-semibold text-brand-950">Languages spoken</p>
                  <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Languages spoken">
                    {COMMON_LANGUAGES.map((lang) => {
                      const active = languages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setLanguages((list) => (active ? list.filter((l) => l !== lang) : [...list, lang]))
                          }
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                            active
                              ? "border-brand-700 bg-brand-700 text-white"
                              : "border-sand-300 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-800",
                          )}
                        >
                          {lang}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Field
                  label="Biography (optional)"
                  htmlFor="reg-bio"
                  error={err("biography")}
                  hint={`${personal.biography.length}/1500 characters · shown on your public profile once verified`}
                  className="mt-4"
                >
                  <Textarea
                    id="reg-bio"
                    rows={4}
                    value={personal.biography}
                    onChange={(e) => setPersonal((p) => ({ ...p, biography: e.target.value }))}
                    placeholder="Areas of focus, notable training, approach to patient care…"
                  />
                </Field>
              </div>
            </div>
          ) : null}

          {/* ── Licence & qualifications ────────────────────────────────────── */}
          {step === "licence" ? (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Medical license number" htmlFor="reg-license" error={err("licenseNumber")} required>
                  <Input
                    id="reg-license"
                    value={license.licenseNumber}
                    onChange={(e) => setLicense((l) => ({ ...l, licenseNumber: e.target.value.toUpperCase() }))}
                    placeholder="e.g. PMDC-48213"
                    className="font-mono uppercase"
                    aria-invalid={Boolean(err("licenseNumber")) || undefined}
                  />
                </Field>
                <Field label="License issue date" htmlFor="reg-lissue" error={err("licenseIssueDate")} required>
                  <Input
                    id="reg-lissue"
                    type="date"
                    value={license.licenseIssueDate}
                    onChange={(e) => setLicense((l) => ({ ...l, licenseIssueDate: e.target.value }))}
                    aria-invalid={Boolean(err("licenseIssueDate")) || undefined}
                  />
                </Field>
                <Field label="License expiry date" htmlFor="reg-lexpiry" error={err("licenseExpiryDate")} required>
                  <Input
                    id="reg-lexpiry"
                    type="date"
                    value={license.licenseExpiryDate}
                    onChange={(e) => setLicense((l) => ({ ...l, licenseExpiryDate: e.target.value }))}
                    aria-invalid={Boolean(err("licenseExpiryDate")) || undefined}
                  />
                </Field>
              </div>

              <Checkbox
                checked={license.isAcceptingPatients}
                onChange={(e) => setLicense((l) => ({ ...l, isAcceptingPatients: e.target.checked }))}
                label={
                  <span>
                    <span className="font-semibold text-brand-950">I am accepting new patients</span>
                    <span className="block text-xs text-slate-500">Shown as an availability badge on your public profile. You can change this any time.</span>
                  </span>
                }
              />

              <div className="border-t border-sand-200 pt-5">
                <h3 className="font-display text-xl text-brand-950">Identity &amp; licence documents</h3>
                <p className="mt-1 text-sm text-slate-600">Files are stored privately and only visible to you and reviewing staff.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <FileInput
                    label={personal.nationalIdType === "PASSPORT" ? "Passport bio page" : "National ID card (front)"}
                    file={nationalIdDoc}
                    onChange={(f) => {
                      setNationalIdDoc(f);
                      clearErrorsFor(["nationalIdDoc"]);
                    }}
                    error={err("nationalIdDoc")}
                    required
                  />
                  <FileInput
                    label="Medical license / registration certificate"
                    file={licenseDoc}
                    onChange={(f) => {
                      setLicenseDoc(f);
                      clearErrorsFor(["licenseDoc"]);
                    }}
                    error={err("licenseDoc")}
                    required
                  />
                  <FileInput
                    label="Profile photo (optional)"
                    accept="image/jpeg,image/png,image/webp"
                    file={photo}
                    onChange={setPhoto}
                    error={err("photo")}
                    hint="JPG, PNG or WEBP. Displayed on your public profile once verified."
                  />
                </div>
              </div>

              <div className="border-t border-sand-200 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl text-brand-950">Qualifications &amp; training</h3>
                    <p className="mt-1 text-sm text-slate-600">Add each degree or certification with its certificate. At least one is required.</p>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setQualifications((list) => [...list, emptyQualification()])}
                    disabled={qualifications.length >= 8}
                  >
                    <Plus className="h-4 w-4" aria-hidden /> Add qualification
                  </Button>
                </div>
                {err("qualifications") ? <p role="alert" className="mt-2 text-xs font-medium text-coral-700">{err("qualifications")}</p> : null}

                <div className="mt-4 space-y-4">
                  {qualifications.map((q, i) => (
                    <div key={i} className="rounded-2xl border border-sand-200 bg-sand-50/50 p-4">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <p className="text-[13px] font-bold text-brand-950">
                          Qualification {i + 1}
                        </p>
                        {qualifications.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setQualifications((list) => list.filter((_, idx) => idx !== i))}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-coral-50 hover:text-coral-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                          </button>
                        ) : null}
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Degree / certification" htmlFor={`q-${i}-title`} error={err(`qualifications.${i}.title`)} required>
                          <Input
                            id={`q-${i}-title`}
                            value={q.title}
                            onChange={(e) => updateQualification(i, { title: e.target.value })}
                            placeholder="e.g. FCPS (Cardiology) or MBBS"
                            aria-invalid={Boolean(err(`qualifications.${i}.title`)) || undefined}
                          />
                        </Field>
                        <Field label="Institution" htmlFor={`q-${i}-inst`} error={err(`qualifications.${i}.institution`)} required>
                          <Input
                            id={`q-${i}-inst`}
                            value={q.institution}
                            onChange={(e) => updateQualification(i, { institution: e.target.value })}
                            placeholder="e.g. College of Physicians & Surgeons"
                            aria-invalid={Boolean(err(`qualifications.${i}.institution`)) || undefined}
                          />
                        </Field>
                        <Field label="Country" htmlFor={`q-${i}-country`} error={err(`qualifications.${i}.country`)} required>
                          <Input
                            id={`q-${i}-country`}
                            list="reg-country-list"
                            value={q.country}
                            onChange={(e) => updateQualification(i, { country: e.target.value })}
                            aria-invalid={Boolean(err(`qualifications.${i}.country`)) || undefined}
                          />
                        </Field>
                        <Field label="Graduation year" htmlFor={`q-${i}-year`} error={err(`qualifications.${i}.graduationYear`)} required>
                          <Input
                            id={`q-${i}-year`}
                            type="number"
                            min={1950}
                            max={new Date().getUTCFullYear() + 1}
                            value={q.graduationYear}
                            onChange={(e) => updateQualification(i, { graduationYear: e.target.value })}
                            placeholder="e.g. 2014"
                            aria-invalid={Boolean(err(`qualifications.${i}.graduationYear`)) || undefined}
                          />
                        </Field>
                        <FileInput
                          className="sm:col-span-2"
                          label="Certificate document"
                          file={q.file}
                          onChange={(f) => {
                            updateQualification(i, { file: f });
                            clearErrorsFor([`qualifications.${i}.file`]);
                          }}
                          error={err(`qualifications.${i}.file`)}
                          required
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <datalist id="reg-country-list">
                  {COMMON_COUNTRIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
            </div>
          ) : null}

          {/* ── Clinics ─────────────────────────────────────────────────────── */}
          {step === "clinics" ? (
            <div className="space-y-7">
              <FormAlert tone="info">
                <span className="font-semibold">Clinics are optional.</span> You can submit with no clinic, link verified facilities where you
                already practise, and/or register a new private clinic for licensing. New clinics are reviewed separately by the Authority.
              </FormAlert>

              <section>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-xl text-brand-950">
                      <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> Practise at an existing clinic
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">Link verified facilities from the directory and optionally set your consultation hours.</p>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={addLink} disabled={verifiedClinics.length === 0 || links.length >= 8}>
                    <Plus className="h-4 w-4" aria-hidden /> Link a clinic
                  </Button>
                </div>
                {verifiedClinics.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-sand-300 bg-sand-50 p-4 text-sm text-slate-600">
                    No verified clinics are available to link yet. You can register a new clinic below.
                  </p>
                ) : null}
                {err("existingClinics") ? <p role="alert" className="mt-2 text-xs font-medium text-coral-700">{err("existingClinics")}</p> : null}

                {links.length > 0 ? (
                  <div className="mt-4 space-y-4">
                    {links.map((l, i) => (
                      <div key={l.key} className="rounded-2xl border border-sand-200 bg-sand-50/50 p-4">
                        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-end">
                          <Field label="Verified clinic" htmlFor={`link-${l.key}-clinic`} error={err(`existingClinics.${i}.clinicId`)} required>
                            <Select
                              id={`link-${l.key}-clinic`}
                              value={l.clinicId}
                              onChange={(e) => updateLink(l.key, { clinicId: e.target.value })}
                              aria-invalid={Boolean(err(`existingClinics.${i}.clinicId`)) || undefined}
                            >
                              <option value="">Select a clinic…</option>
                              {verifiedClinics.map((c) => (
                                <option key={c.id} value={c.id} disabled={usedClinicIds.has(c.id) && l.clinicId !== c.id}>
                                  {c.name} — {c.district.name} ({FACILITY_TYPE_LABELS[c.facilityType as FacilityType] ?? c.facilityType})
                                </option>
                              ))}
                            </Select>
                          </Field>
                          <Field label="Your role" htmlFor={`link-${l.key}-role`}>
                            <Select
                              id={`link-${l.key}-role`}
                              value={l.role}
                              onChange={(e) => updateLink(l.key, { role: e.target.value as ClinicLinkDraft["role"] })}
                            >
                              {(["FULL_TIME_PRACTITIONER", "VISITING_CONSULTANT"] as const).map((r) => (
                                <option key={r} value={r}>{AFFILIATION_ROLE_LABELS[r]}</option>
                              ))}
                            </Select>
                          </Field>
                          <button
                            type="button"
                            onClick={() => setLinks((list) => list.filter((x) => x.key !== l.key))}
                            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-coral-50 hover:text-coral-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                          </button>
                        </div>
                        <div className="mt-3">
                          <Checkbox
                            checked={l.useSchedule}
                            onChange={(e) => updateLink(l.key, { useSchedule: e.target.checked })}
                            label="Set my consultation schedule at this clinic (optional)"
                          />
                        </div>
                        {l.useSchedule ? (
                          <div className="mt-3 rounded-xl border border-sand-200 bg-white p-3.5">
                            <ScheduleFields
                              prefix={`link-${l.key}`}
                              days={l.days}
                              start={l.start}
                              end={l.end}
                              onChange={(patch) => updateLink(l.key, patch)}
                              labels={{ days: "Consultation days", start: "From", end: "To" }}
                            />
                            {err(`existingClinics.${i}.schedule.days`) || err(`existingClinics.${i}.schedule.end`) ? (
                              <p role="alert" className="mt-1.5 text-xs font-medium text-coral-700">
                                {err(`existingClinics.${i}.schedule.days`) ?? err(`existingClinics.${i}.schedule.end`)}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="border-t border-sand-200 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-display text-xl text-brand-950">
                      <Wallet className="h-5 w-5 text-brand-600" aria-hidden /> Register a new private clinic
                    </h3>
                    <p className="mt-1 text-sm text-slate-600">Submit a facility you own for licensing. It appears publicly once approved.</p>
                  </div>
                  <Button type="button" variant="secondary" size="sm" onClick={addNewClinic} disabled={newClinics.length >= 5}>
                    <Plus className="h-4 w-4" aria-hidden /> Add new clinic
                  </Button>
                </div>
                {err("newClinics") ? <p role="alert" className="mt-2 text-xs font-medium text-coral-700">{err("newClinics")}</p> : null}

                {newClinics.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-sand-300 bg-sand-50 p-4 text-sm text-slate-600">
                    No new clinic added. Skip this if you only practise at existing facilities or independently.
                  </p>
                ) : (
                  <div className="mt-4 space-y-5">
                    {newClinics.map((c, i) => (
                      <div key={c.key} className="rounded-2xl border border-brand-200/70 bg-brand-50/30 p-4 sm:p-5">
                        <div className="mb-4 flex items-center justify-between gap-2">
                          <p className="text-[13px] font-bold text-brand-950">New clinic {i + 1}</p>
                          <button
                            type="button"
                            onClick={() => setNewClinics((list) => list.filter((x) => x.key !== c.key))}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-coral-50 hover:text-coral-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                          </button>
                        </div>
                        <div className="rounded-xl bg-white p-4">
                          <ClinicFields
                            value={c.draft}
                            onChange={(patch) => updateNewClinic(c.key, { draft: { ...c.draft, ...patch } })}
                            districts={districts}
                            errors={errors}
                            prefix={`newClinics.${i}`}
                            idPrefix={`newclinic-${c.key}`}
                          />
                          <div className="mt-4">
                            <FileInput
                              label="Facility license document"
                              file={c.file}
                              onChange={(f) => {
                                updateNewClinic(c.key, { file: f });
                                clearErrorsFor([`newClinics.${i}.licenseDoc`]);
                              }}
                              error={err(`newClinics.${i}.licenseDoc`)}
                              required
                            />
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-slate-500">
                          You will be recorded as the clinic owner. The facility gets its own pending verification status.
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {/* ── Review ──────────────────────────────────────────────────────── */}
          {step === "review" ? (
            <div className="space-y-5">
              {mode === "staff" ? (
                <div className="rounded-2xl border border-sand-200 bg-sand-50/60 p-4 sm:p-5">
                  <Checkbox
                    checked={staffAccount.enabled}
                    onChange={(e) => setStaffAccount((a) => ({ ...a, enabled: e.target.checked }))}
                    label={
                      <span>
                        <span className="font-semibold text-brand-950">Create a doctor portal account</span>
                        <span className="block text-xs text-slate-500">Lets the doctor sign in to track verification and manage their own profile.</span>
                      </span>
                    }
                  />
                  {staffAccount.enabled ? (
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <Field label="Portal email" htmlFor="staff-acc-email" error={err("account.email")} required>
                        <Input
                          id="staff-acc-email"
                          type="email"
                          value={staffAccount.email}
                          onChange={(e) => setStaffAccount((a) => ({ ...a, email: e.target.value }))}
                          placeholder="doctor@example.org"
                          aria-invalid={Boolean(err("account.email")) || undefined}
                        />
                      </Field>
                      <Field label="Temporary password" htmlFor="staff-acc-pw" error={err("account.password")} hint="At least 8 characters with upper, lower and a number" required>
                        <Input
                          id="staff-acc-pw"
                          type="text"
                          autoComplete="off"
                          value={staffAccount.password}
                          onChange={(e) => setStaffAccount((a) => ({ ...a, password: e.target.value }))}
                          aria-invalid={Boolean(err("account.password")) || undefined}
                        />
                      </Field>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <ReviewBlock title="Personal details" onEdit={() => goTo(currentIndexFor("personal"))}>
                  <Row label="Full name" value={personal.fullName} />
                  <Row label="Gender" value={GENDER_LABELS[personal.gender as keyof typeof GENDER_LABELS] ?? "—"} />
                  <Row label="Date of birth" value={personal.dateOfBirth || "—"} />
                  <Row label={personal.nationalIdType === "PASSPORT" ? "Passport" : "National ID"} value={personal.nationalId} />
                  <Row label="Phone" value={personal.phone} />
                  <Row label="Email" value={personal.email || "—"} />
                  <Row label="Specialization" value={personal.primarySpecialization} />
                  <Row label="Experience" value={personal.yearsOfExperience ? `${personal.yearsOfExperience} years` : "—"} />
                  <Row label="Languages" value={languages.join(", ")} />
                </ReviewBlock>

                <ReviewBlock title="Licence & documents" onEdit={() => goTo(currentIndexFor("licence"))}>
                  <Row label="License number" value={license.licenseNumber} />
                  <Row label="Issued" value={license.licenseIssueDate || "—"} />
                  <Row label="Expires" value={license.licenseExpiryDate || "—"} />
                  <Row label="Accepting patients" value={license.isAcceptingPatients ? "Yes" : "No"} />
                  <Row label="ID document" value={nationalIdDoc ? `${nationalIdDoc.name} (${formatFileSize(nationalIdDoc.size)})` : "Missing"} />
                  <Row label="License document" value={licenseDoc ? `${licenseDoc.name} (${formatFileSize(licenseDoc.size)})` : "Missing"} />
                  <Row label="Profile photo" value={photo ? photo.name : "Not provided"} />
                </ReviewBlock>
              </div>

              <ReviewBlock title={`Qualifications (${qualifications.length})`} onEdit={() => goTo(currentIndexFor("licence"))}>
                <ul className="space-y-2.5">
                  {qualifications.map((q, i) => (
                    <li key={i} className="flex items-start gap-3 rounded-xl border border-sand-200 bg-white p-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                        <GraduationCap className="h-4 w-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1 text-sm">
                        <p className="font-semibold text-brand-950">{q.title || "Untitled qualification"}</p>
                        <p className="text-xs text-slate-600">
                          {q.institution || "Institution"} · {q.country || "Country"} · {q.graduationYear || "Year"}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{q.file ? q.file.name : "Certificate missing"}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </ReviewBlock>

              <ReviewBlock title={`Clinics (${links.length} linked · ${newClinics.length} new)`} onEdit={() => goTo(currentIndexFor("clinics"))}>
                {links.length === 0 && newClinics.length === 0 ? (
                  <p className="text-sm text-slate-600">No clinics attached — the doctor will be listed as practising independently.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {links.map((l) => {
                      const c = verifiedClinics.find((x) => x.id === l.clinicId);
                      return (
                        <li key={l.key} className="flex items-start gap-2.5 rounded-xl border border-sand-200 bg-white p-3">
                          <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                          <span>
                            <span className="block font-semibold text-brand-950">{c?.name ?? "No clinic selected"}</span>
                            <span className="block text-xs text-slate-600">
                              Existing verified clinic · {AFFILIATION_ROLE_LABELS[l.role as AffiliationRole]}
                              {l.useSchedule ? ` · ${l.days.join(", ")} ${l.start}–${l.end}` : " · schedule not set"}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                    {newClinics.map((c) => (
                      <li key={c.key} className="flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50/40 p-3">
                        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                        <span>
                          <span className="block font-semibold text-brand-950">{c.draft.name || "New clinic"}</span>
                          <span className="block text-xs text-slate-600">
                            New facility · {FACILITY_TYPE_LABELS[c.draft.facilityType as FacilityType]} · licence {c.draft.licenseNumber || "—"} · you become owner
                          </span>
                          <span className="block text-[11px] text-slate-500">{c.file ? c.file.name : "License document missing"}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </ReviewBlock>

              <div className={cn("rounded-2xl border p-4 sm:p-5", err("consent") ? "border-coral-300 bg-coral-50/50" : "border-sand-200 bg-sand-50/60")}>
                <Checkbox
                  checked={consent}
                  onChange={(e) => {
                    setConsent(e.target.checked);
                    clearErrorsFor(["consent"]);
                  }}
                  label={
                    <span>
                      I confirm that the information and documents provided are true and complete, and I consent to the Regional Health Authority
                      verifying them with the issuing institutions. I understand that providing false information may lead to rejection or removal
                      from the register.
                    </span>
                  }
                />
                {err("consent") ? <p role="alert" className="mt-2 text-xs font-medium text-coral-700">{err("consent")}</p> : null}
              </div>

              {mode === "self" ? (
                <p className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                  <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  After submission your application is queued for review. Your profile stays private until the Authority verifies your identity,
                  licence and at least one qualification.
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Navigation */}
          <div className="mt-7 flex flex-col-reverse gap-2 border-t border-sand-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
            {stepIndex > 0 ? (
              <Button type="button" variant="ghost" onClick={handleBack} disabled={submitting}>
                <ArrowLeft className="h-4 w-4" aria-hidden /> Back
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}
            {lastStep ? (
              <Button type="submit" size="lg" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Submitting…
                  </>
                ) : (
                  <>
                    {mode === "self" ? "Submit application" : "Register doctor"} <Send className="h-4 w-4" aria-hidden />
                  </>
                )}
              </Button>
            ) : (
              <Button type="button" size="lg" onClick={handleNext}>
                Continue <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

function ReviewBlock({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-sand-200 bg-sand-50/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-lg text-brand-950">{title}</h3>
        <button type="button" onClick={onEdit} className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline">
          Edit
        </button>
      </div>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="text-right font-semibold text-brand-950 [overflow-wrap:anywhere]">{value || "—"}</dd>
    </div>
  );
}
