import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Building2,
  CalendarCheck2,
  ClipboardCheck,
  FileUp,
  MapPin,
  Search,
  ShieldCheck,
  Stethoscope,
  UserRoundCheck,
} from "lucide-react";
import { DoctorCard } from "@/components/public/doctor-card";
import { ClinicCard } from "@/components/public/clinic-card";
import { HeroSearch } from "@/components/public/hero-search";
import { SpecialtyIcon } from "@/components/specialty-icon";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/misc";
import { REGION_NAME, SPECIALTIES } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import {
  getActiveDistricts,
  getPublicClinics,
  getPublicDoctors,
  getPublicStats,
  getSpecialtyOptions,
} from "@/lib/queries/public";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    icon: UserRoundCheck,
    title: "Create your account & profile",
    body: "Register with your contact details, specialisation and medical licence through a guided four-step application.",
  },
  {
    icon: FileUp,
    title: "Upload credentials",
    body: "Attach your national ID or passport, medical licence, degree certificates and facility licences. Files are encrypted at rest and stored privately.",
  },
  {
    icon: ClipboardCheck,
    title: "Authority review",
    body: "Our verification team checks every document, confirms your identity and qualifications, then approves your public listing.",
  },
  {
    icon: BellRing,
    title: "Stay verified",
    body: "Your licence expiry is monitored automatically. You will be alerted 30 days before it lapses so your listing stays live.",
  },
];

