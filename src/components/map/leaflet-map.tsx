"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { REGION_CENTER } from "@/lib/constants";
import { formatFeeRange, formatOperatingHours } from "@/lib/format";
import type { MapClinic } from "@/lib/queries/public";

const TYPE_LETTER: Record<string, string> = {
  HOSPITAL: "H",
  POLYCLINIC: "P",
  PRIVATE_CLINIC: "C",
  DIAGNOSTIC_CENTER: "D",
};

function pinIcon(clinic: MapClinic, active: boolean) {
  const letter = TYPE_LETTER[clinic.facilityType] ?? "C";
  return L.divIcon({
    className: "clinic-marker",
    html: `<div class="medreg-pin${active ? " is-active" : ""}"><span>${letter}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 32],
    popupAnchor: [0, -28],
  });
}

function MapFocus({
  clinics,
  selectedId,
  markers,
}: {
  clinics: MapClinic[];
  selectedId: string | null;
  markers: React.MutableRefObject<Record<string, L.Marker | null>>;
}) {
  const map = useMap();

  useEffect(() => {
    if (!selectedId) return;
    const clinic = clinics.find((c) => c.id === selectedId);
    if (!clinic) return;
    map.flyTo([clinic.latitude, clinic.longitude], Math.max(map.getZoom(), 14), { duration: 0.6 });
    const marker = markers.current[selectedId];
    const timer = window.setTimeout(() => {
      markers.current[selectedId]?.openPopup();
    }, 350);
    void marker;
    return () => window.clearTimeout(timer);
  }, [selectedId, clinics, map, markers]);

  return null;
}

export default function LeafletMap({
  clinics,
  selectedId,
  onSelect,
}: {
  clinics: MapClinic[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const markers = useRef<Record<string, L.Marker | null>>({});

  const icons = useMemo(() => {
    const map: Record<string, L.DivIcon> = {};
    for (const c of clinics) map[c.id] = pinIcon(c, c.id === selectedId);
    return map;
  }, [clinics, selectedId]);

  return (
    <MapContainer
      center={[REGION_CENTER.lat, REGION_CENTER.lng]}
      zoom={12}
      scrollWheelZoom
      className="h-full w-full"
      aria-label="Map of licensed healthcare facilities"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <MapFocus clinics={clinics} selectedId={selectedId} markers={markers} />
      {clinics.map((c) => (
        <Marker
          key={c.id}
          position={[c.latitude, c.longitude]}
          icon={icons[c.id]}
          ref={(instance) => {
            markers.current[c.id] = instance;
          }}
          eventHandlers={{ click: () => onSelect(c.id) }}
          zIndexOffset={c.id === selectedId ? 1000 : 0}
        >
          <Popup>
            <div className="min-w-[220px]">
              <p className="font-display text-lg font-medium leading-tight text-brand-950">{c.name}</p>
              <p className="mt-1 text-xs text-slate-600">{c.address} · {c.district.name}</p>
              <p className="mt-2 text-xs text-slate-600">{formatOperatingHours(c.operatingHours)}</p>
              <p className="mt-1 text-xs text-slate-600">{c.doctors.length} verified {c.doctors.length === 1 ? "doctor" : "doctors"} · {formatFeeRange(c.consultationFeeMin, c.consultationFeeMax)}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link
                  href={`/clinics/${c.id}`}
                  className="inline-flex items-center rounded-lg bg-brand-700 px-2.5 py-1.5 text-xs font-semibold text-white no-underline hover:bg-brand-800"
                >
                  View facility
                </Link>
                <a
                  href={`https://www.openstreetmap.org/directions?from=&to=${c.latitude}%2C${c.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-lg border border-sand-300 px-2.5 py-1.5 text-xs font-semibold text-brand-900 no-underline hover:bg-brand-50"
                >
                  Directions
                </a>
              </div>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
