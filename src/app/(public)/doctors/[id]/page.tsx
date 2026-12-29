import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Building2,
  CalendarCheck2,
  CalendarDays,
  Clock,
  GraduationCap,
  Languages,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { DoctorCard } from "@/components/public/doctor-card";
import { Button } from "@/components/ui/button";
import { Avatar, Crumb } from "@/components/ui/misc";
import { REGION_NAME } from "@/lib/constants";
import { affiliationRoleLabel, formatDate, formatDateTime, formatFeeRange, formatSchedule } from "@/lib/format";
import { getPublicDoctorById, getPublicDoctors } from "@/lib/queries/public";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const doctor = await getPublicDoctorById(id);
  if (!doctor) return { title: "Doctor not found" };
  return {
    title: `${doctor.fullName} — ${doctor.primarySpecialization}`,
    description: `${doctor.fullName} is a verified ${doctor.primarySpecialization} specialist in the ${REGION_NAME}. View qualifications, clinics and consultation details.`,
  };
}

export default async function DoctorDetailPage({ params }: Props) {
  const { id } = await params;
  const doctor = await getPublicDoctorById(id);
  if (!doctor) notFound();

  const [relatedResult, licenseClinicCount] = await Promise.all([
    getPublicDoctors({ specialty: doctor.primarySpecialization, pageSize: 4 }),
    prisma.doctorClinic.count({ where: { doctorId: id, isActive: true, clinic: { verificationStatus: "VERIFIED" } } }),
  ]);
  const related = relatedResult.items.filter((d) => d.id !== doctor.id).slice(0, 3);

  const primaryClinic = doctor.affiliations[0]?.clinic;
  const mapHref = primaryClinic ? `/map?clinic=${primaryClinic.id}` : "/map";

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="shell relative py-8 sm:py-12">
        <Crumb
          items={[
            { label: "Home", href: "/" },
            { label: "Doctors", href: "/doctors" },
            { label: doctor.fullName },
          ]}
        />

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* ── Main column ─────────────────────────────────────────────── */}
          <div className="space-y-6">
            <section className="card-surface overflow-hidden">
              <div className="relative h-28 bg-gradient-to-r from-brand-800 via-brand-700 to-brand-600">
                <div aria-hidden className="absolute inset-0 opacity-25 paper-grid" />
              </div>
              <div className="px-6 pb-6 sm:px-8">
                <div className="-mt-12 flex flex-col gap-5 sm:flex-row sm:items-end">
                  <Avatar
                    name={doctor.fullName}
                    photoUrl={doctor.hasPhoto ? `/api/doctors/${doctor.id}/photo` : null}
                    size="xl"
                    className="h-28 w-28 rounded-3xl font-display text-3xl ring-4 ring-white"
                  />
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                        <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified doctor
                      </span>
                      {doctor.isAcceptingPatients ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Accepting new patients
                        </span>
                      ) : (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                          Not accepting new patients
                        </span>
                      )}
                    </div>
                    <h1 className="display-title mt-2.5 text-3xl leading-tight sm:text-[38px]">{doctor.fullName}</h1>
                    <p className="mt-1 text-[15px] font-semibold text-brand-700">{doctor.primarySpecialization}</p>
                  </div>
                </div>

                {doctor.subSpecialties.length > 0 ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {doctor.subSpecialties.map((sub) => (
                      <span key={sub} className="rounded-full border border-sand-200 bg-sand-50 px-3 py-1 text-xs font-medium text-slate-700">
                        {sub}
                      </span>
                    ))}
                  </div>
                ) : null}

                <dl className="mt-6 grid gap-4 border-t border-sand-200 pt-5 sm:grid-cols-3">
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <CalendarCheck2 className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Experience</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {doctor.yearsOfExperience !== null ? `${doctor.yearsOfExperience} years` : "Not listed"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Languages className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Languages</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {doctor.languages.length > 0 ? doctor.languages.join(", ") : "Not listed"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Building2 className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Practice locations</dt>
                      <dd className="mt-0.5 text-sm font-semibold text-brand-950">
                        {licenseClinicCount > 0 ? `${licenseClinicCount} verified ${licenseClinicCount === 1 ? "facility" : "facilities"}` : "Independent practice"}
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>
            </section>

            <section className="card-surface p-6 sm:p-8">
              <h2 className="font-display text-2xl text-brand-950">About {doctor.fullName.split(" ").slice(0, 1).join(" ")}</h2>
              {doctor.biography ? (
                <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{doctor.biography}</p>
              ) : (
                <p className="mt-3 text-[15px] leading-relaxed text-slate-500">
                  This doctor has not added a biography yet. Contact the practice directly for more information.
                </p>
              )}
            </section>

            <section className="card-surface p-6 sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow">Credentials</p>
                  <h2 className="mt-1 font-display text-2xl text-brand-950">Qualifications &amp; training</h2>
                </div>
                <span className="hidden items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 sm:inline-flex">
                  <ShieldCheck className="h-4 w-4" aria-hidden /> Checked by the Authority
                </span>
              </div>
              {doctor.qualifications.length > 0 ? (
                <ol className="mt-5 space-y-4">
                  {doctor.qualifications.map((q) => (
                    <li key={q.id} className="flex items-start gap-4 rounded-2xl border border-sand-200 bg-sand-50/60 p-4">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-soft">
                        <GraduationCap className="h-5 w-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-brand-950">{q.title}</p>
                        <p className="mt-0.5 text-sm text-slate-600">
                          {q.institution} · {q.country}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1"><Award className="h-3.5 w-3.5" aria-hidden /> Class of {q.graduationYear}</span>
                          {q.verifiedAt ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                              <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified {formatDate(q.verifiedAt)}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-sand-300 bg-sand-50 p-4 text-sm text-slate-600">
                  No verified qualifications are published on this profile yet.
                </p>
              )}
            </section>

            <section className="card-surface p-6 sm:p-8">
              <p className="eyebrow">Where to find them</p>
              <h2 className="mt-1 font-display text-2xl text-brand-950">Clinics &amp; consultation schedule</h2>
              {doctor.affiliations.length > 0 ? (
                <div className="mt-5 space-y-4">
                  {doctor.affiliations.map((aff) => (
                    <article key={aff.id} className="rounded-2xl border border-sand-200 p-5 transition-colors hover:border-brand-200">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl text-brand-950">
                            <Link href={`/clinics/${aff.clinic.id}`} className="hover:text-brand-700">
                              {aff.clinic.name}
                            </Link>
                          </h3>
                          <p className="mt-1 text-sm text-slate-600">
                            {aff.clinic.address} · {aff.clinic.district.name}, {aff.clinic.district.city}
                          </p>
                        </div>
                        <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-800">
                          {affiliationRoleLabel(aff.role)}
                        </span>
                      </div>
                      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                        <div className="flex items-start gap-2.5">
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                          <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Consultation hours</dt>
                            <dd className="font-medium text-slate-800">{formatSchedule(aff.schedule)}</dd>
                          </div>
                        </div>
                        <div className="flex items-start gap-2.5">
                          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                          <div>
                            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Consultation fee</dt>
                            <dd className="font-medium text-slate-800">
                              {formatFeeRange(aff.clinic.consultationFeeMin, aff.clinic.consultationFeeMax)}
                            </dd>
                          </div>
                        </div>
                      </dl>
                      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-sand-200 pt-4 text-sm">
                        <a href={`tel:${aff.clinic.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:text-brand-900">
                          <Phone className="h-4 w-4" aria-hidden /> {aff.clinic.phone}
                        </a>
                        <Link href={`/map?clinic=${aff.clinic.id}`} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:text-brand-900">
                          <MapPin className="h-4 w-4" aria-hidden /> View on map
                        </Link>
                        <Link href={`/clinics/${aff.clinic.id}`} className="ml-auto inline-flex items-center gap-1.5 font-semibold text-brand-800 hover:text-brand-950">
                          Clinic details →
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-dashed border-sand-300 bg-sand-50 p-5 text-sm leading-relaxed text-slate-600">
                  <p className="font-semibold text-brand-950">No public clinic affiliation listed.</p>
                  <p className="mt-1">
                    This doctor practises independently or by referral. Use the contact details on this page to reach
                    the practice directly.
                  </p>
                </div>
              )}
            </section>

            {related.length > 0 ? (
              <section className="pt-2">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">More in {doctor.primarySpecialization}</p>
                    <h2 className="mt-1 font-display text-2xl text-brand-950">Other verified specialists</h2>
                  </div>
                  <Link href={`/doctors?specialty=${encodeURIComponent(doctor.primarySpecialization)}`} className="text-sm font-semibold text-brand-700 hover:text-brand-900">
                    View all →
                  </Link>
                </div>
                <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {related.map((d) => (
                    <DoctorCard key={d.id} doctor={d} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          {/* ── Sidebar ─────────────────────────────────────────────────── */}
          <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
            <section className="card-surface p-6">
              <h2 className="flex items-center gap-2 font-display text-xl text-brand-950">
                <ShieldCheck className="h-5 w-5 text-brand-600" aria-hidden /> Verification record
              </h2>
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <span><span className="font-semibold text-brand-950">Identity confirmed</span><span className="block text-xs text-slate-500">Government-issued ID reviewed by the Authority</span></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <span><span className="font-semibold text-brand-950">Medical licence verified</span><span className="block text-xs text-slate-500">Licence {doctor.licenseNumber} · valid until {formatDate(doctor.licenseExpiryDate)}</span></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                  <span><span className="font-semibold text-brand-950">Qualifications checked</span><span className="block text-xs text-slate-500">{doctor.qualifications.length} verified credential{doctor.qualifications.length === 1 ? "" : "s"}</span></span>
                </li>
              </ul>
              <dl className="mt-5 space-y-2 border-t border-sand-200 pt-4 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Registry number</dt>
                  <dd className="font-mono font-semibold text-slate-800">{doctor.registrationNumber}</dd>
                </div>
                {doctor.reviewedAt ? (
                  <div className="flex justify-between gap-3">
                    <dt className="text-slate-500">Approved</dt>
                    <dd className="font-semibold text-slate-800">{formatDate(doctor.reviewedAt)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-500">Public profile since</dt>
                  <dd className="font-semibold text-slate-800">{formatDate(doctor.reviewedAt ?? doctor.createdAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="card-surface p-6">
              <h2 className="font-display text-xl text-brand-950">Contact &amp; appointment</h2>
              <div className="mt-4 space-y-3 text-sm">
                {doctor.phone ? (
                  <a href={`tel:${doctor.phone.replace(/\s+/g, "")}`} className="flex items-center gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3 font-semibold text-brand-950 transition-colors hover:border-brand-200 hover:bg-brand-50">
                    <Phone className="h-4 w-4 text-brand-600" aria-hidden /> {doctor.phone}
                  </a>
                ) : null}
                {doctor.email ? (
                  <a href={`mailto:${doctor.email}`} className="flex items-center gap-3 rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3 font-semibold text-brand-950 transition-colors hover:border-brand-200 hover:bg-brand-50">
                    <Mail className="h-4 w-4 text-brand-600" aria-hidden /> <span className="truncate">{doctor.email}</span>
                  </a>
                ) : null}
                {!doctor.phone && !doctor.email ? (
                  <p className="rounded-xl border border-dashed border-sand-300 bg-sand-50 px-3.5 py-3 text-slate-600">
                    Contact details are available through the listed clinic.
                  </p>
                ) : null}
              </div>
              <Button asChild className="mt-4 w-full">
                <Link href={mapHref}><MapPin className="h-4 w-4" aria-hidden /> Open practice locations on map</Link>
              </Button>
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-slate-500">
                <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                Appointment availability is set by the clinic. Call ahead to confirm timings before travelling.
              </p>
            </section>

            <div className="rounded-2xl border border-sand-200 bg-sand-50 p-5 text-xs leading-relaxed text-slate-600">
              <p className="font-semibold text-brand-950">Spotted something out of date?</p>
              <p className="mt-1">
                Let the Regional Health Authority know so the registry stays accurate. Quote registry number{" "}
                <span className="font-mono font-semibold text-brand-900">{doctor.registrationNumber}</span>.
              </p>
              <a
                href={`mailto:registry@medreg.health?subject=${encodeURIComponent(`Registry correction: ${doctor.fullName} (${doctor.registrationNumber})`)}`}
                className="mt-2 inline-flex font-semibold text-brand-700 hover:text-brand-900"
              >
                registry@medreg.health
              </a>
              <p className="mt-3 border-t border-sand-200 pt-3 text-[11px] text-slate-400">
                Last verified {doctor.reviewedAt ? formatDateTime(doctor.reviewedAt) : formatDateTime(doctor.createdAt)}
              </p>
            </div>

            <Link href="/doctors" className="inline-flex items-center gap-1.5 px-1 text-sm font-semibold text-brand-700 hover:text-brand-900">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to all doctors
            </Link>
          </aside>
        </div>
      </div>
    </div>
  );
}
