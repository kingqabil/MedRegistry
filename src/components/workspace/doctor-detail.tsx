import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  ExternalLink,
  FileText,
  GraduationCap,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import { PageHeader } from "./workspace-shell";
import { Panel } from "./ui";
import { Button } from "@/components/ui/button";
import { ExpiryWarning, QualificationBadge, StatusBadge } from "@/components/ui/badges";
import { Avatar, Notice } from "@/components/ui/misc";
import { AddQualificationForm, DocumentManager, type DocumentRow } from "@/components/portal/portal-widgets";
import {
  DoctorCheckToggles,
  DoctorStatusActions,
  NationalIdReveal,
  QualificationReviewActions,
} from "@/components/review/doctor-review-controls";
import { UnlinkAffiliationButton } from "@/components/review/clinic-review-controls";
import {
  GENDER_LABELS,
  VERIFICATION_STATUS_LABELS,
  type DocumentType,
} from "@/lib/constants";
import {
  ageFromDob,
  cn,
  daysUntil,
  formatDate,
  formatDateTime,
  formatFileSize,
  formatSchedule,
  maskNationalId,
} from "@/lib/format";
import type { DoctorDetail } from "@/lib/queries/admin";

const STAFF_DOC_TYPES: DocumentType[] = ["NATIONAL_ID", "MEDICAL_LICENSE", "PROFILE_PHOTO", "OTHER"];

function ChecklistRow({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        className={cn(
          "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full",
          ok ? "bg-brand-600 text-white" : "border border-sand-300 bg-sand-100 text-slate-400",
        )}
      >
        {ok ? <Check className="h-3 w-3" aria-hidden /> : <CircleAlert className="h-3 w-3" aria-hidden />}
      </span>
      <span className="min-w-0">
        <span className={cn("block text-sm font-semibold", ok ? "text-brand-950" : "text-slate-600")}>{label}</span>
        {detail ? <span className="mt-0.5 block text-xs leading-snug text-slate-500">{detail}</span> : null}
      </span>
    </li>
  );
}

