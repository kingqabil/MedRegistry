import Link from "next/link";
import {
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  ClipboardCheck,
  ClipboardList,
  Minus,
  Stethoscope,
} from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { Panel } from "@/components/workspace/ui";
import { EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badges";
import { requirePageUser } from "@/lib/auth";
import { FACILITY_TYPE_LABELS, type FacilityType } from "@/lib/constants";
import { daysUntil, formatDate } from "@/lib/format";
import { getVerificationQueue } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verification queue — Registry administration" };

function CheckPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={
        ok
          ? "inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-800"
          : "inline-flex items-center gap-1 rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500"
      }
    >
      {ok ? <Check className="h-3 w-3" aria-hidden /> : <Minus className="h-3 w-3" aria-hidden />}
      {label}
      <span className="sr-only">{ok ? " — complete" : " — pending"}</span>
    </span>
  );
}

export default async function AdminVerificationsPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const { doctors, clinics } = await getVerificationQueue();

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Verification workflow"
        title="Verification queue"
        description="Every pending doctor and facility application, oldest first. Nothing is published to the public directory until both its documents are checked and the record is approved."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
            <Stethoscope className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-3xl leading-none text-brand-950">{doctors.length}</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Doctors waiting</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
            <Building2 className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-3xl leading-none text-brand-950">{clinics.length}</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Clinics waiting</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
            <ClipboardCheck className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-3xl leading-none text-brand-950">{doctors.length + clinics.length}</p>
            <p className="mt-1 text-xs font-semibold text-slate-500">Total in queue</p>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-brand-600" aria-hidden /> Doctor applications
            </span>
          }
          description="Approval requires verified identity documents, a verified unexpired licence and at least one verified qualification."
          bodyClassName="p-0"
        >
          {doctors.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" aria-hidden />}
                title="No doctor applications waiting"
                description="New self-registrations and desk registrations appear here as soon as they are submitted."
              />
            </div>
          ) : (
            <ul className="divide-y divide-sand-200">
              {doctors.map((d) => {
                const licenceDays = daysUntil(d.licenseExpiryDate);
                const identityOk = Boolean(d.identityVerifiedAt);
                const licenceOk = Boolean(d.licenseVerifiedAt) && licenceDays >= 0;
                const qualsOk = d.qualifications.length > 0;
                const ready = identityOk && licenceOk && qualsOk;
                return (
                  <li key={d.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/doctors/${d.id}`} className="font-semibold text-brand-950 hover:underline">
                          {d.fullName}
                        </Link>
                        <StatusBadge status="PENDING" size="sm" />
                        {ready ? (
                          <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Ready to approve</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{d.registrationNumber}</span> · {d.primarySpecialization} · submitted {formatDate(d.submittedAt)}
                        {d.licenseExpiryDate ? ` · licence expires ${formatDate(d.licenseExpiryDate)}` : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <CheckPill ok={identityOk} label="Identity" />
                        <CheckPill ok={licenceOk} label={licenceDays < 0 ? "Licence expired" : "Licence"} />
                        <CheckPill ok={qualsOk} label={`Verified quals ${d.qualifications.length}/${d._count.qualifications}`} />
                        <span className="inline-flex items-center gap-1 rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                          {d._count.affiliations} {d._count.affiliations === 1 ? "clinic link" : "clinic links"}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {licenceDays <= 30 && licenceDays >= 0 ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                          <CalendarClock className="h-3.5 w-3.5" aria-hidden /> {licenceDays === 0 ? "Expires today" : `${licenceDays}d left`}
                        </span>
                      ) : null}
                      <Link
                        href={`/admin/doctors/${d.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-800"
                      >
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Review
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> Facility applications
            </span>
          }
          description="A clinic is approved once its facility licence is verified, unexpired and checked against the uploaded certificate."
          bodyClassName="p-0"
        >
          {clinics.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardList className="h-5 w-5" aria-hidden />}
                title="No clinic applications waiting"
                description="Private clinics registered by doctors and facilities added by officers appear here for review."
              />
            </div>
          ) : (
            <ul className="divide-y divide-sand-200">
              {clinics.map((c) => {
                const licenceDays = daysUntil(c.licenseExpiryDate);
                const licenceOk = Boolean(c.licenseVerifiedAt) && licenceDays >= 0;
                return (
                  <li key={c.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/clinics/${c.id}`} className="font-semibold text-brand-950 hover:underline">
                          {c.name}
                        </Link>
                        <StatusBadge status="PENDING" size="sm" />
                        {licenceOk ? (
                          <span className="rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Ready to approve</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        <span className="font-mono">{c.registrationNumber}</span> · {FACILITY_TYPE_LABELS[c.facilityType as FacilityType] ?? c.facilityType} · {c.district.name} · submitted{" "}
                        {formatDate(c.submittedAt)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <CheckPill ok={licenceOk} label={licenceDays < 0 ? "Licence expired" : "Facility licence"} />
                        <span className="inline-flex items-center gap-1 rounded-full border border-sand-200 bg-sand-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                          {c._count.affiliations} {c._count.affiliations === 1 ? "doctor linked" : "doctors linked"}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/admin/clinics/${c.id}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-brand-800"
                      >
                        Review <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
