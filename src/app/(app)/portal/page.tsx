import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  Circle,
  Clock3,
  ExternalLink,
  FileText,
  GraduationCap,
  IdCard,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { AvailabilityToggle } from "@/components/portal/portal-widgets";
import { NotificationList } from "@/components/workspace/notification-list";
import { StatCard } from "@/components/workspace/ui";
import { StatusBadge, VerifiedPill } from "@/components/ui/badges";
import { Avatar, EmptyState, Notice } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { requirePageUser } from "@/lib/auth";
import { FEE_CURRENCY } from "@/lib/constants";
import { cn, daysUntil, formatDate, formatDateTime, formatSchedule, toDateInput } from "@/lib/format";
import { getDoctorForUser, getDoctorNotifications } from "@/lib/queries/portal";

export const dynamic = "force-dynamic";

export const metadata = { title: "My practice — Doctor portal" };

export default async function PortalOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const user = await requirePageUser(["DOCTOR"]);
  const sp = await searchParams;
  const doctor = await getDoctorForUser(user.id);

  if (!doctor) {
    return (
      <>
        <PageHeader eyebrow="Doctor portal" title={`Welcome, ${user.name}`} />
        <EmptyState
          icon={<Stethoscope className="h-5 w-5" aria-hidden />}
          title="No doctor profile is linked to this account yet"
          description="Contact the Regional Health Authority so they can link your registration record to this login. Once linked, your verification progress, documents and clinics appear here."
          action={
            <Button asChild variant="secondary">
              <Link href="/">Back to the public directory</Link>
            </Button>
          }
        />
      </>
    );
  }

  const { notifications, unreadCount } = await getDoctorNotifications(user.id, 6);
  const verifiedQuals = doctor.qualifications.filter((q) => q.status === "VERIFIED");
  const activeAffiliations = doctor.affiliations.filter((a) => a.isActive);
  const licenseDays = daysUntil(doctor.licenseExpiryDate);
  const expired = licenseDays < 0;
  const identityDone = Boolean(doctor.identityVerifiedAt);
  const licenseDone = Boolean(doctor.licenseVerifiedAt) && !expired;
  const qualDone = verifiedQuals.length > 0;
  const steps = [
    {
      title: "Identity verified",
      body: "Your national ID or passport has been checked against the original document.",
      done: identityDone,
      href: "/portal/profile",
      cta: "Profile & documents",
    },
    {
      title: "Medical licence verified",
      body: expired
        ? "Your licence has expired. Update the expiry date and upload the renewed certificate."
        : "Your licence number, dates and certificate are confirmed with the issuing council.",
      done: licenseDone,
      href: "/portal/profile",
      cta: "Update licence",
    },
    {
      title: "Qualification verified",
      body: "At least one degree or certification has been reviewed and accepted.",
      done: qualDone,
      href: "/portal/qualifications",
      cta: "Manage qualifications",
    },
  ];
  const completed = steps.filter((s) => s.done).length;
  const isVerified = doctor.verificationStatus === "VERIFIED";
  const nextStep = steps.find((s) => !s.done);
  const suspended = doctor.verificationStatus === "SUSPENDED";

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title={`Welcome, ${doctor.fullName}`}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-xs font-semibold text-slate-700">{doctor.registrationNumber}</span>
            <span aria-hidden>·</span>
            <span>{doctor.primarySpecialization}</span>
            <span aria-hidden>·</span>
            <StatusBadge status={doctor.verificationStatus} size="sm" />
          </span>
        }
        actions={
          <>
            <AvailabilityToggle doctorId={doctor.id} initial={doctor.isAcceptingPatients} />
            {isVerified ? (
              <Button asChild variant="secondary">
                <Link href={`/doctors/${doctor.id}`} target="_blank">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Public profile
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      {sp.welcome ? (
        <Notice tone="success" className="mb-5 flex items-start gap-2.5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold">Your application has been submitted.</span> The Authority will review your identity, licence
            and qualifications. You can track progress below — nothing is published publicly until verification is complete.
          </span>
        </Notice>
      ) : null}

      {doctor.verificationStatus === "REJECTED" ? (
        <Notice tone="danger" className="mb-5">
          <p className="font-semibold">Your application was not approved.</p>
          {doctor.statusReason ? <p className="mt-1">Reviewer note: {doctor.statusReason}</p> : null}
          <p className="mt-1">Correct the items raised, then contact the Authority or resubmit the affected details for another review.</p>
        </Notice>
      ) : null}
      {suspended ? (
        <Notice tone="danger" className="mb-5">
          <p className="font-semibold">This record is suspended.</p>
          {doctor.statusReason ? <p className="mt-1">Reason: {doctor.statusReason}</p> : null}
          <p className="mt-1">Your profile is hidden from the public directory and edits are locked until the Authority reinstates it.</p>
        </Notice>
      ) : null}
      {!expired && licenseDays <= 30 && doctor.verificationStatus !== "REJECTED" ? (
        <Notice tone="warning" className="mb-5">
          <p className="font-semibold">
            Your medical licence expires in {licenseDays === 0 ? "today" : `${licenseDays} day${licenseDays === 1 ? "" : "s"}`} ({formatDate(doctor.licenseExpiryDate)}).
          </p>
          <p className="mt-1">
            Upload the renewed certificate and update the expiry date before {formatDate(doctor.licenseExpiryDate)} to stay in the public
            directory.{" "}
            <Link href="/portal/profile" className="font-semibold underline underline-offset-2">
              Update licence →
            </Link>
          </p>
        </Notice>
      ) : null}
      {expired ? (
        <Notice tone="danger" className="mb-5">
          <p className="font-semibold">Your medical licence expired on {formatDate(doctor.licenseExpiryDate)}.</p>
          <p className="mt-1">
            Your public profile is hidden until a valid licence is verified. Update the expiry date and upload the renewed certificate in
            your profile.{" "}
            <Link href="/portal/profile" className="font-semibold underline underline-offset-2">
              Renew now →
            </Link>
          </p>
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Verification progress"
          value={`${completed} of 3`}
          hint={nextStep ? `Next: ${nextStep.title.toLowerCase()}` : isVerified ? "Fully verified — live in the directory" : "All checks passed — awaiting final approval"}
          icon={ShieldCheck}
          tone={completed === 3 ? "brand" : "amber"}
        />
        <StatCard
          label="Qualifications"
          value={`${verifiedQuals.length}/${doctor.qualifications.length}`}
          hint={`${doctor.qualifications.length === 1 ? "1 qualification" : `${doctor.qualifications.length} qualifications`} on file · verified / total`}
          icon={GraduationCap}
          tone="sky"
          href="/portal/qualifications"
        />
        <StatCard
          label="Active clinics"
          value={activeAffiliations.length}
          hint={
            activeAffiliations.length === 0
              ? "You practise independently — link or register a clinic"
              : activeAffiliations
                  .slice(0, 2)
                  .map((a) => a.clinic.name)
                  .join(", ") + (activeAffiliations.length > 2 ? ` +${activeAffiliations.length - 2}` : "")
          }
          icon={Building2}
          tone="brand"
          href="/portal/clinics"
        />
        <StatCard
          label="Licence expiry"
          value={expired ? "Expired" : `${licenseDays}d`}
          hint={`${formatDate(doctor.licenseExpiryDate)} · ${expired ? "renewal required" : licenseDays <= 30 ? "renew soon" : "valid"}`}
          icon={expired ? ShieldAlert : CalendarClock}
          tone={expired ? "coral" : licenseDays <= 30 ? "amber" : "slate"}
          href="/portal/profile"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-soft">
            <div className="relative overflow-hidden border-b border-sand-200 bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 px-5 py-6 text-white sm:px-6">
              <div aria-hidden className="paper-grid absolute inset-0 opacity-[0.18]" />
              <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <Avatar
                    name={doctor.fullName}
                    photoUrl={doctor.photoDocumentId ? `/api/documents/${doctor.photoDocumentId}` : null}
                    size="lg"
                    className="ring-2 ring-white/40"
                  />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-100">Registered practitioner</p>
                    <p className="mt-1 font-display text-2xl leading-tight">{doctor.fullName}</p>
                    <p className="mt-1 text-sm text-brand-50/90">
                      {doctor.primarySpecialization}
                      {doctor.yearsOfExperience != null ? ` · ${doctor.yearsOfExperience} yrs experience` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  {isVerified ? <VerifiedPill className="border-white/25 bg-white/15 text-white" label="Verified by the Authority" /> : <StatusBadge status={doctor.verificationStatus} />}
                  <span className="text-[11px] text-brand-50/80">Member since {formatDate(doctor.createdAt)}</span>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl text-brand-950">Verification checklist</h2>
                <span className="text-xs font-semibold text-slate-500">Updated {formatDateTime(doctor.updatedAt)}</span>
              </div>
              <div className="mt-4 flex items-center gap-2" aria-hidden>
                {steps.map((s, i) => (
                  <div key={i} className={cn("h-2 flex-1 rounded-full", s.done ? "bg-brand-600" : "bg-sand-200")} />
                ))}
              </div>
              <ol className="mt-5 space-y-3">
                {steps.map((s) => (
                  <li
                    key={s.title}
                    className={cn(
                      "flex flex-wrap items-start gap-3 rounded-2xl border p-4",
                      s.done ? "border-brand-200/70 bg-brand-50/40" : "border-sand-200 bg-sand-50/40",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full",
                        s.done ? "bg-brand-600 text-white" : "bg-white text-slate-400 ring-1 ring-sand-300",
                      )}
                    >
                      {s.done ? <Check className="h-4 w-4" aria-hidden /> : <Circle className="h-4 w-4" aria-hidden />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-brand-950">
                        {s.title}
                        <span className="sr-only">{s.done ? " — complete" : " — pending"}</span>
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-slate-600">{s.body}</p>
                    </div>
                    {!s.done && !suspended ? (
                      <Link
                        href={s.href}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sand-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                      >
                        {s.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ol>
              {doctor.reviewedAt ? (
                <p className="mt-4 text-xs text-slate-500">
                  Last reviewed {formatDateTime(doctor.reviewedAt)}
                  {doctor.reviewedBy?.name ? ` by ${doctor.reviewedBy.name}` : ""}.
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl text-brand-950">My clinics</h2>
              <Button asChild variant="ghost" size="sm">
                <Link href="/portal/clinics">
                  Manage clinics <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </div>
            {doctor.affiliations.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-sand-300 bg-sand-50/60 p-5 text-sm text-slate-600">
                <p className="font-semibold text-brand-950">You are listed as practising independently.</p>
                <p className="mt-1">
                  Link an existing verified clinic where you consult, or register your own private clinic for licensing. Clinics are
                  optional.
                </p>
                <Button asChild variant="secondary" size="sm" className="mt-3">
                  <Link href="/portal/clinics">
                    <Building2 className="h-4 w-4" aria-hidden /> Add a clinic
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {doctor.affiliations.map((a) => (
                  <li key={a.id} className="rounded-2xl border border-sand-200 bg-sand-50/40 p-4">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-brand-950">
                      <Building2 className="h-4 w-4 text-brand-600" aria-hidden />
                      {a.clinic.verificationStatus === "VERIFIED" ? (
                        <Link href={`/clinics/${a.clinic.id}`} className="hover:underline" target="_blank">
                          {a.clinic.name}
                        </Link>
                      ) : (
                        a.clinic.name
                      )}
                      {!a.isActive ? (
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          Not practising
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {a.clinic.district.name} · {a.role === "OWNER" ? "Owner" : a.role === "VISITING_CONSULTANT" ? "Visiting Consultant" : "Full-Time Practitioner"}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600">
                      <Clock3 className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                      {a.schedule ? formatSchedule(a.schedule) : "No consultation schedule set"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
            <h2 className="font-display text-xl text-brand-950">Quick actions</h2>
            <div className="mt-3 space-y-1.5">
              {[
                { href: "/portal/profile", label: "Edit profile & documents", icon: UserRound },
                { href: "/portal/qualifications", label: "Add a qualification", icon: GraduationCap },
                { href: "/portal/clinics", label: "Link or register a clinic", icon: Building2 },
                { href: "/portal/account", label: "Change password", icon: IdCard },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-brand-50 hover:text-brand-900"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700">
                    <item.icon className="h-4 w-4" aria-hidden />
                  </span>
                  {item.label}
                  <ArrowRight className="ml-auto h-4 w-4 text-slate-400" aria-hidden />
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl text-brand-950">Alerts & notices</h2>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-coral-50 px-2 py-0.5 text-[11px] font-bold text-coral-700 ring-1 ring-coral-100">
                  {unreadCount} unread
                </span>
              ) : null}
            </div>
            <div className="mt-3">
              <NotificationList
                notifications={notifications.map((n) => ({ ...n, createdAt: n.createdAt.toISOString(), readAt: n.readAt ? n.readAt.toISOString() : null }))}
                unreadCount={unreadCount}
                compact
              />
            </div>
            {notifications.length > 0 ? (
              <Button asChild variant="ghost" size="sm" className="mt-3 w-full">
                <Link href="/portal/notifications">
                  View all notifications <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            ) : null}
          </section>

          <section className="rounded-2xl border border-sand-200 bg-sand-50/60 p-5">
            <h2 className="flex items-center gap-2 font-display text-lg text-brand-950">
              <FileText className="h-4 w-4 text-brand-600" aria-hidden /> Practice snapshot
            </h2>
            <dl className="mt-2 divide-y divide-sand-200 text-sm">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">License number</dt>
                <dd className="font-mono text-xs font-semibold text-brand-950">{doctor.licenseNumber}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">License issued</dt>
                <dd className="font-semibold text-brand-950">{formatDate(doctor.licenseIssueDate)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">Languages</dt>
                <dd className="text-right font-semibold text-brand-950">{doctor.languages.join(", ") || "—"}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">National ID on file</dt>
                <dd className="font-semibold text-brand-950">•••• {doctor.nationalIdLast4}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">Consultation currency</dt>
                <dd className="font-semibold text-brand-950">{FEE_CURRENCY}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Licence expiry alerts are sent to {doctor.phone}
              {doctor.email ? ` and ${doctor.email}` : ""} starting 30 days before expiry.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
