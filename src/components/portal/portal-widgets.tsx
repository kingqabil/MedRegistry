"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  Clock,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserCheck,
  UserX,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { FileInput } from "@/components/ui/file-input";
import { ScheduleFields } from "@/components/forms/schedule-fields";
import { ApiClientError, apiRequest } from "@/lib/client";
import {
  AFFILIATION_ROLES,
  AFFILIATION_ROLE_LABELS,
  DOCUMENT_TYPES,
  DOCUMENT_TYPE_LABELS,
  type AffiliationRole,
  type DocumentType,
  type FacilityType,
} from "@/lib/constants";
import { cn, formatDate, formatFileSize, formatSchedule } from "@/lib/format";

// ─── Availability toggle ─────────────────────────────────────────────────────

export function AvailabilityToggle({ doctorId, initial }: { doctorId: string; initial: boolean }) {
  const router = useRouter();
  const [accepting, setAccepting] = useState(initial);
  const [pending, setPending] = useState(false);

  async function toggle() {
    if (pending) return;
    const next = !accepting;
    setPending(true);
    try {
      await apiRequest(`/api/doctors/${doctorId}/availability`, {
        method: "PATCH",
        json: { isAcceptingPatients: next },
      });
      setAccepting(next);
      toast.success(next ? "You are now accepting new patients" : "New-patient availability turned off");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update availability");
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={accepting}
      onClick={toggle}
      disabled={pending}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors disabled:opacity-60",
        accepting
          ? "border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
          : "border-sand-300 bg-white text-slate-600 hover:border-brand-300",
      )}
    >
      <span
        className={cn(
          "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
          accepting ? "bg-brand-600" : "bg-slate-300",
        )}
      >
        <span
          className={cn(
            "inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform",
            accepting ? "translate-x-[18px]" : "translate-x-[3px]",
          )}
        />
      </span>
      {pending ? "Updating…" : accepting ? "Accepting new patients" : "Not accepting patients"}
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : accepting ? <UserCheck className="h-3.5 w-3.5" aria-hidden /> : <UserX className="h-3.5 w-3.5" aria-hidden />}
    </button>
  );
}

// ─── Document manager ────────────────────────────────────────────────────────

