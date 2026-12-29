import Link from "next/link";
import { ArrowUpRight, Building2, Check, Minus, Search, Stethoscope } from "lucide-react";
import { Pagination, buildQuery } from "@/components/public/pagination";
import { ExpiryWarning, StatusBadge } from "@/components/ui/badges";
import { Avatar, EmptyState } from "@/components/ui/misc";
import {
  FACILITY_TYPES,
  FACILITY_TYPE_LABELS,
  SPECIALTIES,
  VERIFICATION_STATUSES,
  VERIFICATION_STATUS_LABELS,
  type FacilityType,
  type VerificationStatus,
} from "@/lib/constants";
import { cn, daysUntil, formatDate } from "@/lib/format";
import {
  getStaffClinics,
  getStaffDoctors,
  normalizeFacilityType,
  normalizeStatus,
} from "@/lib/queries/admin";
import { getActiveDistricts } from "@/lib/queries/public";
import { ExportMenu } from "./export-menu";
import { FilterField, FilterForm } from "./filter-form";
import { Panel } from "./ui";

type BasePath = "/admin" | "/officer";

const selectClass =
  "h-10 w-full rounded-xl border border-sand-300 bg-white px-3 text-sm text-brand-950 shadow-soft focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
const inputClass = selectClass;

function compactQuery(record: Record<string, string | number | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(record)) {
    if (v !== undefined && v !== null && String(v) !== "") out[k] = String(v);
  }
  return out;
}

function Readiness({ doctor }: { doctor: { identityVerifiedAt: Date | null; licenseVerifiedAt: Date | null; licenseExpiryDate: Date; qualificationCount: number; verifiedQualificationCount: number } }) {
  const licenseExpired = daysUntil(doctor.licenseExpiryDate) < 0;
  const items = [
    { label: "ID", ok: Boolean(doctor.identityVerifiedAt), title: "Identity documents verified" },
    { label: "Licence", ok: Boolean(doctor.licenseVerifiedAt) && !licenseExpired, title: "Medical licence verified and unexpired" },
    {
      label: `Quals ${doctor.verifiedQualificationCount}/${doctor.qualificationCount}`,
      ok: doctor.verifiedQualificationCount > 0,
      title: "At least one verified qualification",
    },
  ];
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item.label}
          title={item.title}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold",
            item.ok ? "border-brand-200 bg-brand-50 text-brand-800" : "border-sand-200 bg-sand-50 text-slate-500",
          )}
        >
          {item.ok ? <Check className="h-3 w-3" aria-hidden /> : <Minus className="h-3 w-3" aria-hidden />}
          {item.label}
          <span className="sr-only">{item.ok ? " — complete" : " — pending"}</span>
        </li>
      ))}
    </ul>
  );
}

// ─── Doctor register ─────────────────────────────────────────────────────────

export interface StaffDoctorRegisterFilters {
  q?: string;
  status?: string;
  specialty?: string;
  district?: string;
  clinic?: string;
  page?: number;
}

