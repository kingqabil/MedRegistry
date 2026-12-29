import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  CircleAlert,
  Clock,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import { PageHeader } from "./workspace-shell";
import { Panel } from "./ui";
import { Button } from "@/components/ui/button";
import { ExpiryWarning, StatusBadge } from "@/components/ui/badges";
import { Avatar, Notice } from "@/components/ui/misc";
import { DocumentManager, type DocumentRow } from "@/components/portal/portal-widgets";
import {
  AddClinicDoctor,
  ClinicLicenseToggle,
  ClinicStatusActions,
  UnlinkAffiliationButton,
  type DoctorChoice,
} from "@/components/review/clinic-review-controls";
import { FACILITY_TYPE_LABELS, type DocumentType, type FacilityType } from "@/lib/constants";
import {
  cn,
  daysUntil,
  formatDate,
  formatDateTime,
  formatFeeRange,
  formatOperatingHours,
  formatSchedule,
} from "@/lib/format";
import type { ClinicDetail } from "@/lib/queries/admin";

const CLINIC_DOC_TYPES: DocumentType[] = ["CLINIC_LICENSE", "OTHER"];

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

export function ClinicDetailView({
  clinic,
  mode,
  doctorChoices,
}: {
  clinic: ClinicDetail;
  mode: "admin" | "officer";
  doctorChoices: DoctorChoice[];
}) {
  const isAdmin = mode === "admin";
  const base = isAdmin ? "/admin" : "/officer";
  const suspended = clinic.verificationStatus === "SUSPENDED";
  const rejected = clinic.verificationStatus === "REJECTED";
  const expired = daysUntil(clinic.licenseExpiryDate) < 0;
  const licenceDays = daysUntil(clinic.licenseExpiryDate);
  const isVerified = clinic.verificationStatus === "VERIFIED";
  const licenceDocCount = clinic.documents.filter((d) => d.type === "CLINIC_LICENSE").length;
  const activeDoctors = clinic.affiliations.filter((a) => a.isActive).length;
  const facilityLabel = FACILITY_TYPE_LABELS[clinic.facilityType as FacilityType] ?? clinic.facilityType;

  const blockers: string[] = [];
  if (!clinic.licenseVerifiedAt) blockers.push("facility licence verified");
  if (expired) blockers.push("a renewed, unexpired facility licence (update the expiry date)");

  const documents: DocumentRow[] = clinic.documents.map((d) => ({
    id: d.id,
    type: d.type,
    title: d.title,
    originalName: d.originalName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt.toISOString(),
  }));

  const details: Array<[string, React.ReactNode]> = [
    [
      "Facility type",
      <span key="type" className="inline-flex items-center gap-1.5">
        <Building2 className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {facilityLabel}
      </span>,
    ],
    [
      "District",
      <span key="district" className="inline-flex items-center gap-1.5">
        <MapPin className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {clinic.district.name}, {clinic.district.city}
      </span>,
    ],
    ["Address", clinic.address],
    ["GPS coordinates", <span key="gps" className="font-mono text-xs">{clinic.latitude.toFixed(5)}, {clinic.longitude.toFixed(5)}</span>],
    [
      "Phone",
      <a key="phone" href={`tel:${clinic.phone}`} className="inline-flex items-center gap-1.5 text-brand-800 hover:underline">
        <Phone className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {clinic.phone}
      </a>,
    ],
    [
      "Email",
      clinic.email ? (
        <a key="email" href={`mailto:${clinic.email}`} className="inline-flex items-center gap-1.5 break-all text-brand-800 hover:underline">
          <Mail className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden /> {clinic.email}
        </a>
      ) : (
        "—"
      ),
    ],
    [
      "Operating hours",
      <span key="hours" className="inline-flex items-start gap-1.5">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden /> {formatOperatingHours(clinic.operatingHours)}
      </span>,
    ],
    ["Consultation fees", formatFeeRange(clinic.consultationFeeMin, clinic.consultationFeeMax)],
  ];

  return (
    <>
      <PageHeader
        eyebrow={isAdmin ? "Facility record · verification review" : "Registration desk · facility record"}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {clinic.name}
            <StatusBadge status={clinic.verificationStatus} />
          </span>
        }
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{clinic.registrationNumber}</span> · {facilityLabel} · licence{" "}
            <span className="font-mono font-semibold text-brand-900">{clinic.licenseNumber}</span>
          </>
        }
        back={{ href: `${base}/clinics`, label: "Back to clinic register" }}
        actions={
          <>
            {isVerified ? (
              <Button asChild variant="secondary">
                <Link href={`/clinics/${clinic.id}`} target="_blank">
                  <ExternalLink className="h-4 w-4" aria-hidden /> Public page
                </Link>
              </Button>
            ) : null}
            <Button asChild variant={isAdmin ? "outline" : "default"}>
              <Link href={`${base}/clinics/${clinic.id}/edit`}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit facility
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
                  ? "This facility is verified and live in the public directory."
                  : rejected
                    ? "This facility application was rejected. Reopen it so the owner can correct the details and resubmit."
                    : suspended
                      ? "This facility is suspended and hidden from the public directory."
                      : expired
                        ? "The facility licence has expired. Update the expiry date before approving."
                        : "Compare the uploaded facility licence with the recorded details, then approve to publish."}
              </p>
            </div>
            <ClinicStatusActions clinicId={clinic.id} clinicName={clinic.name} status={clinic.verificationStatus} blockers={blockers} />
          </div>
        </div>
      ) : (
        <div className="mb-5 rounded-2xl border border-brand-100 bg-brand-50/70 px-4 py-3 text-sm text-brand-900">
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <span>
              You can update this facility, link doctors and upload licence documents. Every change you save is sent to the administrator for
              verification. Approval and suspension are handled by the super admin.
            </span>
          </p>
        </div>
      )}

      {rejected ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden /> Facility application rejected
          </p>
          {clinic.statusReason ? <p className="mt-1">Reason: {clinic.statusReason}</p> : null}
          {clinic.reviewedAt ? (
            <p className="mt-1 text-xs opacity-80">
              Decision recorded {formatDateTime(clinic.reviewedAt)}
              {clinic.reviewedBy?.name ? ` by ${clinic.reviewedBy.name}` : ""}.
            </p>
          ) : null}
        </Notice>
      ) : null}
      {suspended ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden /> Facility suspended
          </p>
          {clinic.statusReason ? <p className="mt-1">Reason: {clinic.statusReason}</p> : null}
          <p className="mt-1 text-xs opacity-80">
            Suspended facilities are hidden from the public directory. Staff editing and document uploads are locked until the record is reopened
            or reinstated.
          </p>
        </Notice>
      ) : null}
      {!suspended && expired ? (
        <Notice tone="warning" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarClock className="h-4 w-4 shrink-0" aria-hidden /> Facility licence expired on {formatDate(clinic.licenseExpiryDate)}
          </p>
          <p className="mt-1">Update the expiry date and upload the renewed facility licence. The facility returns to Pending review after any edit.</p>
        </Notice>
      ) : null}
      {clinic.verificationStatus === "PENDING" && isAdmin && blockers.length === 0 ? (
        <Notice tone="success" className="mb-5 flex items-center gap-2">
          <BadgeCheck className="h-4 w-4 shrink-0" aria-hidden /> Facility licence verified and unexpired — this facility is ready to approve.
        </Notice>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <Panel
            title={
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden /> Licence check
              </span>
            }
            description={
              isAdmin
                ? "Compare the uploaded facility licence with the recorded number and expiry, then mark it verified."
                : "The administrator completes this check. You cannot change it."
            }
          >
            <ClinicLicenseToggle
              clinicId={clinic.id}
              licenseVerifiedAt={clinic.licenseVerifiedAt ? formatDate(clinic.licenseVerifiedAt) : null}
              verifiedBy={clinic.licenseVerifiedBy?.name ?? null}
              readOnly={!isAdmin}
            />
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-brand-600" aria-hidden /> Facility details
              </span>
            }
            actions={
              <Link href={`${base}/clinics/${clinic.id}/edit`} className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:underline">
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
              </Link>
            }
          >
            <dl className="grid gap-x-8 gap-y-3.5 text-sm sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">{label}</dt>
                  <dd className="mt-0.5 break-words font-semibold text-brand-950">{value}</dd>
                </div>
              ))}
            </dl>
            {clinic.description ? (
              <div className="mt-4 border-t border-sand-200 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">About this facility</p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-slate-700">{clinic.description}</p>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2 border-t border-sand-200 pt-4">
              <a
                href={`https://www.openstreetmap.org/?mlat=${clinic.latitude}&mlon=${clinic.longitude}#map=16/${clinic.latitude}/${clinic.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden /> Open location in maps
              </a>
              {isVerified ? (
                <Link
                  href={`/clinics/${clinic.id}`}
                  target="_blank"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Public facility page
                </Link>
              ) : null}
            </div>
          </Panel>

          <Panel
            title={
              <span className="flex items-center gap-2">
                <Users className="h-5 w-5 text-brand-600" aria-hidden /> Doctors at this facility
                <span className="ml-1 rounded-full bg-sand-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">{clinic.affiliations.length}</span>
              </span>
            }
            description="Doctors linked to this facility. Associations are optional for doctors — independent practitioners are not linked to any clinic."
            actions={
              <AddClinicDoctor
                clinicId={clinic.id}
                doctors={doctorChoices.filter((d) => !clinic.affiliations.some((a) => a.doctor.id === d.id))}
              />
            }
            bodyClassName={clinic.affiliations.length === 0 ? "p-5" : "p-0"}
          >
            {clinic.affiliations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50/60 px-4 py-6 text-center text-sm text-slate-500">
                No doctors are linked to this facility yet. Use “Link a doctor” to add the first one.
              </p>
            ) : (
              <ul className="divide-y divide-sand-200">
                {clinic.affiliations.map((a) => {
                  const doc = a.doctor;
                  return (
                    <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                      <div className="flex min-w-0 items-start gap-3">
                        <Avatar name={doc.fullName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Link href={`${base}/doctors/${doc.id}`} className="font-semibold text-brand-950 hover:underline">
                              {doc.fullName}
                            </Link>
                            <StatusBadge status={doc.verificationStatus} size="sm" />
                            {!a.isActive ? (
                              <span className="rounded-full border border-sand-300 bg-sand-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">Inactive link</span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            <span className="font-mono">{doc.registrationNumber}</span> · {doc.primarySpecialization}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            <span className="font-semibold text-brand-800">{a.role.replace(/_/g, " ")}</span>
                            <span className="text-slate-400"> · </span>
                            {formatSchedule(a.schedule)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={`${base}/doctors/${doc.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                        >
                          Doctor record <ExternalLink className="h-3 w-3" aria-hidden />
                        </Link>
                        <UnlinkAffiliationButton affiliationId={a.id} doctorName={`${doc.fullName} (${clinic.name})`} />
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
                <FileText className="h-5 w-5 text-brand-600" aria-hidden /> Facility documents
              </span>
            }
            description="Facility licence and supporting documents. Files are stored privately and every view is access-checked."
          >
            <DocumentManager
              endpoint={`/api/clinics/${clinic.id}/documents`}
              types={CLINIC_DOC_TYPES}
              documents={documents}
              locked={!isAdmin && suspended}
              lockedMessage="This facility is suspended. Reopen or reinstate it before uploading documents."
            />
          </Panel>
        </div>

        <aside className="space-y-5">
          <Panel title="Facility checklist" description="Approval requirements">
            <ul className="space-y-3">
              <ChecklistRow
                ok={Boolean(clinic.licenseVerifiedAt)}
                label="Facility licence verified"
                detail={
                  clinic.licenseVerifiedAt
                    ? `${formatDate(clinic.licenseVerifiedAt)}${clinic.licenseVerifiedBy?.name ? ` · ${clinic.licenseVerifiedBy.name}` : ""}`
                    : "Not yet checked"
                }
              />
              <ChecklistRow
                ok={!expired}
                label="Licence expiry in the future"
                detail={`Expires ${formatDate(clinic.licenseExpiryDate)}`}
              />
              <ChecklistRow
                ok={licenceDocCount > 0}
                label="Facility licence document on file"
                detail={licenceDocCount > 0 ? `${licenceDocCount} licence document${licenceDocCount === 1 ? "" : "s"} uploaded` : "No licence certificate uploaded yet"}
              />
              <ChecklistRow
                ok={activeDoctors > 0}
                label="Doctors linked (optional)"
                detail={activeDoctors > 0 ? `${activeDoctors} active link${activeDoctors === 1 ? "" : "s"}` : "Facility can still be published without doctors"}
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

          <Panel title="Facility licence">
            <dl className="divide-y divide-sand-200 text-sm">
              <div className="pb-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Licence number</dt>
                <dd className="mt-0.5 font-mono font-bold text-brand-950">{clinic.licenseNumber}</dd>
              </div>
              <div className="py-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Issued</dt>
                <dd className="mt-0.5 font-semibold text-brand-950">{formatDate(clinic.licenseIssueDate)}</dd>
              </div>
              <div className="pt-2.5">
                <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">Expires</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-semibold text-brand-950">
                  {formatDate(clinic.licenseExpiryDate)}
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

          <Panel title="Record &amp; ownership">
            <dl className="divide-y divide-sand-200 text-sm">
              <div className="flex items-start justify-between gap-4 pb-2.5">
                <dt className="shrink-0 text-slate-500">Registration no.</dt>
                <dd className="min-w-0 text-right font-mono text-xs font-bold text-brand-950">{clinic.registrationNumber}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Created</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {formatDateTime(clinic.createdAt)}
                  {clinic.createdBy?.name ? <span className="block text-[11px] font-semibold text-slate-500">by {clinic.createdBy.name}</span> : null}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-slate-500">Last submitted</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">{formatDateTime(clinic.submittedAt)}</dd>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2.5">
                <dt className="shrink-0 text-slate-500">Last decision</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {clinic.reviewedAt ? (
                    <>
                      {formatDateTime(clinic.reviewedAt)}
                      {clinic.reviewedBy?.name ? <span className="block text-[11px] font-semibold text-slate-500">by {clinic.reviewedBy.name}</span> : null}
                    </>
                  ) : (
                    <span className="text-slate-500">Awaiting review</span>
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 pt-2.5">
                <dt className="shrink-0 text-slate-500">Owner</dt>
                <dd className="min-w-0 text-right font-semibold text-brand-950">
                  {clinic.affiliations.find((a) => a.role === "OWNER")?.doctor.fullName ?? <span className="text-slate-500">Not recorded</span>}
                </dd>
              </div>
            </dl>
          </Panel>

          {isVerified ? (
            <Link
              href={`/clinics/${clinic.id}`}
              target="_blank"
              className="flex items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-700 px-4 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-brand-800"
            >
              <span className="inline-flex items-center gap-2">
                <Stethoscope className="h-4 w-4" aria-hidden /> View public facility page
              </span>
              <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
          ) : null}
        </aside>
      </div>
    </>
  );
}
