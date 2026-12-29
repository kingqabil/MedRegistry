import Link from "next/link";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  Plus,
  Stethoscope,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { Panel, StatCard } from "@/components/workspace/ui";
import { StatusBadge } from "@/components/ui/badges";
import { Avatar } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { FACILITY_TYPE_LABELS, type FacilityType } from "@/lib/constants";
import { daysUntil, formatDate, formatNumber } from "@/lib/format";
import { getExpiringLicences, getPendingCounts, getStaffClinics, getStaffDoctors } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registration desk overview" };

export default async function OfficerOverviewPage() {
  await requirePageUser(["REGISTRATION_OFFICER"]);
  const [pending, doctors, clinics, expiring] = await Promise.all([
    getPendingCounts(),
    getStaffDoctors({ pageSize: 6 }),
    getStaffClinics({ pageSize: 6 }),
    getExpiringLicences(),
  ]);
  const expiringTotal = expiring.doctors.length + expiring.clinics.length;

  return (
    <>
      <PageHeader
        eyebrow="Registration desk"
        title="Registration desk overview"
        description="Register doctors and facilities, keep their records accurate and make sure every submission reaches the administrator ready for verification."
        actions={
          <>
            <Link
              href="/officer/doctors/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" aria-hidden /> Register a doctor
            </Link>
            <Link
              href="/officer/clinics/new"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-sand-300 bg-white px-4 text-sm font-semibold text-brand-900 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50"
            >
              <Plus className="h-4 w-4" aria-hidden /> Register a clinic
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Doctors in the register"
          value={formatNumber(doctors.total)}
          icon={Stethoscope}
          tone="brand"
          href="/officer/doctors"
          hint="Open the doctor register"
        />
        <StatCard
          label="Facilities in the register"
          value={formatNumber(clinics.total)}
          icon={Building2}
          tone="sky"
          href="/officer/clinics"
          hint="Open the clinic register"
        />
        <StatCard
          label="Awaiting admin verification"
          value={formatNumber(pending.total)}
          icon={ClipboardCheck}
          tone="amber"
          href="/officer/doctors?status=PENDING"
          hint={`${pending.doctors} doctors · ${pending.clinics} clinics pending`}
        />
        <StatCard
          label="Licences expiring ≤ 30 days"
          value={formatNumber(expiringTotal)}
          icon={CalendarClock}
          tone={expiringTotal > 0 ? "coral" : "slate"}
          hint={`${expiring.doctors.length} doctors · ${expiring.clinics.length} clinics`}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title="Latest doctor records"
          description="Newest submissions appear first. Select a doctor to view documents, update details or add qualifications."
          actions={
            <Link href="/officer/doctors" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
              Full register <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          {doctors.items.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              <p>No doctors registered yet.</p>
              <Link href="/officer/doctors/new" className="mt-2 inline-flex font-semibold text-brand-700 hover:underline">
                Register the first doctor
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-sand-200">
              {doctors.items.map((d) => (
                <li key={d.id}>
                  <Link href={`/officer/doctors/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-brand-50/40">
                    <Avatar name={d.fullName} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-brand-950">{d.fullName}</span>
                        <StatusBadge status={d.verificationStatus} size="sm" />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {d.primarySpecialization} · submitted {formatDate(d.submittedAt)}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Latest clinic records"
          description="Newest facilities first. Open a facility to verify its address, link doctors and upload licence documents."
          actions={
            <Link href="/officer/clinics" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
              Full register <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          {clinics.items.length === 0 ? (
            <div className="px-5 py-8 text-center text-sm text-slate-500">
              <p>No facilities registered yet.</p>
              <Link href="/officer/clinics/new" className="mt-2 inline-flex font-semibold text-brand-700 hover:underline">
                Register the first clinic
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-sand-200">
              {clinics.items.map((c) => (
                <li key={c.id}>
                  <Link href={`/officer/clinics/${c.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-brand-50/40">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
                      <Building2 className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-bold text-brand-950">{c.name}</span>
                        <StatusBadge status={c.verificationStatus} size="sm" />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {FACILITY_TYPE_LABELS[c.facilityType as FacilityType] ?? c.facilityType} · {c.district.name} · {c._count.affiliations} doctor
                        {c._count.affiliations === 1 ? "" : "s"}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-brand-600" aria-hidden /> Pending verification
            </span>
          }
          description="Submissions waiting for the super admin's decision. Use these queues to follow up on incomplete applications."
        >
          <ul className="divide-y divide-sand-200">
            <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
              <span className="flex items-center gap-2.5 text-sm font-semibold text-brand-950">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700">
                  <Users className="h-4 w-4" aria-hidden />
                </span>
                Doctor applications
              </span>
              <Link href="/officer/doctors?status=PENDING" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:underline">
                {pending.doctors} pending <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </li>
            <li className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
              <span className="flex items-center gap-2.5 text-sm font-semibold text-brand-950">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-amber-50 text-amber-700">
                  <Building2 className="h-4 w-4" aria-hidden />
                </span>
                Facility applications
              </span>
              <Link href="/officer/clinics?status=PENDING" className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-700 hover:underline">
                {pending.clinics} pending <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </li>
          </ul>
          <div className="mt-4 rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
            <p className="font-bold text-brand-950">Reminder — changes need re-verification</p>
            <p className="mt-0.5">
              Editing a doctor or clinic profile, uploading documents or adding a qualification sends the record back to Pending review. Photo uploads
              and the doctor&apos;s availability toggle never reset verification.
            </p>
          </div>
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-coral-600" aria-hidden /> Licences nearing expiry
            </span>
          }
          description="Records expiring within 30 days. Expiry reminders are sent to doctors automatically; contact facilities directly if a renewal is overdue."
        >
          {expiringTotal === 0 ? (
            <p className="rounded-xl border border-brand-100 bg-brand-50 px-4 py-5 text-center text-sm font-semibold text-brand-800">
              No licences are due for renewal in the next 30 days.
            </p>
          ) : (
            <ul className="divide-y divide-sand-200">
              {expiring.doctors.slice(0, 4).map((d) => {
                const days = daysUntil(d.licenseExpiryDate);
                return (
                  <li key={d.id}>
                    <Link href={`/officer/doctors/${d.id}`} className="flex items-center justify-between gap-3 py-2.5 transition-colors first:pt-0 hover:text-brand-800">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-brand-950">{d.fullName}</span>
                        <span className="block text-xs text-slate-500">Doctor · expires {formatDate(d.licenseExpiryDate)}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{days === 0 ? "Today" : `${days}d left`}</span>
                    </Link>
                  </li>
                );
              })}
              {expiring.clinics.slice(0, 4).map((c) => {
                const days = daysUntil(c.licenseExpiryDate);
                return (
                  <li key={c.id}>
                    <Link href={`/officer/clinics/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 transition-colors last:pb-0 hover:text-brand-800">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-brand-950">{c.name}</span>
                        <span className="block text-xs text-slate-500">Clinic · {c.district.name} · expires {formatDate(c.licenseExpiryDate)}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">{days === 0 ? "Today" : `${days}d left`}</span>
                    </Link>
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