export default async function HomePage() {
  const [stats, specialties, districts, doctorList, clinicList] = await Promise.all([
    getPublicStats(),
    getSpecialtyOptions(),
    getActiveDistricts(),
    getPublicDoctors({ page: 1, pageSize: 4 }),
    getPublicClinics({ page: 1, pageSize: 3 }),
  ]);

  const specialtyLookup = new Map(specialties.map((s) => [s.name, s.count]));
  const topSpecialties = (specialties.length > 0 ? specialties : SPECIALTIES.map((name) => ({ name, count: 0 }))).slice(0, 10);
  const featuredDoctor = doctorList.items[0];

  return (
    <>
      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 paper-grid opacity-70" />
        <div aria-hidden className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-brand-200/45 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -right-32 top-10 h-[420px] w-[420px] rounded-full bg-coral-100/70 blur-3xl" />
        <div className="shell relative grid items-center gap-12 pb-16 pt-12 lg:grid-cols-[1.15fr_0.85fr] lg:pb-24 lg:pt-20">
          <div className="animate-fade-up">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-brand-800 shadow-soft">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" />
              </span>
              {REGION_NAME} · Official register
            </div>
            <h1 className="display-title mt-6 text-[42px] leading-[1.04] sm:text-[56px] lg:text-[64px]">
              Find care you can <span className="relative inline-block italic text-brand-700">verify<svg aria-hidden viewBox="0 0 200 14" className="absolute -bottom-2 left-0 h-3 w-full text-coral-400" preserveAspectRatio="none"><path d="M3 10 C 45 2, 95 12, 197 5" stroke="currentColor" strokeWidth="3.5" fill="none" strokeLinecap="round" /></svg></span>.
            </h1>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-slate-600">
              Search {formatNumber(stats.doctorCount)} licensed doctors and {formatNumber(stats.clinicCount)} verified clinics across the region. Every profile marked <span className="font-semibold text-brand-800">Verified</span> has passed identity, licence and qualification checks by the Regional Health Authority.
            </p>

            <div className="mt-8">
              <HeroSearch specialties={specialties} districts={districts} />
            </div>

            <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] font-medium text-slate-600">
              <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden /> Authority-verified credentials</li>
              <li className="flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden /> Live licence status</li>
              <li className="flex items-center gap-2"><BellRing className="h-4 w-4 text-brand-600" aria-hidden /> 30-day expiry alerts</li>
            </ul>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto hidden w-full max-w-md lg:block">
            <div className="absolute -left-8 top-10 h-32 w-32 rounded-full bg-coral-200/60 blur-2xl" aria-hidden />
            <div className="absolute -right-6 bottom-6 h-40 w-40 rounded-full bg-brand-300/40 blur-2xl" aria-hidden />
            {featuredDoctor ? (
              <div className="relative animate-fade-up [animation-delay:120ms]">
                <div className="card-surface relative z-10 rounded-3xl p-6">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow">Featured profile</span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-2.5 py-1 text-[11px] font-bold text-white">
                      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified
                    </span>
                  </div>
                  <div className="mt-5 flex items-center gap-4">
                    <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 to-brand-900 font-display text-2xl font-semibold text-white">
                      {featuredDoctor.hasPhoto ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/doctors/${featuredDoctor.id}/photo`} alt="" className="h-full w-full object-cover" />
                      ) : (
                        featuredDoctor.fullName.replace(/^Dr\.?\s*/i, "").split(" ").map((p) => p[0]).slice(0, 2).join("")
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-2xl text-brand-950">{featuredDoctor.fullName}</p>
                      <p className="text-sm font-semibold text-brand-700">{featuredDoctor.primarySpecialization}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {featuredDoctor.qualifications[0]
                          ? `${featuredDoctor.qualifications[0].title} · ${featuredDoctor.qualifications[0].graduationYear}`
                          : `Licence ${featuredDoctor.licenseNumber}`}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 space-y-2 rounded-2xl bg-sand-50 p-3.5 text-[13px]">
                    {(featuredDoctor.affiliations[0] ? [featuredDoctor.affiliations[0]] : []).map((a) => (
                      <div key={a.id} className="flex items-start gap-2.5">
                        <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                        <div>
                          <p className="font-semibold text-brand-950">{a.clinic.name}</p>
                          <p className="text-xs text-slate-500">{a.clinic.address} · {a.clinic.district.name}</p>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-start gap-2.5">
                      <CalendarCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                      <p className="text-slate-700">
                        {featuredDoctor.isAcceptingPatients ? "Accepting new patients" : "Not accepting new patients"}
                        {featuredDoctor.yearsOfExperience !== null ? ` · ${featuredDoctor.yearsOfExperience} yrs experience` : ""}
                      </p>
                    </div>
                  </div>
                  <Button asChild className="mt-5 w-full">
                    <Link href={`/doctors/${featuredDoctor.id}`}>View full profile <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                  </Button>
                </div>
                <div className="absolute -bottom-5 -left-6 z-20 hidden items-center gap-3 rounded-2xl border border-sand-200 bg-white px-4 py-3 shadow-lift sm:flex">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><ShieldCheck className="h-5 w-5" aria-hidden /></span>
                  <div className="leading-tight">
                    <p className="text-[13px] font-bold text-brand-950">Identity & licence checked</p>
                    <p className="text-[11px] text-slate-500">Reviewed by the Authority</p>
                  </div>
                </div>
                <div className="absolute -right-4 -top-5 z-20 hidden items-center gap-2 rounded-full border border-sand-200 bg-white px-3.5 py-2 text-xs font-semibold text-brand-900 shadow-lift sm:flex">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden /> Registry live · {formatNumber(stats.clinicCount)} clinics mapped
                </div>
              </div>
            ) : (
              <div className="card-surface rounded-3xl p-8 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Stethoscope className="h-6 w-6" aria-hidden /></span>
                <p className="mt-4 font-display text-2xl text-brand-950">The directory is being populated</p>
                <p className="mt-2 text-sm text-slate-600">Registered doctors and clinics will appear here as soon as the Authority verifies them.</p>
              </div>
            )}
          </div>
        </div>

        {/* Stats strip */}
        <div className="shell relative pb-4">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-sand-200 bg-sand-200 shadow-card lg:grid-cols-4">
            {[
              { label: "Verified doctors", value: stats.doctorCount, icon: Stethoscope },
              { label: "Licensed facilities", value: stats.clinicCount, icon: Building2 },
              { label: "Clinical specialties", value: stats.specialtyCount, icon: BadgeCheck },
              { label: "Districts covered", value: stats.districtCount, icon: MapPin },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-4 bg-white px-5 py-5 sm:px-6">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <item.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <dd className="font-display text-3xl font-medium leading-none text-brand-950">{formatNumber(item.value)}</dd>
                  <dt className="mt-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">{item.label}</dt>
                </div>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── Browse by specialty ──────────────────────────────────────────── */}
      <section className="shell mt-20">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Browse by specialty"
            title="Where do you need care?"
            description="Start with the area of medicine and narrow down by district, clinic or language."
          />
          <Button asChild variant="secondary">
            <Link href="/doctors">View all doctors <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </Button>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {topSpecialties.map((specialty) => (
            <Link
              key={specialty.name}
              href={`/doctors?specialty=${encodeURIComponent(specialty.name)}`}
              className="group flex items-center gap-3 rounded-2xl border border-sand-200 bg-white px-4 py-4 shadow-soft transition-all hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white">
                <SpecialtyIcon specialty={specialty.name} className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold text-brand-950">{specialty.name}</span>
                <span className="block text-xs text-slate-500">
                  {specialtyLookup.has(specialty.name) ? `${specialtyLookup.get(specialty.name)} doctor${specialtyLookup.get(specialty.name) === 1 ? "" : "s"}` : "Explore"}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── How verification works ───────────────────────────────────────── */}
      <section className="mt-24 bg-brand-950 py-20 text-brand-50">
        <div className="shell grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="eyebrow !text-brand-300">How verification works</p>
            <h2 className="display-title mt-3 text-3xl leading-[1.1] !text-white sm:text-[40px]">
              Trust isn&apos;t claimed.<br />It&apos;s <span className="italic text-coral-300">checked</span>.
            </h2>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-brand-100/80">
              A profile only carries the Verified badge after a member of the Regional Health Authority has reviewed the original documents. When details change, the record returns to review before it is published again.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild variant="accent" size="lg">
                <Link href="/register">Register your practice <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="border-white/25 text-white hover:bg-white/10">
                <Link href="/login">Authority sign in</Link>
              </Button>
            </div>
            <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-white/10 pt-6">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-brand-200/70">Reviews in the queue</dt>
                <dd className="mt-1 font-display text-3xl text-white">{formatNumber(stats.pendingDoctors)}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-brand-200/70">Expiry window monitored</dt>
                <dd className="mt-1 font-display text-3xl text-white">30 days</dd>
              </div>
            </dl>
          </div>

          <ol className="relative space-y-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="group flex gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition-colors hover:bg-white/[0.07]">
                <div className="relative flex flex-col items-center">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-800 text-coral-200 ring-1 ring-white/10">
                    <step.icon className="h-5 w-5" aria-hidden />
                  </span>
                  {index < STEPS.length - 1 ? <span className="mt-2 w-px flex-1 bg-white/10" aria-hidden /> : null}
                </div>
                <div className="pb-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-coral-300">Step {String(index + 1).padStart(2, "0")}</p>
                  <h3 className="mt-1 font-display text-xl text-white">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-brand-100/75">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Featured doctors ─────────────────────────────────────────────── */}
      <section className="shell mt-20">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Verified physicians"
            title="Doctors in the public directory"
            description="Each physician below has been approved by the Authority after identity, licence and qualification checks."
          />
          <Button asChild variant="secondary">
            <Link href="/doctors">Search all doctors <Search className="h-4 w-4" aria-hidden /></Link>
          </Button>
        </div>
        {doctorList.items.length > 0 ? (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {doctorList.items.map((doctor) => (
              <DoctorCard key={doctor.id} doctor={doctor} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-sand-300 bg-sand-50 px-6 py-10 text-center text-sm text-slate-600">
            Verified doctors will appear here once applications are approved.
          </div>
        )}
      </section>

      {/* ── Clinics + map ────────────────────────────────────────────────── */}
      <section className="shell mt-24">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Facilities"
            title="Verified clinics & hospitals"
            description="Explore licensed facilities by type, district, services and consultation fees."
          />
          <div className="flex gap-2">
            <Button asChild variant="secondary">
              <Link href="/clinics">All facilities</Link>
            </Button>
            <Button asChild>
              <Link href="/map"><MapPin className="h-4 w-4" aria-hidden /> Open map</Link>
            </Button>
          </div>
        </div>
        {clinicList.items.length > 0 ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {clinicList.items.map((clinic) => (
              <ClinicCard key={clinic.id} clinic={{ ...clinic, facilityType: clinic.facilityType, district: clinic.district }} />
            ))}
          </div>
        ) : (
          <div className="mt-8 rounded-2xl border border-dashed border-sand-300 bg-sand-50 px-6 py-10 text-center text-sm text-slate-600">
            Licensed facilities will appear here once verified.
          </div>
        )}
      </section>

      {/* ── For doctors CTA ──────────────────────────────────────────────── */}
      <section className="shell mt-24">
        <div className="relative overflow-hidden rounded-[28px] border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-coral-50 p-8 sm:p-12">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-brand-200/50 blur-3xl" />
          <div className="relative grid gap-8 lg:grid-cols-[1.3fr_0.7fr] lg:items-center">
            <div>
              <p className="eyebrow">For physicians & clinic owners</p>
              <h2 className="display-title mt-3 text-3xl leading-[1.1] sm:text-[38px]">
                Join the region&apos;s register in one guided application.
              </h2>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-600">
                Create your free doctor account, add your qualifications and link existing verified clinics — or register a new facility at the same time. Submit once, and the Authority takes it from there.
              </p>
              <ul className="mt-6 grid gap-2.5 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  "Dynamic qualifications with certificate uploads",
                  "Link multiple clinics or register a new one",
                  "Track your verification status in real time",
                  "Automatic 30-day licence expiry reminders",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-6 shadow-card">
              <p className="font-display text-2xl text-brand-950">Ready when you are.</p>
              <p className="text-sm leading-relaxed text-slate-600">Registration takes about 10 minutes. You will need your licence, ID and degree certificates as PDF or image files.</p>
              <Button asChild size="lg" className="mt-2 w-full">
                <Link href="/register">Start your registration <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </Button>
              <Button asChild variant="ghost" className="w-full">
                <Link href="/login">Already registered? Sign in</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
