import type { Metadata } from "next";
import Link from "next/link";
import { Building2, MapPin, Search, SlidersHorizontal } from "lucide-react";
import { ClinicCard } from "@/components/public/clinic-card";
import { ClinicFilters } from "@/components/public/directory-filters";
import { Pagination } from "@/components/public/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { REGION_NAME, SPECIALTIES } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { getActiveDistricts, getPublicClinics, getSpecialtyOptions } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Clinics & hospitals",
  description:
    `Browse licensed clinics, polyclinics, hospitals and diagnostic centres across the ${REGION_NAME}.`,
};

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ClinicsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = first(sp.q)?.trim() || undefined;
  const type = first(sp.type) || undefined;
  const district = first(sp.district) || undefined;
  const specialty = first(sp.specialty) || undefined;
  const pageParam = Number(first(sp.page) ?? "1");
  const page = Number.isFinite(pageParam) && pageParam > 0 ? Math.floor(pageParam) : 1;

  const [result, districts, specialtyOptions] = await Promise.all([
    getPublicClinics({ q, type, district, specialty, page, pageSize: 9 }),
    getActiveDistricts(),
    getSpecialtyOptions(),
  ]);

  const specialtyNames = Array.from(
    new Set([...specialtyOptions.map((s) => s.name), ...SPECIALTIES, ...(specialty ? [specialty] : [])]),
  ).sort((a, b) => a.localeCompare(b));

  const filterParams: Record<string, string | undefined> = { q, type, district, specialty };
  const hasFilters = Boolean(q || type || district || specialty);
  const activeDistrict = districts.find((d) => d.slug === district);

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="shell relative py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-brand-700">Home</Link>
          <span className="mx-1.5 text-sand-300">/</span>
          <span className="text-slate-700">Clinics &amp; facilities</span>
        </nav>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow">Facility directory</p>
            <h1 className="display-title mt-2.5 text-4xl leading-[1.08] sm:text-[46px]">Licensed clinics &amp; hospitals</h1>
            <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
              Every facility in this directory holds a verified, unexpired operating licence. Filter by type, district
              or the specialty you need.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link href="/map"><MapPin className="h-4 w-4" aria-hidden /> Open the map</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/doctors"><Search className="h-4 w-4" aria-hidden /> Find a doctor</Link>
            </Button>
          </div>
        </div>

        <div className="mt-8">
          <ClinicFilters values={{ q, type, district, specialty }} districts={districts} specialties={specialtyNames} />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            <span className="font-bold text-brand-950">{formatNumber(result.total)}</span>{" "}
            {result.total === 1 ? "facility" : "facilities"} found
            {activeDistrict ? <> in <span className="font-semibold text-brand-900">{activeDistrict.name}</span></> : null}
            {hasFilters ? (
              <>
                {" "}·{" "}
                <Link href="/clinics" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Clear filters
                </Link>
              </>
            ) : null}
          </p>
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden /> All listings verified by the Authority
          </p>
        </div>

        {result.items.length > 0 ? (
          <>
            <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.items.map((clinic) => (
                <ClinicCard key={clinic.id} clinic={clinic} />
              ))}
            </div>
            <Pagination basePath="/clinics" page={result.page} totalPages={result.totalPages} params={filterParams} />
          </>
        ) : (
          <EmptyState
            className="mt-6"
            icon={<Building2 className="h-5 w-5" aria-hidden />}
            title="No facilities match these filters"
            description="Try removing a filter or searching by district. New facilities are added as soon as their licence is verified."
            action={
              <Button asChild>
                <Link href="/clinics">View all facilities</Link>
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}
