import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Clock,
  Globe2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, Crumb } from "@/components/ui/misc";
import { DAYS, DAY_LABELS, FACILITY_TYPE_LABELS, REGION_NAME, type Day, type FacilityType } from "@/lib/constants";
import {
  affiliationRoleLabel,
  facilityLabel,
  formatDate,
  formatFeeRange,
  formatSchedule,
  formatTime,
  parseOperatingHours,
} from "@/lib/format";
import { getPublicClinicById } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const clinic = await getPublicClinicById(id);
  if (!clinic) return { title: "Facility not found" };
  return {
    title: `${clinic.name} — ${FACILITY_TYPE_LABELS[clinic.facilityType as FacilityType] ?? "Facility"}`,
    description: `${clinic.name} in ${clinic.district.name}: address, opening hours, consultation fees and verified doctors.`,
  };
}

export default async function ClinicDetailPage({ params }: Props) {
  const { id } = await params;
  const clinic = await getPublicClinicById(id);
  if (!clinic) notFound();

  const hours = parseOperatingHours(clinic.operatingHours);
  const orderedDays = DAYS.filter((d) => hours.days.includes(d));
  const mapHref = `/map?clinic=${clinic.id}`;

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="shell relative py-8 sm:py-12">
        <Crumb
          items={[
            { label: "Home", href: "/" },
            { label: "Clinics & facilities", href: "/clinics" },
            { label: clinic.name },
          ]}
        />

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-6">
            <section className="card-surface overflow-hidden">
              <div className="relative h-28 bg-gradient-to-r from-brand-900 via-brand-700 to-brand-500">
                <div aria-hidden className="absolute inset-0 opacity-25 paper-grid" />
                <div className="absolute bottom-4 left-6 flex items-center gap-2 sm:left-8">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-brand-800 shadow-soft">
                    <Building2 className="h-3.5 w-3.5" aria-hidden />
                    {FACILITY_TYPE_LABELS[clinic.facilityType as FacilityType] ?? facilityLabel(clinic.facilityType)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-950/60 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur">
                    <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Licensed facility
                  </span>
                </div>
              </div>
              <div className="px-6 pb-6 pt-6 sm:px-8">
                <h1 className="display-title text-3xl leading-tight sm:text-[38px]">{clinic.name}</h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                  <MapPin className="h-4 w-4 text-brand-600" aria-hidden />
                  <span>{clinic.address}</span>
                  <span className="text-sand-300">·</span>
                  <span className="font-semibold text-brand-800">{clinic.district.name}</span>
                  <span className="text-sand-300">·</span>
                  <span>{clinic.district.city}</span>
                </p>

                <dl className="mt-6 grid gap-4 border-t border-sand-200 pt-5 sm:grid-cols-3">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Clock className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Opening hours</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {formatTime(hours.openTime)} – {formatTime(hours.closeTime)}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Wallet className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Consultation fee</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {formatFeeRange(clinic.consultationFeeMin, clinic.consultationFeeMax)}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Stethoscope className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Verified doctors</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {clinic.doctors.length} affiliated
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>
            </section>

            <section className="card-surface p-6 sm:p-8">
              <p className="eyebrow">About the facility</p>
              <h2 className="mt-1 font-display text-2xl text-brand-950">Care &amp; services</h2>
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">
                {clinic.description || "This facility has not published a description yet."}
              </p>

              <div className="mt-7 grid gap-6 border-t border-sand-200 pt-6 sm:grid-cols-2">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-brand-950">
                    <Clock className="h-4 w-4 text-brand-600" aria-hidden /> Weekly opening hours
                  </h3>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {DAYS.map((day) => {
                      const open = hours.days.includes(day);
                      return (
                        <li
                          key={day}
                          className={`flex items-center justify-between rounded-lg px-3 py-1.5 ${open ? "bg-brand-50/70 text-brand-950" : "text-slate-400"}`}
                        >
                          <span className="font-medium">{DAY_LABELS[day as Day]}</span>
                          <span className={open ? "font-semibold" : ""}>
                            {open ? `${formatTime(hours.openTime)} – ${formatTime(hours.closeTime)}` : "Closed"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {hours.notes ? (
                    <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
                      <span className="font-semibold">Note:</span> {hours.notes}
                    </p>
                  ) : null}
                </div>
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-bold text-brand-950">
                    <Building2 className="h-4 w-4 text-brand-600" aria-hidden /> Facility details
                  </h3>
                  <dl className="mt-3 space-y-3 text-sm">
                    <div className="rounded-xl border border-sand-200 px-3.5 py-3">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Facility type</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">
                        {FACILITY_TYPE_LABELS[clinic.facilityType as FacilityType] ?? facilityLabel(clinic.facilityType)}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-sand-200 px-3.5 py-3">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">District</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">
                        {clinic.district.name}, {clinic.district.city}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-sand-200 px-3.5 py-3">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Region</dt>
                      <dd className="mt-0.5 font-semibold text-brand-950">{REGION_NAME}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </section>

            <section className="card-surface p-6 sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Doctors at this facility</p>
                  <h2 className="mt-1 font-display text-2xl text-brand-950">Verified physicians &amp; schedules</h2>
                </div>
                <Link href="/doctors" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
                  Search all doctors →
                </Link>
              </div>
              {clinic.doctors.length > 0 ? (
                <ul className="mt-5 space-y-4">
                  {clinic.doctors.map((doc) => (
                    <li key={doc.id} className="rounded-2xl border border-sand-200 p-4 transition-colors hover:border-brand-200 sm:p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <Avatar name={doc.fullName} photoUrl={doc.hasPhoto ? `/api/doctors/${doc.id}/photo` : null} size="md" />
                          <div className="min-w-0">
                            <Link href={`/doctors/${doc.id}`} className="block truncate font-display text-xl text-brand-950 hover:text-brand-700">
                              {doc.fullName}
                            </Link>
                            <p className="text-sm font-semibold text-brand-700">{doc.primarySpecialization}</p>
                          </div>
                        </div>
                        <div className="sm:text-right">
                          <span className="inline-flex rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-800">
                            {affiliationRoleLabel(doc.role)}
                          </span>
                          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-600 sm:justify-end">
                            <Clock className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {formatSchedule(doc.schedule)}
                          </p>
                        </div>
                        <Button asChild variant="secondary" size="sm" className="shrink-0">
                          <Link href={`/doctors/${doc.id}`}>Profile <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-5 rounded-2xl border border-dashed border-sand-300 bg-sand-50 p-5 text-sm text-slate-600">
                  No verified doctors are currently listed at this facility. Call the facility to confirm available
                  consultants.
                </p>
              )}
            </section>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <section className="card-surface p-6">
              <h2 className="flex items-center gap-2 font-display text-xl text-brand-950">
                <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden /> Facility licence
              </h2>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">License number</dt>
                  <dd className="font-mono text-xs font-semibold text-slate-800">{clinic.licenseNumber}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Valid until</dt>
                  <dd className="font-semibold text-slate-800">{formatDate(clinic.licenseExpiryDate)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Registry number</dt>
                  <dd className="font-mono text-xs font-semibold text-slate-800">{clinic.registrationNumber}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Approved</dt>
                  <dd className="font-semibold text-slate-800">{formatDate(clinic.reviewedAt ?? clinic.createdAt)}</dd>
                </div>
              </dl>
              <p className="mt-4 flex items-start gap-2 border-t border-sand-200 pt-4 text-xs leading-relaxed text-slate-600">
                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                This facility&apos;s operating licence was checked against the issuing authority before publication.
              </p>
            </section>

            <section className="card-surface p-6">
              <h2 className="font-display text-xl text-brand-950">Visit or contact</h2>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-start gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <div>
                    <p className="font-semibold text-brand-950">Address</p>
                    <p className="text-slate-600">{clinic.address}, {clinic.district.name}, {clinic.district.city}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      GPS {clinic.latitude.toFixed(5)}, {clinic.longitude.toFixed(5)}
                    </p>
                  </div>
                </div>
                <a href={`tel:${clinic.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3 font-semibold text-brand-950 transition-colors hover:border-brand-200 hover:bg-brand-50">
                  <Phone className="h-4 w-4 text-brand-600" aria-hidden /> {clinic.phone}
                </a>
                {clinic.email ? (
                  <a href={`mailto:${clinic.email}`} className="flex items-center gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3 font-semibold text-brand-950 transition-colors hover:border-brand-200 hover:bg-brand-50">
                    <Mail className="h-4 w-4 text-brand-600" aria-hidden /> <span className="truncate">{clinic.email}</span>
                  </a>
                ) : null}
              </div>
              <Button asChild className="mt-4 w-full">
                <Link href={mapHref}><MapPin className="h-4 w-4" aria-hidden /> View on the map</Link>
              </Button>
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Map tiles are provided by OpenStreetMap. Use the directions button on the map to open your preferred
                navigation app.
              </p>
            </section>

            <Link href="/clinics" className="inline-flex items-center gap-1.5 px-1 text-sm font-semibold text-brand-700 hover:text-brand-900">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all facilities
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
