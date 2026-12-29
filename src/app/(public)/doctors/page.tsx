import type { Metadata } from "next";
import Link from "next/link";
import { MapPin, Search, Stethoscope, Users } from "lucide-react";
import { DoctorCard } from "@/components/public/doctor-card";
import { DoctorFilters } from "@/components/public/directory-filters";
import { Pagination, buildQuery } from "@/components/public/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { REGION_NAME, SPECIALTIES } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import {
  getActiveDistricts,
  getPublicDoctors,
  getSpecialtyOptions,
  getVerifiedClinicOptions,
} from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Find a verified doctor",
  description:
    `Search licensed doctors across the ${REGION_NAME} by specialty, district, clinic, language and availability.`,
};

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function DoctorsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim() || undefined;
  const specialty = first(sp.specialty) || undefined;
  const district = first(sp.district) || undefined;
  const clinic = first(sp.clinic) || undefined;
  const license = first(sp.license)?.trim() || undefined;
  const accepting = first(sp.accepting) === "1";
  const pageParam = Number(first(sp.page) ?? "1");
  const page = Number.isFinite(pageParam) && pageParam > 0 ? Math.floor(pageParam) : 1;

  const [result, specialtyOptions, districts, clinics] = await Promise.all([
    getPublicDoctors({ q, specialty, district, clinic, license, accepting, page, pageSize: 9 }),
    getSpecialtyOptions(),
    getActiveDistricts(),
    getVerifiedClinicOptions(),
  ]);

  const specialtyNames = Array.from(
    new Set([...specialtyOptions.map((s) => s.name), ...SPECIALTIES, ...(specialty ? [specialty] : [])]),
  ).sort((a, b) => a.localeCompare(b));

  const filterParams: Record<string, string | undefined> = {
    q,
    specialty,
    district,
    clinic,
    license,
    accepting: accepting ? "1" : undefined,
  };

  const hasFilters = Boolean(q || specialty || district || clinic || license || accepting);
  const activeDistrict = districts.find((d) => d.slug === district);

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="shell relative py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-brand-700">Home</Link>
          <span className="mx-1.5 text-sand-300">/</span>
          <span className="text-slate-700">Doctors</span>
        </nav>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Doctor directory</p>
            <h1 className="display-title mt-2.5 text-4xl leading-[1.08] sm:text-[46px]">
              Find a verified doctor
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
              Every physician listed here holds a current medical licence and has passed identity and qualification
              checks by the Regional Health Authority.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link href="/map"><MapPin className="h-4 w-4" aria-hidden /> Search on map</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/clinics">Browse clinics</Link>
            </Button>
          </div>
        </div>

        <div className="mt-8">
          <DoctorFilters
            values={{ q, specialty, district, clinic, license, accepting }}
            specialties={specialtyNames}
            districts={districts}
            clinics={clinics.map((c) => ({ id: c.id, name: c.name, district: { name: c.district.name } }))}
            clearHref="/doctors"
          />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            <span className="font-bold text-brand-950">{formatNumber(result.total)}</span>{" "}
            {result.total === 1 ? "doctor" : "doctors"} found
            {activeDistrict ? <> in <span className="font-semibold text-brand-900">{activeDistrict.name}</span></> : null}
            {specialty ? <> · <span className="font-semibold text-brand-900">{specialty}</span></> : null}
            {hasFilters ? (
              <>
                {" "}·{" "}
                <Link href="/doctors" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Clear filters
                </Link>
              </>
            ) : null}
          </p>
          {result.total > 0 ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Users className="h-3.5 w-3.5" aria-hidden /> Updated live from the registry
            </p>
          ) : null}
        </div>

        {result.items.length > 0 ? (
          <>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.items.map((doctor) => (
                <DoctorCard key={doctor.id} doctor={doctor} />
              ))}
            </div>
            <Pagination basePath="/doctors" page={result.page} totalPages={result.totalPages} params={filterParams} />
          </>
        ) : (
          <EmptyState
            className="mt-6"
            icon={<Search className="h-5 w-5" aria-hidden />}
            title="No doctors match these filters"
            description="Try a broader search: remove a filter, search by specialty, or explore every verified doctor across the region."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link href="/doctors">View all doctors</Link>
                </Button>
                <Button asChild variant="secondary">
                  <Link href="/map"><MapPin className="h-4 w-4" aria-hidden /> Explore the map</Link>
                </Button>
              </div>
            }
          />
        )}

        <div className="mt-14 rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-coral-50 p-6 sm:p-8">
          <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-brand-700 shadow-soft">
                <Stethoscope className="h-6 w-6" aria-hidden />
              </span>
              <div>
                <h2 className="font-display text-2xl text-brand-950">Are you a practising physician?</h2>
                <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">
                  Join the register to appear in this directory. Applications are reviewed by the Authority before
                  publication.
                </p>
              </div>
            </div>
            <Button asChild size="lg" className="shrink-0">
              <Link href="/register">Register as a doctor</Link>
            </Button>
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          {q ? <>Showing results for “{q}”. </> : null}
          Only records with the Verified status are listed publicly.
        </p>
        <noscript>
          <p className="mt-4 text-center text-xs text-slate-500">
            Filters work without JavaScript. <a href="/doctors">Reset</a>
          </p>
        </noscript>
      </div>
    </div>
  );
}