export interface DocumentRow {
  id: string;
  type: string;
  title: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

const PORTAL_DOC_TYPES: DocumentType[] = ["NATIONAL_ID", "MEDICAL_LICENSE", "OTHER", "PROFILE_PHOTO"];

export function DocumentManager({
  endpoint,
  types = PORTAL_DOC_TYPES,
  documents,
  locked = false,
  lockedMessage,
}: {
  endpoint: string;
  types?: DocumentType[];
  documents: DocumentRow[];
  locked?: boolean;
  lockedMessage?: string;
}) {
  const router = useRouter();
  const [type, setType] = useState<string>(types[0]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading) return;
    setFormError(null);
    setErrors({});
    if (!file) {
      setErrors({ file: ["Choose a file to upload"] });
      return;
    }
    const fd = new FormData();
    fd.append("type", type);
    if (title.trim()) fd.append("title", title.trim());
    fd.append("file", file);
    setUploading(true);
    try {
      const res = await apiRequest<{ verificationStatus?: string }>(endpoint, { method: "POST", formData: fd });
      toast.success(
        res.verificationStatus === "PENDING" && types.includes("PROFILE_PHOTO") && type !== "PROFILE_PHOTO"
          ? "Document uploaded — your record is queued for re-verification"
          : "Document uploaded",
      );
      setTitle("");
      setFile(null);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Upload failed. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-5">
      {documents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50 px-4 py-6 text-center text-sm text-slate-500">
          No documents uploaded yet.
        </p>
      ) : (
        <ul className="divide-y divide-sand-200 overflow-hidden rounded-xl border border-sand-200">
          {documents.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center gap-3 bg-white px-4 py-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
                <FileText className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-bold text-brand-950">{doc.title}</span>
                <span className="block truncate text-[11px] text-slate-500">
                  {DOCUMENT_TYPE_LABELS[doc.type as DocumentType] ?? doc.type} · {doc.originalName} · {formatFileSize(doc.sizeBytes)} ·{" "}
                  {formatDate(doc.createdAt)}
                </span>
              </span>
              <a
                href={`/api/documents/${doc.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden /> View
              </a>
            </li>
          ))}
        </ul>
      )}

      {locked ? (
        <FormAlert tone="warning">{lockedMessage ?? "This record is locked while suspended. Contact the Authority before uploading documents."}</FormAlert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="rounded-2xl border border-sand-200 bg-sand-50/60 p-4">
          <p className="text-[13px] font-bold text-brand-950">Upload a document</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
            PDF, JPG, PNG or WEBP up to 5 MB. Profile photos are optional and appear publicly once verified; other uploads reset the
            record to pending re-verification.
          </p>
          {formError ? <FormAlert tone="error" className="mt-3">{formError}</FormAlert> : null}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Document type" htmlFor="doc-type" error={errors.type?.[0]} required>
              <Select id="doc-type" value={type} onChange={(e) => setType(e.target.value)}>
                {types.map((t) => (
                  <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Title (optional)" htmlFor="doc-title" error={errors.title?.[0]}>
              <Input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="e.g. Renewed PMDC certificate" />
            </Field>
            <div className="sm:col-span-2">
              <FileInput
                label="File"
                file={file}
                onChange={(f) => {
                  setFile(f);
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.file;
                    return next;
                  });
                }}
                error={errors.file?.[0]}
                accept={type === "PROFILE_PHOTO" ? "image/jpeg,image/png,image/webp" : undefined}
                required
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button type="submit" variant="secondary" disabled={uploading}>
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
              {uploading ? "Uploading…" : "Upload document"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

// ─── Add qualification ───────────────────────────────────────────────────────

export function AddQualificationForm({ doctorId, disabled }: { doctorId: string; disabled?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [country, setCountry] = useState("Pakistan");
  const [year, setYear] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (disabled) return null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setFormError(null);
    setErrors({});
    if (!file) {
      setErrors({ file: ["Upload the certificate for this qualification"] });
      return;
    }
    const fd = new FormData();
    fd.append("title", title.trim());
    fd.append("institution", institution.trim());
    fd.append("country", country.trim());
    fd.append("graduationYear", year);
    fd.append("file", file);
    setPending(true);
    try {
      await apiRequest(`/api/doctors/${doctorId}/qualifications`, { method: "POST", formData: fd });
      toast.success("Qualification added and sent for review");
      setTitle("");
      setInstitution("");
      setYear("");
      setFile(null);
      setOpen(false);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Could not add the qualification. Please try again.");
      }
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> Add qualification
      </Button>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="w-full rounded-2xl border border-brand-200 bg-brand-50/40 p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[13px] font-bold text-brand-950">New qualification</p>
        <button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold text-slate-500 hover:text-brand-800">
          Cancel
        </button>
      </div>
      {formError ? <FormAlert tone="error" className="mb-3">{formError}</FormAlert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Degree / certification" htmlFor="nq-title" error={errors.title?.[0]} required>
          <Input id="nq-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. FCPS (Cardiology)" aria-invalid={Boolean(errors.title) || undefined} />
        </Field>
        <Field label="Institution" htmlFor="nq-inst" error={errors.institution?.[0]} required>
          <Input id="nq-inst" value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. College of Physicians & Surgeons" aria-invalid={Boolean(errors.institution) || undefined} />
        </Field>
        <Field label="Country" htmlFor="nq-country" error={errors.country?.[0]} required>
          <Input id="nq-country" value={country} onChange={(e) => setCountry(e.target.value)} aria-invalid={Boolean(errors.country) || undefined} />
        </Field>
        <Field label="Graduation year" htmlFor="nq-year" error={errors.graduationYear?.[0]} required>
          <Input id="nq-year" type="number" min={1950} max={new Date().getUTCFullYear() + 1} value={year} onChange={(e) => setYear(e.target.value)} placeholder="e.g. 2016" aria-invalid={Boolean(errors.graduationYear) || undefined} />
        </Field>
        <div className="sm:col-span-2">
          <FileInput label="Certificate document" file={file} onChange={setFile} error={errors.file?.[0]} required />
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
          {pending ? "Adding…" : "Add qualification"}
        </Button>
      </div>
    </form>
  );
}

// ─── Affiliations manager ────────────────────────────────────────────────────

export interface AffiliationRow {
  id: string;
  role: string;
  schedule: unknown;
  isActive: boolean;
  clinic: {
    id: string;
    name: string;
    facilityType: string;
    address: string;
    district: { name: string };
    verificationStatus?: string;
  };
}

export interface ClinicChoice {
  id: string;
  name: string;
  facilityType: string;
  district: { name: string };
}

function scheduleFrom(raw: unknown): { days: string[]; start: string; end: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.days) || typeof r.start !== "string" || typeof r.end !== "string") return null;
  return { days: r.days.filter((d): d is string => typeof d === "string"), start: r.start, end: r.end };
}

export function AffiliationsManager({
  doctorId,
  affiliations,
  clinics,
  locked = false,
}: {
  doctorId: string;
  affiliations: AffiliationRow[];
  clinics: ClinicChoice[];
  locked?: boolean;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<string>("FULL_TIME_PRACTITIONER");
  const [editActive, setEditActive] = useState(true);
  const [editUseSchedule, setEditUseSchedule] = useState(false);
  const [editDays, setEditDays] = useState<string[]>([]);
  const [editStart, setEditStart] = useState("10:00");
  const [editEnd, setEditEnd] = useState("14:00");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newClinicId, setNewClinicId] = useState("");
  const [newRole, setNewRole] = useState<string>("FULL_TIME_PRACTITIONER");
  const [newUseSchedule, setNewUseSchedule] = useState(false);
  const [newDays, setNewDays] = useState<string[]>(["Mon", "Wed", "Fri"]);
  const [newStart, setNewStart] = useState("10:00");
  const [newEnd, setNewEnd] = useState("14:00");
  const [addError, setAddError] = useState<string | null>(null);
  const [addingPending, setAddingPending] = useState(false);

  const linkedIds = new Set(affiliations.map((a) => a.clinic.id));
  const choices = clinics.filter((c) => !linkedIds.has(c.id));

  function beginEdit(a: AffiliationRow) {
    const s = scheduleFrom(a.schedule);
    setEditingId(a.id);
    setEditRole(a.role);
    setEditActive(a.isActive);
    setEditUseSchedule(Boolean(s));
    setEditDays(s?.days ?? ["Mon", "Wed", "Fri"]);
    setEditStart(s?.start ?? "10:00");
    setEditEnd(s?.end ?? "14:00");
  }

  function validateSchedule(use: boolean, days: string[], start: string, end: string): string | null {
    if (!use) return null;
    if (days.length === 0) return "Choose at least one consultation day";
    if (end <= start) return "End time must be after start time";
    return null;
  }

  async function saveEdit(a: AffiliationRow) {
    const schedError = validateSchedule(editUseSchedule, editDays, editStart, editEnd);
    if (schedError) {
      toast.error(schedError);
      return;
    }
    setBusyId(a.id);
    try {
      await apiRequest(`/api/affiliations/${a.id}`, {
        method: "PATCH",
        json: {
          role: editRole,
          isActive: editActive,
          schedule: editUseSchedule ? { days: editDays, start: editStart, end: editEnd } : null,
        },
      });
      toast.success("Clinic link updated");
      setEditingId(null);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the clinic link");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(a: AffiliationRow) {
    if (!window.confirm(`Remove the link to ${a.clinic.name}?`)) return;
    setBusyId(a.id);
    try {
      await apiRequest(`/api/affiliations/${a.id}`, { method: "DELETE" });
      toast.success("Clinic link removed");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the clinic link");
    } finally {
      setBusyId(null);
    }
  }

  async function addLink(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    if (!newClinicId) {
      setAddError("Choose a verified clinic to link");
      return;
    }
    const schedError = validateSchedule(newUseSchedule, newDays, newStart, newEnd);
    if (schedError) {
      setAddError(schedError);
      return;
    }
    setAddingPending(true);
    try {
      await apiRequest(`/api/doctors/${doctorId}/affiliations`, {
        method: "POST",
        json: {
          clinicId: newClinicId,
          role: newRole,
          ...(newUseSchedule ? { schedule: { days: newDays, start: newStart, end: newEnd } } : {}),
        },
      });
      toast.success("Clinic linked");
      setAdding(false);
      setNewClinicId("");
      setNewUseSchedule(false);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setAddError(error.allMessages[0] ?? error.message);
      } else {
        setAddError("Could not link the clinic. Please try again.");
      }
    } finally {
      setAddingPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {affiliations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50 px-5 py-8 text-center">
          <Building2 className="mx-auto h-7 w-7 text-brand-500" aria-hidden />
          <p className="mt-2 font-display text-lg text-brand-950">No clinics linked</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            You can practise independently, link an existing verified facility, or register your own private clinic.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {affiliations.map((a) => {
            const editing = editingId === a.id;
            const schedule = scheduleFrom(a.schedule);
            const busy = busyId === a.id;
            return (
              <li key={a.id} className="rounded-2xl border border-sand-200 bg-white p-4">
                {editing ? (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Role at this clinic" htmlFor={`aff-role-${a.id}`}>
                        <Select id={`aff-role-${a.id}`} value={editRole} onChange={(e) => setEditRole(e.target.value)}>
                          {AFFILIATION_ROLES.map((r) => (
                            <option key={r} value={r}>{AFFILIATION_ROLE_LABELS[r]}</option>
                          ))}
                        </Select>
                      </Field>
                      <div className="flex items-end pb-2">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-brand-950">
                          <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={editActive} onChange={(e) => setEditActive(e.target.checked)} />
                          Currently practising here
                        </label>
                      </div>
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={editUseSchedule} onChange={(e) => setEditUseSchedule(e.target.checked)} />
                      Set a consultation schedule
                    </label>
                    {editUseSchedule ? (
                      <div className="rounded-xl border border-sand-200 bg-sand-50/60 p-3.5">
                        <ScheduleFields prefix={`edit-${a.id}`} days={editDays} start={editStart} end={editEnd} onChange={(p) => {
                          if (p.days !== undefined) setEditDays(p.days);
                          if (p.start !== undefined) setEditStart(p.start);
                          if (p.end !== undefined) setEditEnd(p.end);
                        }} />
                      </div>
                    ) : null}
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)} disabled={busy}>Cancel</Button>
                      <Button type="button" size="sm" onClick={() => saveEdit(a)} disabled={busy}>
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Save link
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-brand-950">
                        {a.clinic.name}
                        <span className="rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                          {AFFILIATION_ROLE_LABELS[a.role as AffiliationRole] ?? a.role}
                        </span>
                        {!a.isActive ? (
                          <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                            Not practising
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {a.clinic.district.name} · {a.clinic.address}
                      </p>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarDays className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                          {schedule ? formatSchedule(schedule) : "No consultation schedule set"}
                        </span>
                        {schedule ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {schedule.start}–{schedule.end}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => beginEdit(a)}
                        disabled={busy}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(a)}
                        disabled={busy}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:border-coral-300 hover:bg-coral-50 hover:text-coral-700 disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Trash2 className="h-3.5 w-3.5" aria-hidden />} Remove
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!locked ? (
        adding ? (
          <form onSubmit={addLink} noValidate className="rounded-2xl border border-brand-200 bg-brand-50/40 p-4 sm:p-5">
            <p className="text-[13px] font-bold text-brand-950">Link an existing verified clinic</p>
            {addError ? <FormAlert tone="error" className="mt-3">{addError}</FormAlert> : null}
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label="Clinic" htmlFor="new-aff-clinic" required>
                <Select id="new-aff-clinic" value={newClinicId} onChange={(e) => setNewClinicId(e.target.value)}>
                  <option value="">Select a clinic…</option>
                  {choices.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.district.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Your role" htmlFor="new-aff-role">
                <Select id="new-aff-role" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
                  {AFFILIATION_ROLES.map((r) => (
                    <option key={r} value={r}>{AFFILIATION_ROLE_LABELS[r]}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-brand-700" checked={newUseSchedule} onChange={(e) => setNewUseSchedule(e.target.checked)} />
              Add a consultation schedule (optional)
            </label>
            {newUseSchedule ? (
              <div className="mt-3 rounded-xl border border-sand-200 bg-white p-3.5">
                <ScheduleFields prefix="new-aff" days={newDays} start={newStart} end={newEnd} onChange={(p) => {
                  if (p.days !== undefined) setNewDays(p.days);
                  if (p.start !== undefined) setNewStart(p.start);
                  if (p.end !== undefined) setNewEnd(p.end);
                }} />
              </div>
            ) : null}
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)} disabled={addingPending}>Cancel</Button>
              <Button type="submit" size="sm" disabled={addingPending || choices.length === 0}>
                {addingPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />} Link clinic
              </Button>
            </div>
            {clinics.length === 0 ? <p className="mt-2 text-xs text-slate-500">There are no other verified clinics available to link right now.</p> : null}
          </form>
        ) : (
          <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(true)} disabled={choices.length === 0}>
            <Plus className="h-4 w-4" aria-hidden /> Link a verified clinic
          </Button>
        )
      ) : null}
    </div>
  );
}

/** Tiny link back to the public directory (used in portal cards). */
export function PortalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline">
      {children}
    </Link>
  );
}

export const PORTAL_DOC_TYPE_OPTIONS = DOCUMENT_TYPES;
export type PortalFacilityType = FacilityType;
