import Link from "next/link";
import { RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass, selectClass } from "@/components/ui/form";
import { FACILITY_TYPES, FACILITY_TYPE_LABELS } from "@/lib/constants";

function FieldShell({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={className}>
      <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

export function DoctorFilters({
  action = "/doctors",
  values,
  specialties,
  districts,
  clinics,
  clearHref = "/doctors",
}: {
  action?: string;
  values: { q?: string; specialty?: string; district?: string; clinic?: string; license?: string; accepting?: boolean };
  specialties: string[];
  districts: Array<{ id: string; name: string; slug: string }>;
  clinics?: Array<{ id: string; name: string; district: { name: string } }>;
  clearHref?: string;
}) {
  const hasActive = Boolean(values.q || values.specialty || values.district || values.clinic || values.license || values.accepting);
  return (
    <form action={action} method="get" className="rounded-2xl border border-sand-200 bg-white p-4 shadow-card sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-bold text-brand-950">
          <SlidersHorizontal className="h-4 w-4 text-brand-600" aria-hidden /> Refine your search
        </p>
        {hasActive ? (
          <Link href={clearHref} className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Clear all
          </Link>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <FieldShell label="Keyword" className="lg:col-span-4">
          <input type="search" name="q" defaultValue={values.q ?? ""} placeholder="Name, specialty, clinic…" className={inputClass} />
        </FieldShell>
        {clinics ? (
          <FieldShell label="Clinic" className="lg:col-span-3">
            <select name="clinic" defaultValue={values.clinic ?? ""} className={selectClass}>
              <option value="">Any clinic</option>
              {clinics.map((c) => (
                <option key={c.id} value={c.id}>{c.name} — {c.district.name}</option>
              ))}
            </select>
          </FieldShell>
        ) : (
          <FieldShell label="Specialty" className="lg:col-span-3">
            <select name="specialty" defaultValue={values.specialty ?? ""} className={selectClass}>
              <option value="">All specialties</option>
              {specialties.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </FieldShell>
        )}
        <FieldShell label="District" className="lg:col-span-3">
          <select name="district" defaultValue={values.district ?? ""} className={selectClass}>
            <option value="">All districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>{d.name}</option>
            ))}
          </select>
        </FieldShell>
        <div className="flex items-end lg:col-span-2">
          <label className="flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl border border-sand-300 bg-white px-3 text-sm font-medium text-brand-950">
            <input type="checkbox" name="accepting" value="1" defaultChecked={values.accepting} className="h-4 w-4 rounded accent-brand-700" />
            Accepting new
          </label>
        </div>
      </div>
      {clinics ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <FieldShell label="Specialty" className="lg:col-span-3">
            <select name="specialty" defaultValue={values.specialty ?? ""} className={selectClass}>
              <option value="">All specialties</option>
              {specialties.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </FieldShell>
          <FieldShell label="Licence number" className="lg:col-span-3">
            <input type="text" name="license" defaultValue={values.license ?? ""} placeholder="e.g. PMDC-4821" className={inputClass} />
          </FieldShell>
        </div>
      ) : null}
      <div className="mt-4 flex items-center justify-end gap-2">
        <Button type="submit">Apply filters</Button>
      </div>
    </form>
  );
}

export function ClinicFilters({
  values,
  districts,
  specialties,
}: {
  values: { q?: string; type?: string; district?: string; specialty?: string };
  districts: Array<{ id: string; name: string; slug: string }>;
  specialties: string[];
}) {
  const hasActive = Boolean(values.q || values.type || values.district || values.specialty);
  return (
    <form action="/clinics" method="get" className="rounded-2xl border border-sand-200 bg-white p-4 shadow-card sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-bold text-brand-950">
          <SlidersHorizontal className="h-4 w-4 text-brand-600" aria-hidden /> Refine facilities
        </p>
        {hasActive ? (
          <Link href="/clinics" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:text-brand-900">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Clear all
          </Link>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <FieldShell label="Keyword" className="lg:col-span-4">
          <input type="search" name="q" defaultValue={values.q ?? ""} placeholder="Facility, area or doctor…" className={inputClass} />
        </FieldShell>
        <FieldShell label="Facility type" className="lg:col-span-3">
          <select name="type" defaultValue={values.type ?? ""} className={selectClass}>
            <option value="">All types</option>
            {FACILITY_TYPES.map((t) => (
              <option key={t} value={t}>{FACILITY_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </FieldShell>
        <FieldShell label="District" className="lg:col-span-3">
          <select name="district" defaultValue={values.district ?? ""} className={selectClass}>
            <option value="">All districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>{d.name}</option>
            ))}
          </select>
        </FieldShell>
        <FieldShell label="Specialty offered" className="lg:col-span-2">
          <select name="specialty" defaultValue={values.specialty ?? ""} className={selectClass}>
            <option value="">Any</option>
            {specialties.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </FieldShell>
      </div>
      <div className="mt-4 flex items-center justify-end gap-2">
        <Button type="submit">Apply filters</Button>
      </div>
    </form>
  );
}
