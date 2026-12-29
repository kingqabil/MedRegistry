import type { Metadata } from "next";
import Link from "next/link";
import { MapPinned } from "lucide-react";
import { MapExplorer } from "@/components/map/map-explorer";
import { getActiveDistricts, getMapClinics } from "@/lib/queries/public";
import { REGION_NAME } from "@/lib/constants";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore the map",
  description:
    `Interactive map of licensed clinics, hospitals, polyclinics and diagnostic centres across the ${REGION_NAME}.`,
};

type SP = Record<string, string | string[] | undefined>;

export default async function MapPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const clinicParam = Array.isArray(sp.clinic) ? sp.clinic[0] : sp.clinic;

  const [clinics, districts] = await Promise.all([getMapClinics(), getActiveDistricts()]);
  const initialClinicId = clinicParam && clinics.some((c) => c.id === clinicParam) ? clinicParam : null;

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-brand-50/80 to-transparent" />
      <div className="shell relative py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <nav aria-label="Breadcrumb" className="mb-3 text-xs font-medium text-slate-500">
              <Link href="/" className="hover:text-brand-700">Home</Link>
              <span className="mx-1.5 text-sand-300">/</span>
              <span className="text-slate-700">Map</span>
            </nav>
            <p className="eyebrow flex items-center gap-1.5"><MapPinned className="h-3.5 w-3.5" aria-hidden /> Facility map</p>
            <h1 className="display-title mt-2 text-3xl leading-tight sm:text-[40px]">Explore care near you</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
              {formatNumber(clinics.length)} licensed facilities plotted by GPS location. Search or filter the list,
              select a facility to zoom in, and open its full profile.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/clinics" className="rounded-xl border border-sand-300 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50">
              List view
            </Link>
            <Link href="/doctors" className="rounded-xl border border-sand-300 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50">
              Find a doctor
            </Link>
          </div>
        </div>

        <div className="mt-6">
          {clinics.length > 0 ? (
            <MapExplorer clinics={clinics} districts={districts} initialClinicId={initialClinicId} />
          ) : (
            <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50 px-6 py-16 text-center">
              <p className="font-display text-2xl text-brand-950">No mapped facilities yet</p>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                Licensed facilities appear on the map as soon as the Authority verifies them.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
