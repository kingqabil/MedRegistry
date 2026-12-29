import Link from "next/link";
import { ExternalLink, FileText, Lock, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { DoctorProfileForm, type DoctorProfileValues } from "@/components/portal/doctor-profile-form";
import { AvailabilityToggle, DocumentManager, type DocumentRow } from "@/components/portal/portal-widgets";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/badges";
import { requirePageUser } from "@/lib/auth";
import { GENDER_LABELS } from "@/lib/constants";
import { ageFromDob, daysUntil, formatDate, formatDateTime, toDateInput } from "@/lib/format";
import { getDoctorForUser } from "@/lib/queries/portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile & documents — Doctor portal" };

export default async function PortalProfilePage() {
  const user = await requirePageUser(["DOCTOR"]);
  const doctor = await getDoctorForUser(user.id);

  if (!doctor) {
    return (
      <>
        <PageHeader eyebrow="Doctor portal" title="Profile & documents" />
        <EmptyState
          icon={<FileText className="h-5 w-5" aria-hidden />}
          title="No doctor profile linked"
          description="Your login is not linked to a doctor record yet. Contact the Regional Health Authority so they can connect it."
        />
      </>
    );
  }

  const suspended = doctor.verificationStatus === "SUSPENDED";
  const expired = daysUntil(doctor.licenseExpiryDate) < 0;
  const isVerified = doctor.verificationStatus === "VERIFIED";

  const initial: DoctorProfileValues = {
    fullName: doctor.fullName,
    gender: doctor.gender,
    dateOfBirth: toDateInput(doctor.dateOfBirth),
    phone: doctor.phone,
    email: doctor.email ?? "",
    primarySpecialization: doctor.primarySpecialization,
    subSpecialties: doctor.subSpecialties,
    biography: doctor.biography ?? "",
    languages: doctor.languages,
    yearsOfExperience: doctor.yearsOfExperience,
    licenseNumber: doctor.licenseNumber,
    licenseIssueDate: toDateInput(doctor.licenseIssueDate),
    licenseExpiryDate: toDateInput(doctor.licenseExpiryDate),
    isAcceptingPatients: doctor.isAcceptingPatients,
  };

  const documents: DocumentRow[] = doctor.documents.map((d) => ({
    id: d.id,
    type: d.type,
    title: d.title,
    originalName: d.originalName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    createdAt: d.createdAt.toISOString(),
  }));

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title="Profile & documents"
        description="Keep your personal, professional and licence details current, and upload identity or licence documents for the Authority to review."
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

      {suspended ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <Lock className="h-4 w-4 shrink-0" aria-hidden /> This record is suspended — editing is locked.
          </p>
          {doctor.statusReason ? <p className="mt-1">Reason: {doctor.statusReason}</p> : null}
          <p className="mt-1">Contact the Regional Health Authority to have the record reopened for review before making changes.</p>
        </Notice>
      ) : null}
      {!suspended && expired ? (
        <Notice tone="danger" className="mb-5">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden /> Your licence expired on {formatDate(doctor.licenseExpiryDate)}.
          </p>
          <p className="mt-1">Update the expiry date below and upload the renewed certificate. The record needs re-verification before it can be approved again.</p>
        </Notice>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="min-w-0">
          {suspended ? (
            <section className="card-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl text-brand-950">Record summary</h2>
                <StatusBadge status={doctor.verificationStatus} />
              </div>
              <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ["Full name", doctor.fullName],
                  ["Gender", GENDER_LABELS[doctor.gender]],
                  ["Date of birth", `${formatDate(doctor.dateOfBirth)} (${ageFromDob(doctor.dateOfBirth)})`],
                  ["Phone", doctor.phone],
                  ["Email", doctor.email ?? "—"],
                  ["Primary specialization", doctor.primarySpecialization],
                  ["Medical licence", doctor.licenseNumber],
                  ["Licence expiry", formatDate(doctor.licenseExpiryDate)],
                  ["Years of experience", doctor.yearsOfExperience != null ? `${doctor.yearsOfExperience} years` : "—"],
                  ["Accepting patients", doctor.isAcceptingPatients ? "Yes" : "No"],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
                    <dd className="mt-0.5 break-words font-semibold text-brand-950">{value}</dd>
                  </div>
                ))}
              </dl>
              {doctor.biography ? (
                <div className="mt-4 border-t border-sand-200 pt-4">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Biography</dt>
                  <dd className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-700">{doctor.biography}</dd>
                </div>
              ) : null}
            </section>
          ) : (
            <DoctorProfileForm doctorId={doctor.id} initial={initial} role="DOCTOR" />
          )}
        </div>

        <aside className="space-y-6">
          <section className="card-surface p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-display text-xl text-brand-950">
              <FileText className="h-5 w-5 text-brand-600" aria-hidden /> Documents
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Identity documents and medical licence certificates are stored privately and are only visible to you and the Authority.
            </p>
            <div className="mt-4">
              <DocumentManager endpoint={`/api/doctors/${doctor.id}/documents`} documents={documents} locked={suspended} />
            </div>
          </section>

          <section className="card-surface p-5 sm:p-6">
            <h2 className="font-display text-xl text-brand-950">Review history</h2>
            <dl className="mt-3 divide-y divide-sand-200 text-sm">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">Identity check</dt>
                <dd className="text-right font-semibold text-brand-950">
                  {doctor.identityVerifiedAt ? `Verified ${formatDate(doctor.identityVerifiedAt)}` : "Not yet verified"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">Licence check</dt>
                <dd className="text-right font-semibold text-brand-950">
                  {doctor.licenseVerifiedAt ? `Verified ${formatDate(doctor.licenseVerifiedAt)}` : "Not yet verified"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-slate-500">Last reviewed</dt>
                <dd className="text-right font-semibold text-brand-950">
                  {doctor.reviewedAt ? formatDateTime(doctor.reviewedAt) : "Awaiting review"}
                </dd>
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
