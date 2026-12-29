import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Building2,
  CalendarClock,
  ClipboardCheck,
  GraduationCap,
  MapPinned,
  ScrollText,
  ShieldAlert,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { BarList, DonutChart, TrendChart } from "@/components/workspace/charts";
import { ExpiryScanButton } from "@/components/workspace/expiry-scan-button";
import { Panel, StatCard } from "@/components/workspace/ui";
import { requirePageUser } from "@/lib/auth";
import { FACILITY_TYPE_LABELS, REGION_NAME, type FacilityType } from "@/lib/constants";
import { daysUntil, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { getAdminMetrics } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard — Registry administration" };

export default async function AdminDashboardPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const m = await getAdminMetrics();
  const t = m.totals;

  const statusSegments = [
    { label: "Verified", value: m.doctorCounts.VERIFIED, color: "#176B56" },
    { label: "Pending", value: m.doctorCounts.PENDING, color: "#D99A2B" },
    { label: "Rejected", value: m.doctorCounts.REJECTED, color: "#EE9F8A" },
    { label: "Suspended", value: m.doctorCounts.SUSPENDED, color: "#BC482F" },
    { label: "Expired", value: m.doctorCounts.EXPIRED, color: "#94A3B8" },
  ];

  const topDistricts = [...m.byDistrict].sort((a, b) => b.count - a.count).slice(0, 8);
  const expiringTotal = t.expiringSoonDoctors + t.expiringSoonClinics;

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Regional overview"
        title="Registry dashboard"
        description={`Live picture of every doctor and facility in the ${REGION_NAME} — verification workload, licence expiry risk and registry growth.`}
        actions={
          <>
            <ExpiryScanButton variant="secondary" />
            <Link
              href="/admin/verifications"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <ClipboardCheck className="h-4 w-4" aria-hidden /> Verification queue
              {t.pendingDoctors + t.pendingClinics > 0 ? (
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums">{t.pendingDoctors + t.pendingClinics}</span>
              ) : null}
            </Link>
          </>
        }
      />

      {/* KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Verified doctors"
          value={formatNumber(t.verifiedDoctors)}
          icon={BadgeCheck}
          tone="brand"
          href="/admin/doctors?status=VERIFIED"
          hint={`${formatNumber(t.doctors)} doctors registered in total`}
        />
        <StatCard
          label="Awaiting verification"
          value={formatNumber(t.pendingDoctors + t.pendingClinics)}
          icon={ClipboardCheck}
          tone="amber"
          href="/admin/verifications"
          hint={`${t.pendingDoctors} doctor${t.pendingDoctors === 1 ? "" : "s"} · ${t.pendingClinics} clinic${t.pendingClinics === 1 ? "" : "s"} in the queue`}
        />
        <StatCard
          label="Published clinics"
          value={formatNumber(t.verifiedClinics)}
          icon={Building2}
          tone="sky"
          href="/admin/clinics?status=VERIFIED"
          hint={`${formatNumber(t.clinics)} facilities on file · ${formatNumber(t.unaffiliatedDoctors)} independent doctors`}
        />
        <StatCard
          label="Licences expiring ≤ 30 days"
          value={formatNumber(expiringTotal)}
          icon={CalendarClock}
          tone={expiringTotal > 0 ? "coral" : "slate"}
          hint={`${t.expiringSoonDoctors} doctors · ${t.expiringSoonClinics} clinics need renewal`}
        />
      </div>

      {/* Charts */}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={
            <span className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-brand-600" aria-hidden /> Registry growth
            </span>
          }
          description="New doctor and clinic records created over the last six months."
        >
          <TrendChart data={m.monthly} />
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-brand-600" aria-hidden /> Doctor status mix
            </span>
          }
          description="Share of all doctor records in each verification state."
        >
          <DonutChart segments={statusSegments} centerLabel="Doctors" centerValue={formatNumber(t.doctors)} />
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <GraduationCap className="h-5 w-5 text-brand-600" aria-hidden /> Doctors by specialty
            </span>
          }
          description={`Top specialties shown individually; ${m.bySpecialty.length > 8 ? "smaller ones grouped as other" : "all recorded specialties"}.`}
        >
          <BarList
            items={m.bySpecialty.map((s) => ({ label: s.name, value: s.count }))}
            emptyText="No specialties recorded yet."
            colorClassName="bg-brand-600"
          />
        </Panel>
        <Panel
          title={
            <span className="flex items-center gap-2">
              <MapPinned className="h-5 w-5 text-brand-600" aria-hidden /> Doctors by district
            </span>
          }
          description="Unique doctors with an active clinic link in each district."
        >
          <BarList
            items={topDistricts.map((d) => ({ label: d.name, value: d.count }))}
            emptyText="No districts configured yet."
            colorClassName="bg-amber-500"
          />
        </Panel>
      </div>

      {/* Pending queues */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title="Doctors awaiting review"
          description="Oldest submissions first — the queue is ordered by submission time."
          actions={
            <Link href="/admin/verifications" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
              Open queue <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          {m.pending.doctors.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No doctors are waiting for review.</p>
          ) : (
            <ul className="divide-y divide-sand-200">
              {m.pending.doctors.map((d) => (
                <li key={d.id}>
                  <Link href={`/admin/doctors/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-brand-50/40">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                      <UserRound className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-brand-950">{d.fullName}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {d.primarySpecialization} · {d._count.qualifications} qualification{d._count.qualifications === 1 ? "" : "s"} · submitted {formatDate(d.submittedAt)}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {m.pending.doctors.length > 0 ? (
            <div className="border-t border-sand-200 px-5 py-3 text-xs text-slate-500">
              Showing the {m.pending.doctors.length} oldest of {t.pendingDoctors} pending doctors.
            </div>
          ) : null}
        </Panel>

        <Panel
          title="Clinics awaiting review"
          description="Facility applications are checked for licence validity before publishing."
          actions={
            <Link href="/admin/clinics?status=PENDING" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
              View pending clinics <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          {m.pending.clinics.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No clinics are waiting for review.</p>
          ) : (
            <ul className="divide-y divide-sand-200">
              {m.pending.clinics.map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/clinics/${c.id}`} className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-brand-50/40">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
                      <Building2 className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-brand-950">{c.name}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {FACILITY_TYPE_LABELS[c.facilityType as FacilityType] ?? c.facilityType} · {c.district.name} · submitted {formatDate(c.submittedAt)}
                      </span>
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {m.pending.clinics.length > 0 ? (
            <div className="border-t border-sand-200 px-5 py-3 text-xs text-slate-500">
              Showing the {m.pending.clinics.length} oldest of {t.pendingClinics} pending clinics.
            </div>
          ) : null}
        </Panel>
      </div>

      {/* Expiring + audit */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel
          title={
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-coral-600" aria-hidden /> Licence renewals due
            </span>
          }
          description="Verified and pending records whose licence expires within 30 days."
        >
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Doctors</h3>
              {m.expiring.doctors.length === 0 ? (
                <p className="text-sm text-slate-500">No doctor licences due.</p>
              ) : (
                <ul className="space-y-2.5">
                  {m.expiring.doctors.map((d) => {
                    const days = daysUntil(d.licenseExpiryDate);
                    return (
                      <li key={d.id}>
                        <Link href={`/admin/doctors/${d.id}`} className="block rounded-xl border border-sand-200 px-3 py-2.5 transition-colors hover:border-amber-300 hover:bg-amber-50/40">
                          <span className="block truncate text-sm font-bold text-brand-950">{d.fullName}</span>
                          <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>{formatDate(d.licenseExpiryDate)}</span>
                            <span className="font-bold text-amber-700">{days === 0 ? "Today" : `${days}d left`}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Clinics</h3>
              {m.expiring.clinics.length === 0 ? (
                <p className="text-sm text-slate-500">No clinic licences due.</p>
              ) : (
                <ul className="space-y-2.5">
                  {m.expiring.clinics.map((c) => {
                    const days = daysUntil(c.licenseExpiryDate);
                    return (
                      <li key={c.id}>
                        <Link href={`/admin/clinics/${c.id}`} className="block rounded-xl border border-sand-200 px-3 py-2.5 transition-colors hover:border-amber-300 hover:bg-amber-50/40">
                          <span className="block truncate text-sm font-bold text-brand-950">{c.name}</span>
                          <span className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>{formatDate(c.licenseExpiryDate)}</span>
                            <span className="font-bold text-amber-700">{days === 0 ? "Today" : `${days}d left`}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
          {expiringTotal === 0 ? (
            <p className="mt-3 rounded-xl border border-brand-100 bg-brand-50 px-3.5 py-2.5 text-xs font-semibold text-brand-800">
              Every active licence is valid for more than 30 days. Use “Run expiry scan” to check for newly expired records and notify holders.
            </p>
          ) : null}
        </Panel>

        <Panel
          title={
            <span className="flex items-center gap-2">
              <ScrollText className="h-5 w-5 text-brand-600" aria-hidden /> Recent activity
            </span>
          }
          description="Every change to the registry is recorded in the append-only audit trail."
          actions={
            <Link href="/admin/audit" className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
              Full audit trail <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          }
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-sand-200">
            {m.recentAudit.map((entry) => (
              <li key={entry.id} className="px-5 py-3">
                <p className="text-sm leading-snug text-slate-700">{entry.summary}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="rounded bg-sand-100 px-1.5 py-0.5 font-mono font-semibold text-slate-600">{entry.action}</span>
                  <span>{entry.actorName ?? "System"}</span>
                  <span>·</span>
                  <time dateTime={entry.createdAt.toISOString()}>{formatDateTime(entry.createdAt)}</time>
                </p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Quick links */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { href: "/admin/notifications", icon: Bell, title: "Alerts & notices", text: `${t.unreadNotifications} unread admin notification${t.unreadNotifications === 1 ? "" : "s"}` },
          { href: "/admin/doctors?status=SUSPENDED", icon: ShieldAlert, title: "Suspended records", text: `${t.suspendedDoctors} doctors · ${t.suspendedClinics} clinics suspended` },
          { href: "/admin/doctors?status=EXPIRED", icon: CalendarClock, title: "Expired licences", text: `${t.expiredDoctors} doctors · ${t.expiredClinics} clinics expired` },
          { href: "/admin/audit?entityType=Doctor", icon: ScrollText, title: "Verification history", text: `${formatNumber(t.totalQualifications)} qualifications · ${formatNumber(t.verifiedQualifications)} verified` },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="group flex items-start gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50/30">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <item.icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-brand-950 group-hover:text-brand-800">{item.title}</span>
              <span className="mt-0.5 block text-xs leading-snug text-slate-500">{item.text}</span>
            </span>
          </Link>
        ))}
      </div>

      <p className="mt-6 text-center text-[11px] text-slate-400">
        Metrics generated {formatDateTime(new Date(m.generatedAt))} · figures update on every page load.
      </p>
    </>
  );
}