export async function StaffDoctorRegister({ basePath, filters }: { basePath: BasePath; filters: StaffDoctorRegisterFilters }) {
  const [result, districts] = await Promise.all([getStaffDoctors(filters), getActiveDistricts()]);
  const status = normalizeStatus(filters.status) ?? "";
  const query = compactQuery({
    q: filters.q,
    status: filters.status,
    specialty: filters.specialty,
    district: filters.district,
    clinic: filters.clinic,
  });
  const hasFilters = Object.keys(query).length > 0;

  return (
    <div className="space-y-5">
      <Panel bodyClassName="p-4 sm:p-5">
        <FilterForm>
          <FilterField label="Search" htmlFor="f-q" className="min-w-[14rem] flex-[2]">
            <input id="f-q" name="q" type="search" defaultValue={filters.q ?? ""} placeholder="Name, registration no., licence, phone…" className={inputClass} />
          </FilterField>
          <FilterField label="Status" htmlFor="f-status">
            <select id="f-status" name="status" defaultValue={status} className={selectClass}>
              <option value="">All statuses</option>
              {VERIFICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {VERIFICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Specialty" htmlFor="f-specialty">
            <select id="f-specialty" name="specialty" defaultValue={filters.specialty ?? ""} className={selectClass}>
              <option value="">All specialties</option>
              {Array.from(new Set([...(filters.specialty ? [filters.specialty] : []), ...SPECIALTIES])).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="District" htmlFor="f-district">
            <select id="f-district" name="district" defaultValue={filters.district ?? ""} className={selectClass}>
              <option value="">All districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Clinic name" htmlFor="f-clinic">
            <input id="f-clinic" name="clinic" type="search" defaultValue={filters.clinic ?? ""} placeholder="e.g. Burco Regional Hospital" className={inputClass} />
          </FilterField>
        </FilterForm>
      </Panel>

      <Panel
        bodyClassName="p-0"
        title={
          <span className="flex items-center gap-2">
            <Stethoscope className="h-5 w-5 text-brand-600" aria-hidden /> {result.total} {result.total === 1 ? "doctor" : "doctors"}
          </span>
        }
        description={hasFilters ? "Filtered results. Exports include the same filters." : "Every doctor record in the registry, newest submissions first."}
        actions={<ExportMenu basePath="/api/export/doctors" query={query} />}
      >
        {result.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden />}
              title="No doctors match these filters"
              description="Try a different status, specialty or district, or clear the filters to see the full register."
              action={
                <Link href={`${basePath}/doctors`} className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Clear all filters
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sand-200 bg-sand-50/70 text-[11px] font-bold uppercase tracking-[0.09em] text-slate-500">
                  <th scope="col" className="px-5 py-3">Doctor</th>
                  <th scope="col" className="px-4 py-3">Specialty</th>
                  <th scope="col" className="px-4 py-3">Licence</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Verification checks</th>
                  <th scope="col" className="px-4 py-3">Submitted</th>
                  <th scope="col" className="px-5 py-3 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-200">
                {result.items.map((d) => {
                  const licenceDays = daysUntil(d.licenseExpiryDate);
                  const showExpiry = (d.verificationStatus === "VERIFIED" || d.verificationStatus === "PENDING") && licenceDays <= 30;
                  return (
                    <tr key={d.id} className="align-top transition-colors hover:bg-brand-50/30">
                      <td className="px-5 py-3.5">
                        <div className="flex items-start gap-3">
                          <Avatar name={d.fullName} size="sm" />
                          <div className="min-w-0">
                            <Link href={`${basePath}/doctors/${d.id}`} className="font-semibold text-brand-950 hover:underline">
                              {d.fullName}
                            </Link>
                            <p className="font-mono text-[11px] text-slate-500">{d.registrationNumber}</p>
                            <p className="mt-0.5 truncate text-xs text-slate-500">{d.email ?? d.phone}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {d.primarySpecialization}
                        {d._count.affiliations > 0 ? (
                          <p className="mt-1 text-xs text-slate-500">
                            {d._count.affiliations} {d._count.affiliations === 1 ? "clinic" : "clinics"}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-slate-400">No clinic</p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs font-semibold text-slate-800">{d.licenseNumber}</p>
                        <p className="mt-0.5 text-xs text-slate-500">Expires {formatDate(d.licenseExpiryDate)}</p>
                        {showExpiry ? <ExpiryWarning days={licenceDays} className="mt-1.5 px-2 py-0.5 text-[11px]" /> : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={d.verificationStatus} size="sm" />
                        {d.statusReason && (d.verificationStatus === "REJECTED" || d.verificationStatus === "SUSPENDED") ? (
                          <p className="mt-1.5 max-w-[15rem] text-xs leading-snug text-slate-500" title={d.statusReason}>
                            {d.statusReason.length > 72 ? `${d.statusReason.slice(0, 72)}…` : d.statusReason}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <Readiness
                          doctor={{
                            identityVerifiedAt: d.identityVerifiedAt,
                            licenseVerifiedAt: d.licenseVerifiedAt,
                            licenseExpiryDate: d.licenseExpiryDate,
                            qualificationCount: d._count.qualifications,
                            verifiedQualificationCount: d.qualifications.length,
                          }}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">{formatDate(d.submittedAt)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`${basePath}/doctors/${d.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                        >
                          Open <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {result.totalPages > 1 ? (
          <div className="border-t border-sand-200 px-5 pb-5">
            <Pagination basePath={`${basePath}/doctors`} page={result.page} totalPages={result.totalPages} params={query} />
          </div>
        ) : null}
      </Panel>
    </div>
  );
}

// ─── Clinic register ─────────────────────────────────────────────────────────

export interface StaffClinicRegisterFilters {
  q?: string;
  status?: string;
  type?: string;
  district?: string;
  page?: number;
}

export async function StaffClinicRegister({ basePath, filters }: { basePath: BasePath; filters: StaffClinicRegisterFilters }) {
  const [result, districts] = await Promise.all([getStaffClinics(filters), getActiveDistricts()]);
  const status = normalizeStatus(filters.status) ?? "";
  const type = normalizeFacilityType(filters.type) ?? "";
  const query = compactQuery({
    q: filters.q,
    status: filters.status,
    type: filters.type,
    district: filters.district,
  });
  const hasFilters = Object.keys(query).length > 0;

  return (
    <div className="space-y-5">
      <Panel bodyClassName="p-4 sm:p-5">
        <FilterForm>
          <FilterField label="Search" htmlFor="cf-q" className="min-w-[14rem] flex-[2]">
            <input id="cf-q" name="q" type="search" defaultValue={filters.q ?? ""} placeholder="Facility name, registration no., licence, address…" className={inputClass} />
          </FilterField>
          <FilterField label="Status" htmlFor="cf-status">
            <select id="cf-status" name="status" defaultValue={status} className={selectClass}>
              <option value="">All statuses</option>
              {VERIFICATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {VERIFICATION_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Facility type" htmlFor="cf-type">
            <select id="cf-type" name="type" defaultValue={type} className={selectClass}>
              <option value="">All types</option>
              {FACILITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {FACILITY_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="District" htmlFor="cf-district">
            <select id="cf-district" name="district" defaultValue={filters.district ?? ""} className={selectClass}>
              <option value="">All districts</option>
              {districts.map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </FilterField>
        </FilterForm>
      </Panel>

      <Panel
        bodyClassName="p-0"
        title={
          <span className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> {result.total} {result.total === 1 ? "facility" : "facilities"}
          </span>
        }
        description={hasFilters ? "Filtered results. Exports include the same filters." : "Every clinic and facility record, newest submissions first."}
        actions={<ExportMenu basePath="/api/export/clinics" query={query} />}
      >
        {result.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden />}
              title="No clinics match these filters"
              description="Try a different status, facility type or district, or clear the filters to see the full register."
              action={
                <Link href={`${basePath}/clinics`} className="text-sm font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Clear all filters
                </Link>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[940px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sand-200 bg-sand-50/70 text-[11px] font-bold uppercase tracking-[0.09em] text-slate-500">
                  <th scope="col" className="px-5 py-3">Facility</th>
                  <th scope="col" className="px-4 py-3">Type</th>
                  <th scope="col" className="px-4 py-3">District</th>
                  <th scope="col" className="px-4 py-3">Licence</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Doctors</th>
                  <th scope="col" className="px-4 py-3">Submitted</th>
                  <th scope="col" className="px-5 py-3 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-200">
                {result.items.map((c) => {
                  const licenceDays = daysUntil(c.licenseExpiryDate);
                  const showExpiry = (c.verificationStatus === "VERIFIED" || c.verificationStatus === "PENDING") && licenceDays <= 30;
                  return (
                    <tr key={c.id} className="align-top transition-colors hover:bg-brand-50/30">
                      <td className="px-5 py-3.5">
                        <Link href={`${basePath}/clinics/${c.id}`} className="font-semibold text-brand-950 hover:underline">
                          {c.name}
                        </Link>
                        <p className="font-mono text-[11px] text-slate-500">{c.registrationNumber}</p>
                        <p className="mt-0.5 max-w-[18rem] truncate text-xs text-slate-500">{c.address}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{FACILITY_TYPE_LABELS[c.facilityType as FacilityType] ?? c.facilityType}</td>
                      <td className="px-4 py-3.5 text-slate-700">{c.district.name}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs font-semibold text-slate-800">{c.licenseNumber}</p>
                        <p className="mt-0.5 text-xs text-slate-500">Expires {formatDate(c.licenseExpiryDate)}</p>
                        {showExpiry ? <ExpiryWarning days={licenceDays} className="mt-1.5 px-2 py-0.5 text-[11px]" /> : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={c.verificationStatus as VerificationStatus} size="sm" />
                        {c.statusReason && (c.verificationStatus === "REJECTED" || c.verificationStatus === "SUSPENDED") ? (
                          <p className="mt-1.5 max-w-[15rem] text-xs leading-snug text-slate-500" title={c.statusReason}>
                            {c.statusReason.length > 72 ? `${c.statusReason.slice(0, 72)}…` : c.statusReason}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">
                        {c._count.affiliations} {c._count.affiliations === 1 ? "doctor" : "doctors"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">{formatDate(c.submittedAt)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          href={`${basePath}/clinics/${c.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline"
                        >
                          Open <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {result.totalPages > 1 ? (
          <div className="border-t border-sand-200 px-5 pb-5">
            <Pagination basePath={`${basePath}/clinics`} page={result.page} totalPages={result.totalPages} params={query} />
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
