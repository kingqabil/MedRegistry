"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Building2, Clock, ListFilter, MapPin, Phone, Search, Stethoscope, Wallet, X } from "lucide-react";
import { inputClass, selectClass } from "@/components/ui/form";
import { FACILITY_TYPES, FACILITY_TYPE_LABELS, type FacilityType } from "@/lib/constants";
import { cn, facilityLabel, formatFeeRange, formatOperatingHours, formatSchedule } from "@/lib/format";
import type { MapClinic } from "@/lib/queries/public";

const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-brand-50">
      <div className="text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-700" aria-hidden />
        <p className="mt-3 text-sm font-medium text-brand-800">Loading map…</p>
      </div>
    </div>
  ),
});

export function MapExplorer({
  clinics,
  districts,
  initialClinicId = null,
}: {
  clinics: MapClinic[];
  districts: Array<{ id: string; name: string; slug: string }>;
  initialClinicId?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [district, setDistrict] = useState("");
  const [type, setType] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialClinicId);
  const [showList, setShowList] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clinics.filter((c) => {
      if (district && c.district.slug !== district) return false;
      if (type && c.facilityType !== type) return false;
      if (!q) return true;
      const haystack = [
        c.name,
        c.address,
        c.district.name,
        c.district.city,
        ...c.doctors.flatMap((d) => [d.fullName, d.primarySpecialization]),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [clinics, query, district, type]);

  const selected = selectedId ? clinics.find((c) => c.id === selectedId) ?? null : null;
  const hasFilters = Boolean(query || district || type);

  const clearFilters = () => {
    setQuery("");
    setDistrict("");
    setType("");
  };

  return (
    <div className="overflow-hidden rounded-3xl border border-sand-200 bg-white shadow-card">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-sand-200 bg-sand-50/70 p-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search facility, area, district or doctor…"
            aria-label="Search facilities"
            className={cn(inputClass, "pl-10")}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex">
          <select aria-label="Filter by district" value={district} onChange={(e) => setDistrict(e.target.value)} className={cn(selectClass, "lg:w-44")}>
            <option value="">All districts</option>
            {districts.map((d) => (
              <option key={d.id} value={d.slug}>{d.name}</option>
            ))}
          </select>
          <select aria-label="Filter by facility type" value={type} onChange={(e) => setType(e.target.value)} className={cn(selectClass, "lg:w-48")}>
            <option value="">All facility types</option>
            {FACILITY_TYPES.map((t) => (
              <option key={t} value={t}>{FACILITY_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-sand-300 bg-white px-3.5 text-sm font-semibold text-brand-900 shadow-soft hover:border-brand-300 lg:hidden"
            aria-pressed={showList}
          >
            <ListFilter className="h-4 w-4" aria-hidden /> {showList ? "Hide list" : "Show list"}
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"
            >
              <X className="h-4 w-4" aria-hidden /> Reset
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Sidebar list */}
        <aside className={cn("flex max-h-[760px] flex-col border-b border-sand-200 lg:border-b-0 lg:border-r", showList ? "flex" : "hidden lg:flex")}>
          <div className="flex items-center justify-between gap-2 border-b border-sand-200 px-5 py-3.5">
            <p className="text-sm font-bold text-brand-950">
              {filtered.length} {filtered.length === 1 ? "facility" : "facilities"}
            </p>
            <p className="text-xs text-slate-500">{hasFilters ? `of ${clinics.length}` : "verified & mapped"}</p>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50 p-6 text-center">
                <p className="font-semibold text-brand-950">No facilities match</p>
                <p className="mt-1 text-sm text-slate-600">Try a different search term or reset the filters.</p>
                <button type="button" onClick={clearFilters} className="mt-3 text-sm font-semibold text-brand-700 hover:underline">
                  Reset filters
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {filtered.map((c) => {
                  const active = c.id === selectedId;
                  return (
                    <li key={c.id}>
                      <div
                        className={cn(
                          "rounded-2xl border p-4 transition-colors",
                          active ? "border-brand-300 bg-brand-50/70 shadow-soft" : "border-transparent hover:border-sand-200 hover:bg-sand-50",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(c.id);
                            if (window.innerWidth < 1024) setShowList(false);
                          }}
                          className="block w-full text-left"
                          aria-pressed={active}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="min-w-0">
                              <span className="block truncate font-display text-[19px] font-medium leading-tight text-brand-950">{c.name}</span>
                              <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden />
                                <span className="truncate">{c.address} · {c.district.name}</span>
                              </span>
                            </span>
                            <span className="shrink-0 rounded-full border border-brand-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                              {facilityLabel(c.facilityType as FacilityType)}
                            </span>
                          </span>
                          <span className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {formatOperatingHours(c.operatingHours)}</span>
                            <span className="inline-flex items-center gap-1.5"><Stethoscope className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {c.doctors.length} {c.doctors.length === 1 ? "doctor" : "doctors"}</span>
                          </span>
                        </button>

                        {active ? (
                          <div className="mt-3 space-y-3 border-t border-brand-200/70 pt-3 text-xs">
                            {c.doctors.length > 0 ? (
                              <ul className="space-y-1.5">
                                {c.doctors.slice(0, 5).map((d) => (
                                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                                    <Link href={`/doctors/${d.id}`} className="font-semibold text-brand-900 hover:underline">{d.fullName}</Link>
                                    <span className="text-slate-500">{d.primarySpecialization} · {formatSchedule(d.schedule)}</span>
                                  </li>
                                ))}
                                {c.doctors.length > 5 ? <li className="text-slate-500">+{c.doctors.length - 5} more doctors</li> : null}
                              </ul>
                            ) : (
                              <p className="text-slate-500">No verified doctors listed at this facility.</p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-950">
                                <Wallet className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {formatFeeRange(c.consultationFeeMin, c.consultationFeeMax)}
                              </span>
                              <a href={`tel:${c.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">
                                <Phone className="h-3.5 w-3.5" aria-hidden /> {c.phone}
                              </a>
                            </div>
                            <Link
                              href={`/clinics/${c.id}`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-800"
                            >
                              View full facility profile <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                            </Link>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </aside>

        {/* Map */}
        <div className="relative h-[480px] sm:h-[600px] lg:h-[760px]">
          <LeafletMap clinics={filtered} selectedId={selectedId} onSelect={setSelectedId} />
          {selected ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[500] hidden sm:block lg:inset-x-auto lg:right-4 lg:top-4 lg:bottom-auto lg:w-80">
              <div className="pointer-events-auto rounded-2xl border border-sand-200 bg-white/95 p-4 shadow-lift backdrop-blur">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-600">{facilityLabel(selected.facilityType as FacilityType)}</p>
                    <h3 className="mt-0.5 font-display text-xl leading-tight text-brand-950">{selected.name}</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-sand-100 hover:text-brand-950"
                    aria-label="Clear selected facility"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
                <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden /> {selected.address}, {selected.district.name}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <Link href={`/clinics/${selected.id}`} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-800">
                    Full profile <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  <a
                    href={`https://www.openstreetmap.org/directions?from=&to=${selected.latitude}%2C${selected.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sand-300 bg-white px-3 py-2 text-xs font-semibold text-brand-900 hover:bg-brand-50"
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden /> Directions
                  </a>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
