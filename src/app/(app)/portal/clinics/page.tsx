import Link from "next/link";
import { Building2, ExternalLink, Info, Lock, MapPin, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { AffiliationsManager, DocumentManager, type AffiliationRow, type ClinicChoice, type DocumentRow } from "@/components/portal/portal-widgets";
import { NewOwnClinic } from "@/components/portal/own-clinic-form";
import { StatusBadge } from "@/components/ui/badges";
import { EmptyState, Notice } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { FACILITY_TYPE_LABELS, type FacilityType } from "@/lib/constants";
import { daysUntil, formatDate, formatFeeRange, formatOperatingHours } from "@/lib/format";
import { getDoctorForUser, getOwnedClinics } from "@/lib/queries/portal";
import { getActiveDistricts, getVerifiedClinicOptions } from "@/lib/queries/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "My clinics — Doctor portal" };

export default async function PortalClinicsPage() {
  const user = await requirePageUser(["DOCTOR"]);
  const doctor = await getDoctorForUser(user.id);

  if (!doctor) {
    return (
      <>
        <PageHeader eyebrow="Doctor portal" title="My clinics" back={{ href: "/portal", label: "Back to overview" }} />
        <EmptyState
          icon={<Building2 className="h-5 w-5" aria-hidden />}
          title="No doctor profile linked"
          description="Your login is not linked to a doctor record yet."
        />
      </>
    );
  }

  const suspended = doctor.verificationStatus === "SUSPENDED";
  const [verifiedClinics, ownedClinics, districts] = await Promise.all([
    getVerifiedClinicOptions(),
    getOwnedClinics(user.id),
    getActiveDistricts(),
  ]);

  const affiliations: AffiliationRow[] = doctor.affiliations.map((a) => ({
    id: a.id,
    role: a.role,
    schedule: a.schedule,
    isActive: a.isActive,
    clinic: {
      id: a.clinic.id,
      name: a.clinic.name,
      facilityType: a.clinic.facilityType,
      address: a.clinic.address,
      district: { name: a.clinic.district.name },
      verificationStatus: a.clinic.verificationStatus,
    },
  }));

  const clinicChoices: ClinicChoice[] = verifiedClinics.map((c) => ({
    id: c.id,
    name: c.name,
    facilityType: c.facilityType,
    district: { name: c.district.name },
  }));

  const districtOptions = districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }));

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title="My clinics"
        description="Link the verified facilities where you consult, set your consultation days, or register a private clinic that you own."
        back={{ href: "/portal", label: "Back to overview" }}
        actions={!suspended ? <NewOwnClinic districts={districtOptions} /> : undefined}
      />

      {suspended ? (
        <Notice tone="danger" className="mb-5 flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Your record is suspended, so clinic links and clinic registrations are locked until the Authority reopens it.</span>
        </Notice>
      ) : null}

      <Notice tone="info" className="mb-6 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Associations are optional — you can be listed as an independent practitioner with no clinic. A clinic only appears in the public
          directory once the Authority has verified the facility itself.
        </span>
      </Notice>

      <section className="mb-8">
        <div className="mb-4">
          <h2 className="font-display text-2xl text-brand-950">Consulting locations</h2>
          <p className="mt-1 text-sm text-slate-600">
            Your links to registered facilities. Each link carries your role and, optionally, a consultation schedule.
          </p>
        </div>
        <AffiliationsManager doctorId={doctor.id} affiliations={affiliations} clinics={clinicChoices} locked={suspended} />
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl text-brand-950">Clinics you own</h2>
            <p className="mt-1 text-sm text-slate-600">
              Private clinics you registered. Upload the facility licence and supporting documents here — the Authority reviews each facility
              separately.
            </p>
          </div>
        </div>

        {ownedClinics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50/60 px-5 py-8 text-center">
            <Building2 className="mx-auto h-7 w-7 text-brand-500" aria-hidden />
            <p className="mt-2 font-display text-lg text-brand-950">You have not registered a private clinic</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
              Use &ldquo;Register a private clinic&rdquo; above to add your own practice. You will be recorded as the owner.
            </p>
          </div>
        ) : (
          <ul className="space-y-5">
            {ownedClinics.map((clinic) => {
              const docs: DocumentRow[] = clinic.documents.map((d) => ({
                id: d.id,
                type: d.type,
                title: d.title,
                originalName: d.originalName,
                mimeType: d.mimeType,
                sizeBytes: d.sizeBytes,
                createdAt: d.createdAt.toISOString(),
              }));
              const licenceDays = daysUntil(clinic.licenseExpiryDate);
              const verified = clinic.verificationStatus === "VERIFIED";
              return (
                <li key={clinic.id} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-slate-500">{clinic.registrationNumber}</p>
                      <h3 className="mt-1 flex flex-wrap items-center gap-2 font-display text-2xl leading-tight text-brand-950">
                        {verified ? (
                          <Link href={`/clinics/${clinic.id}`} target="_blank" className="hover:underline">
                            {clinic.name}
                          </Link>
                        ) : (
                          clinic.name
                        )}
                        <StatusBadge status={clinic.verificationStatus} size="sm" />
                      </h3>
                      <p className="mt-1 text-sm text-slate-600">
                        {FACILITY_TYPE_LABELS[clinic.facilityType as FacilityType] ?? clinic.facilityType}
                        <span className="text-slate-400"> · </span>
                        {clinic._count.affiliations} {clinic._count.affiliations === 1 ? "doctor linked" : "doctors linked"}
                      </p>
                    </div>
                    {verified ? (
                      <Link
                        href={`/clinics/${clinic.id}`}
                        target="_blank"
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Public page
                      </Link>
                    ) : null}
                  </div>

                  {clinic.verificationStatus === "REJECTED" || clinic.verificationStatus === "SUSPENDED" ? (
                    <Notice tone="danger" className="mt-4">
                      {clinic.statusReason ?? "The Authority has raised an issue with this facility. Review the details and contact the Authority."}
                    </Notice>
                  ) : null}
                  {clinic.verificationStatus === "PENDING" ? (
                    <Notice tone="warning" className="mt-4">
                      This clinic is awaiting verification and is not shown publicly yet. Upload clear copies of the facility licence if you have
                      not already done so.
                    </Notice>
                  ) : null}

                  <dl className="mt-4 grid gap-x-8 gap-y-3 border-t border-sand-200 pt-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location</dt>
                      <dd className="mt-0.5 flex items-start gap-1.5 font-semibold text-brand-950">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                        <span>
                          {clinic.address}, {clinic.district.name}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Operating hours</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">{formatOperatingHours(clinic.operatingHours)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Facility licence</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">
                        <span className="font-mono text-xs">{clinic.licenseNumber}</span> · expires {formatDate(clinic.licenseExpiryDate)}
                        {licenceDays < 0 ? (
                          <span className="ml-2 rounded-full bg-coral-50 px-2 py-0.5 text-[11px] font-bold text-coral-700">Expired</span>
                        ) : licenceDays <= 30 ? (
                          <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                            {licenceDays === 0 ? "Expires today" : `${licenceDays}d left`}
                          </span>
                        ) : null}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Consultation fees</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">
                        {formatFeeRange(clinic.consultationFeeMin, clinic.consultationFeeMax)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 border-t border-sand-200 pt-5">
                    <h4 className="flex items-center gap-2 text-sm font-bold text-brand-950">
                      <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden /> Facility documents
                    </h4>
                    <div className="mt-3">
                      <DocumentManager
                        endpoint={`/api/clinics/${clinic.id}/documents`}
                        types={["CLINIC_LICENSE", "OTHER"]}
                        documents={docs}
                        locked={suspended || clinic.verificationStatus === "SUSPENDED"}
                        lockedMessage={
                          suspended
                            ? "Your doctor record is suspended. Contact the Authority before uploading facility documents."
                            : "This facility is suspended. Contact the Authority before uploading facility documents."
                        }
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