export function DoctorDetailView({ doctor, mode }: { doctor: DoctorDetail; mode: "admin" | "officer" }) {
  const isAdmin = mode === "admin";
  const base = isAdmin ? "/admin" : "/officer";
  const suspended = doctor.verificationStatus === "SUSPENDED";
  const rejected = doctor.verificationStatus === "REJECTED";
  const expired = daysUntil(doctor.licenseExpiryDate) < 0;
  const licenceDays = daysUntil(doctor.licenseExpiryDate);
  const verifiedQuals = doctor.qualifications.filter((q) => q.status === "VERIFIED").length;
  const pendingQuals = doctor.qualifications.filter((q) => q.status === "PENDING").length;
  const isVerified = doctor.verificationStatus === "VERIFIED";

  const blockers: string[] = [];
  if (!doctor.identityVerifiedAt) blockers.push("identity documents verified");
  if (!doctor.licenseVerifiedAt) blockers.push("medical licence verified");
  if (verifiedQuals === 0) blockers.push("at least one verified qualification");
  if (expired) blockers.push("a renewed, unexpired licence (update the expiry date)");

  const documents: DocumentRow[] = doctor.documents.map((d) => ({
    id: d.id,
    type: d.type,
    title: d.title,
    originalName: d.originalName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt.toISOString(),
  }));

  const profile: Array<[string, React.ReactNode]> = [
    ["Full name", doctor.fullName],
    ["Gender", GENDER_LABELS[doctor.gender]],
    ["Date of birth", `${formatDate(doctor.dateOfBirth)} (${ageFromDob(doctor.dateOfBirth)} years)`],
    ["Phone", doctor.phone],
    ["Email", doctor.email ?? "—"],
    ["Primary specialization", doctor.primarySpecialization],
    ["Sub-specialties", doctor.subSpecialties.length > 0 ? doctor.subSpecialties.join(", ") : "—"],
    ["Languages", doctor.languages.length > 0 ? doctor.languages.join(", ") : "—"],
    ["Years of experience", doctor.yearsOfExperience != null ? `${doctor.yearsOfExperience} years` : "—"],
    ["Accepting new patients", doctor.isAcceptingPatients ? "Yes" : "No"],
  ];

  return (
    <>
      <PageHeader
        eyebrow={isAdmin ? "Doctor record · verification review" : "Registration desk · doctor record"}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {doctor.fullName}
            <StatusBadge status={doctor.verificationStatus} />
          </span>
        }
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{doctor.registrationNumber}</span> · {doctor.primarySpecialization} · licence{" "}
            <span className="font-mono font-semibold text-brand-900">{doctor.licenseNumber}</span>
          </>
        }
        back={{ href: `${base}/doctors`, label: "Back to doctor register" }}
        actions={
          <>
            {isVerified ? (
              <Button asChild variant="secondary">
                <Link href={`/doctors/${doctor.id}`} target="_blank">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Public profile
                </Link>
              </Button>
            ) : null}
            <Button asChild variant={isAdmin ? "outline" : "default"}>
              <Link href={`${base}/doctors/${doctor.id}/edit`}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit record
              </Link>
            </Button>
          </>
        }
      />

      {isAdmin ? (
        <div className="mb-5 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">Verification decision</p>
              <p className="mt-0.5 text-sm text-slate-600">
                {isVerified
                  ? "This doctor is verified and live in the public directory."
                  : rejected
                    ? "This application was rejected. Reopen it so the doctor can correct the details and resubmit."
                    : suspended
                      ? "This registration is suspended and hidden from the public directory."
                      : expired
                        ? "The licence has expired. Update the expiry date before approving."
                        : "Check the documents and qualifications, then approve to publish."}
              </p>
            </div>
            <DoctorStatusActions doctorId={doctor.id} doctorName={doctor.fullName} status={doctor.verificationStatus} blockers={blockers} />
          </div>
        </div>
      ) : (
        <div className="mb-5 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-sm text-brand-900">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <span>
              You can update this record and upload documents. Any change you save is sent to the administrator for verification. Approval,
              rejection and suspension are handled by the super admin in the admin workspace.
            </span>
          </p>
        </div>
      )}

      {rejected ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden /> Application rejected
          </p>
          {doctor.statusReason ? <p className="mt-1">Reason: {doctor.statusReason}</p> : null}
          {doctor.reviewedAt ? <p className="mt-1 text-xs opacity-80">Decision recorded {formatDateTime(doctor.reviewedAt)}{doctor.reviewedBy?.name ? ` by ${doctor.reviewedBy.name}` : ""}.</p> : null}
        </Notice>
      ) : null}
      {suspended ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden /> Registration suspended
          </p>
          {doctor.statusReason ? <p className="mt-1">Reason: {doctor.statusReason}</p> : null}
          <p className="mt-1 text-xs opacity-80">Suspended records are hidden from the public directory and cannot be edited or approved by staff. Reopen the record or approve it to reinstate once the issue is resolved.</p>
        </Notice>
      ) : null}
      {!suspended && expired ? (
        <Notice tone="warning" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden /> Licence expired on {formatDate(doctor.licenseExpiryDate)}
          </p>
          <p className="mt-1">
            The doctor must update the expiry date and upload the renewed licence certificate. After the update the record returns to Pending review.
          </p>
        </Notice>
      ) : null}
      {doctor.verificationStatus === "PENDING" && isAdmin && blockers.length === 0 ? (
        <Notice tone="success" className="mb-5 flex items-center gap-2">
          <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden /> Every verification check is complete — this application is ready to approve.
        </Notice>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Panel
            title={
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden /> Verification checks
              </span>
            }
            description={
              isAdmin
                ? "Mark each check complete only after comparing the uploaded documents with the recorded details."
                : "The administrator completes these checks. You cannot change them."
            }
          >
            <DoctorCheckToggles
              doctorId={doctor.id}
              identityVerifiedAt={doctor.identityVerifiedAt ? formatDate(doctor.identityVerifiedAt) : null}
              licenseVerifiedAt={doctor.licenseVerifiedAt ? formatDate(doctor.licenseVerifiedAt) : null}
              identityVerifiedBy={doctor.identityVerifiedBy?.name ?? null}
              licenseVerifiedBy={doctor.licenseVerifiedBy?.name ?? null}
              readOnly={!isAdmin}
            />
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-brand-600" aria-hidden /> Qualifications
                <span className="ml-1 rounded-full bg-sand-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">{doctor.qualifications.length}</span>
              </span>
            }
            description={
              pendingQuals > 0
                ? `${verifiedQuals} verified · ${pendingQuals} waiting for review. At least one verified qualification is required to approve the doctor.`
                : "Degrees, fellowships and certifications on file. At least one verified qualification is required to approve the doctor."
            }
            actions={!suspended ? <AddQualificationForm doctorId={doctor.id} /> : undefined}
            bodyClassName={doctor.qualifications.length === 0 ? "p-5" : "p-0"}
          >
            {doctor.qualifications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50/60 px-4 py-6 text-center text-sm text-slate-500">
                No qualifications have been recorded yet. Add the primary medical degree at minimum, with its certificate document.
              </p>
            ) : (
              <ul className="divide-y divide-sand-200">
                {doctor.qualifications.map((q) => (
                  <li key={q.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-display text-lg leading-snug text-brand-950">{q.title}</h3>
                          <QualificationBadge status={q.status} />
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600">
                          {q.institution}
                          <span className="text-slate-400"> · </span>
                          {q.country}
                          <span className="text-slate-400"> · </span>
                          Graduated {q.graduationYear}
                        </p>
                        {q.status === "VERIFIED" ? (
                          <p className="mt-1 text-xs font-semibold text-brand-700">
                            Verified {q.verifiedAt ? formatDate(q.verifiedAt) : ""}
                            {q.verifiedBy?.name ? ` by ${q.verifiedBy.name}` : ""}
                          </p>
                        ) : q.status === "PENDING" ? (
                          <p className="mt-1 text-xs font-semibold text-amber-700">Submitted {formatDate(q.createdAt)} — awaiting review</p>
                        ) : (
                          <p className="mt-1 text-xs font-semibold text-coral-700">
                            Rejected{q.reviewNote ? ` — ${q.reviewNote}` : ""}
                          </p>
                        )}
                      </div>
                      {isAdmin && !rejected ? (
                        <QualificationReviewActions
                          qualificationId={q.id}
                          qualificationTitle={q.title}
                          status={q.status}
                          doctorName={doctor.fullName}
                        />
                      ) : null}
                    </div>
                    {q.documents.length > 0 ? (
                      <ul className="mt-3 flex flex-wrap gap-2">
                        {q.documents.map((doc) => (
                          <li key={doc.id}>
                            <a
                              href={`/api/documents/${doc.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-sand-200 bg-sand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-800 transition-colors hover:border-brand-300 hover:bg-brand-50"
                              title={`${doc.originalName} · ${formatFileSize(doc.sizeBytes)}`}
                            >
                              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{doc.title || doc.originalName}</span>
                              <span className="shrink-0 font-normal text-slate-400">{formatFileSize(doc.sizeBytes)}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 text-xs text-slate-400">No certificate document is attached.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> Clinic affiliations
                <span className="ml-1 rounded-full bg-sand-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">{doctor.affiliations.length}</span>
              </span>
            }
            description="Facilities this doctor consults at. Associations are optional — doctors without a clinic are listed as independent practitioners."
            bodyClassName={doctor.affiliations.length === 0 ? "p-5" : "p-0"}
          >
            {doctor.affiliations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50/60 px-4 py-6 text-center text-sm text-slate-500">
                No clinic links yet. Link a doctor from a facility page, or add one from the doctor&apos;s portal or registration wizard.
              </p>
            ) : (
              <ul className="divide-y divide-sand-200">
                {doctor.affiliations.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`${base}/clinics/${a.clinic.id}`} className="font-semibold text-brand-950 hover:underline">
                          {a.clinic.name}
                        </Link>
                        <StatusBadge status={a.clinic.verificationStatus} size="sm" />
                        {!a.isActive ? (
                          <span className="rounded-full border border-sand-300 bg-sand-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Inactive link</span>
                        ) : null}
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-semibold text-brand-800">{a.role.replace(/_/g, " ")}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden /> {a.clinic.district.name}
                        </span>
                        <span>·</span>
                        <span>{a.clinic._count.affiliations} doctor{a.clinic._count.affiliations === 1 ? "" : "s"} linked</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        <span className="font-semibold text-slate-500">Schedule:</span> {formatSchedule(a.schedule)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`${base}/clinics/${a.clinic.id}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                      >
                        Facility <ExternalLink className="h-3 w-3" aria-hidden />
                      </Link>
                      <UnlinkAffiliationButton affiliationId={a.id} doctorName={`${doctor.fullName} (${a.clinic.name})`} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-brand-600" aria-hidden /> Supporting documents
              </span>
            }
            description="Identity, licence and other documents not attached to a specific qualification. Files are stored privately and every view is access-checked."
          >
            <DocumentManager
              endpoint={`/api/doctors/${doctor.id}/documents`}
              types={STAFF_DOC_TYPES}
              documents={documents}
              locked={!isAdmin && suspended}
              lockedMessage="This record is suspended. Reopen it before uploading documents."
            />
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <UserRound className="h-5 w-5 text-brand-600" aria-hidden /> Personal &amp; professional details
              </span>
            }
            actions={
              isAdmin ? (
                <Link href={`${base}/doctors/${doctor.id}/edit`} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                </Link>
              ) : null
            }
          >
            <dl className="grid gap-x-8 gap-y-3.5 text-sm sm:grid-cols-2">
              {profile.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold text-brand-950">{value}</dd>
                </div>
              ))}
              <div className="min-w-0">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  National ID / passport {isAdmin ? "" : `(last 4: ${doctor.nationalIdLast4 ?? "—"})`}
                </dt>
                <dd className="mt-0.5 font-semibold text-brand-950">
                  {isAdmin ? (
                    <NationalIdReveal
                      doctorId={doctor.id}
                      masked={maskNationalId(doctor.nationalIdLast4 ?? "••••")}
                      last4={doctor.nationalIdLast4}
                    />
                  ) : (
                    <span className="font-mono text-sm">{doctor.nationalIdLast4 ? maskNationalId(doctor.nationalIdLast4) : "Not recorded"}</span>
                  )}
                </dd>
              </div>
            </dl>
            {isAdmin ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-sand-200 bg-sand-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden />
                The identity number is encrypted at rest with AES-256-GCM. Revealing it decrypts the value for this response only and writes a
                <span className="font-mono font-semibold"> PII_ACCESSED </span> entry to the audit trail.
              </p>
            ) : null}
            {doctor.biography ? (
              <div className="mt-4 border-t border-sand-200 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Biography</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">{doctor.biography}</p>
              </div>
            ) : null}
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel
            title={
              <span className="flex items-center gap-2">
                <Avatar name={doctor.fullName} size="sm" /> {VERIFICATION_STATUS_LABELS[doctor.verificationStatus]}
              </span>
            }
            description="Approval checklist"
          >
            <ul className="space-y-3">
              <ChecklistRow
                ok={Boolean(doctor.identityVerifiedAt)}
                label="Identity documents verified"
                detail={doctor.identityVerifiedAt ? `${formatDate(doctor.identityVerifiedAt)}${doctor.identityVerifiedBy?.name ? ` · ${doctor.identityVerifiedBy.name}` : ""}` : "Not yet checked"}
              />
              <ChecklistRow
                ok={Boolean(doctor.licenseVerifiedAt) && !expired}
                label="Medical licence verified & unexpired"
                detail={
                  doctor.licenseVerifiedAt
                    ? `${formatDate(doctor.licenseVerifiedAt)}${doctor.licenseVerifiedBy?.name ? ` · ${doctor.licenseVerifiedBy.name}` : ""}${expired ? " · expired" : ""}`
                    : expired
                      ? "Licence expired"
                      : "Not yet checked"
                }
              />
              <ChecklistRow
                ok={verifiedQuals > 0}
                label="At least one verified qualification"
                detail={`${verifiedQuals} verified of ${doctor.qualifications.length} recorded`}
              />
              <ChecklistRow
                ok={!expired}
                label="Licence expiry in the future"
                detail={`Expires ${formatDate(doctor.licenseExpiryDate)}`}
              />
            </ul>
            {isAdmin && blockers.length > 0 && !isVerified && !rejected ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
                <p className="font-bold">Still required before approval</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Panel>

          <Panel title="Medical licence" description="Displayed on the public profile once verified.">
            <dl className="divide-y divide-sand-200 text-sm">
              <div className="pb-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Licence number</dt>
                <dd className="mt-0.5 font-mono font-bold text-brand-950">{doctor.licenseNumber}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Issued</dt>
                <dd className="mt-0.5 font-semibold text-brand-950">{formatDate(doctor.licenseIssueDate)}</dd>
              </div>
              <div className="pt-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Expires</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold text-brand-950">
                  {formatDate(doctor.licenseExpiryDate)}
                  {expired ? (
                    <span className="rounded-full bg-coral-50 px-2 py-0.5 text-[11px] font-bold text-coral-700">Expired {Math.abs(licenceDays)}d ago</span>
                  ) : licenceDays <= 30 ? (
                    <ExpiryWarning days={licenceDays} className="px-2 py-0.5 text-[11px]" />
                  ) : (
                    <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">{licenceDays}d left</span>
                  )}
                </dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Record &amp; account">
            <dl className="divide-y divide-sand-200 text-sm">
              <div className="flex items-start justify-between gap-4 pb-2.5">
                <dt className="shrink-0 text-slate-500">Registration no.</dt>
                <dd className="min-w-0 text-right font-mono text-xs font-bold text-brand-950">{doctor.registrationNumber}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Portal account</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {doctor.user ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 break-all">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden /> {doctor.user.email}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-semibold text-slate-500">
                        {doctor.user.isActive ? "Active" : "Disabled"}
                        {doctor.user.lastLoginAt ? ` · last login ${formatDate(doctor.user.lastLoginAt)}` : " · never signed in"}
                      </span>
                    </>
                  ) : (
                    <span className="text-slate-500">No login linked</span>
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Created</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {formatDateTime(doctor.createdAt)}
                  {doctor.createdBy?.name ? <span className="block text-[11px] font-semibold text-slate-500">by {doctor.createdBy.name}</span> : null}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Last submitted</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">{formatDateTime(doctor.submittedAt)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2.5">
                <dt className="shrink-0 text-slate-500">Last decision</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {doctor.reviewedAt ? (
                    <>
                      {formatDateTime(doctor.reviewedAt)}
                      {doctor.reviewedBy?.name ? <span className="block text-[11px] font-semibold text-slate-500">by {doctor.reviewedBy.name}</span> : null}
                    </>
                  ) : (
                    <span className="text-slate-500">Awaiting review</span>
                  )}
                </dd>
              </div>
            </dl>
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-slate-500">
              <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden />
              Expiry alerts for this doctor are sent to {doctor.phone}
              {doctor.email ? ` and ${doctor.email}` : ""} 30 days before the licence expires.
            </p>
          </Panel>

          {isVerified ? (
            <Link
              href={`/doctors/${doctor.id}`}
              target="_blank"
              className="flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-700 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <span className="inline-flex items-center gap-2">
                <Stethoscope className="h-4 w-4" aria-hidden /> View public profile
              </span>
              <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
        </aside>
      </div>
    </>
  );
}
