"use client";

import { useState } from "react";
import { Crosshair, MapPin } from "lucide-react";
import { DayPicker } from "@/components/forms/schedule-fields";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FACILITY_TYPES, FACILITY_TYPE_LABELS, FEE_CURRENCY } from "@/lib/constants";

export interface DistrictOption {
  id: string;
  name: string;
  city?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ClinicDraft {
  name: string;
  licenseNumber: string;
  facilityType: string;
  districtId: string;
  address: string;
  latitude: string;
  longitude: string;
  phone: string;
  email: string;
  description: string;
  openTime: string;
  closeTime: string;
  openDays: string[];
  operatingNotes: string;
  consultationFeeMin: string;
  consultationFeeMax: string;
  licenseIssueDate: string;
  licenseExpiryDate: string;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function emptyClinicDraft(): ClinicDraft {
  const today = new Date();
  const nextYear = new Date(today);
  nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1);
  return {
    name: "",
    licenseNumber: "",
    facilityType: "PRIVATE_CLINIC",
    districtId: "",
    address: "",
    latitude: "",
    longitude: "",
    phone: "",
    email: "",
    description: "",
    openTime: "09:00",
    closeTime: "17:00",
    openDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    operatingNotes: "",
    consultationFeeMin: "1000",
    consultationFeeMax: "2500",
    licenseIssueDate: isoDate(today),
    licenseExpiryDate: isoDate(nextYear),
  };
}

/** Convert a form draft into the exact payload expected by `clinicCoreSchema`. */
export function clinicDraftToPayload(d: ClinicDraft) {
  return {
    name: d.name.trim(),
    licenseNumber: d.licenseNumber.trim().toUpperCase(),
    facilityType: d.facilityType,
    districtId: d.districtId,
    address: d.address.trim(),
    latitude: d.latitude === "" ? Number.NaN : Number(d.latitude),
    longitude: d.longitude === "" ? Number.NaN : Number(d.longitude),
    phone: d.phone.trim(),
    email: d.email.trim() || undefined,
    description: d.description.trim() || undefined,
    openTime: d.openTime,
    closeTime: d.closeTime,
    openDays: d.openDays,
    operatingNotes: d.operatingNotes.trim() || undefined,
    consultationFeeMin: d.consultationFeeMin === "" ? 0 : Number(d.consultationFeeMin),
    consultationFeeMax: d.consultationFeeMax === "" ? 0 : Number(d.consultationFeeMax),
    licenseIssueDate: d.licenseIssueDate,
    licenseExpiryDate: d.licenseExpiryDate,
  };
}

export function ClinicFields({
  value,
  onChange,
  districts,
  errors = {},
  prefix = "",
  idPrefix = "clinic",
  showLicenseDates = true,
}: {
  value: ClinicDraft;
  onChange: (patch: Partial<ClinicDraft>) => void;
  districts: DistrictOption[];
  errors?: Record<string, string[]>;
  prefix?: string;
  idPrefix?: string;
  showLicenseDates?: boolean;
}) {
  const [locating, setLocating] = useState(false);
  const err = (name: string) => errors[prefix ? `${prefix}.${name}` : name]?.[0];
  const id = (name: string) => `${idPrefix}-${name}`;

  function onDistrict(nextId: string) {
    const district = districts.find((d) => d.id === nextId);
    const patch: Partial<ClinicDraft> = { districtId: nextId };
    if (district && district.latitude != null && district.longitude != null && !value.latitude && !value.longitude) {
      patch.latitude = String(district.latitude);
      patch.longitude = String(district.longitude);
    }
    onChange(patch);
  }

  function useMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onChange({ latitude: value.latitude });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        });
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Facility name" htmlFor={id("name")} error={err("name")} required className="sm:col-span-2">
          <Input id={id("name")} value={value.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="e.g. Cedar Lane Family Clinic" aria-invalid={Boolean(err("name")) || undefined} />
        </Field>
        <Field label="Facility license number" htmlFor={id("license")} error={err("licenseNumber")} hint="As printed on the operating licence" required>
          <Input id={id("license")} value={value.licenseNumber} onChange={(e) => onChange({ licenseNumber: e.target.value.toUpperCase() })} placeholder="e.g. CLN-MR-2026-0142" className="font-mono uppercase" aria-invalid={Boolean(err("licenseNumber")) || undefined} />
        </Field>
        <Field label="Facility type" htmlFor={id("type")} error={err("facilityType")} required>
          <Select id={id("type")} value={value.facilityType} onChange={(e) => onChange({ facilityType: e.target.value })} aria-invalid={Boolean(err("facilityType")) || undefined}>
            {FACILITY_TYPES.map((t) => (
              <option key={t} value={t}>{FACILITY_TYPE_LABELS[t]}</option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="District" htmlFor={id("district")} error={err("districtId")} required>
          <Select id={id("district")} value={value.districtId} onChange={(e) => onDistrict(e.target.value)} aria-invalid={Boolean(err("districtId")) || undefined}>
            <option value="">Select a district…</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>{d.name}{d.city ? ` — ${d.city}` : ""}</option>
            ))}
          </Select>
        </Field>
        <Field label="Phone" htmlFor={id("phone")} error={err("phone")} required>
          <Input id={id("phone")} type="tel" value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} placeholder="+252 63 555 0100" aria-invalid={Boolean(err("phone")) || undefined} />
        </Field>
        <Field label="Street address" htmlFor={id("address")} error={err("address")} required className="sm:col-span-2">
          <Input id={id("address")} value={value.address} onChange={(e) => onChange({ address: e.target.value })} placeholder="Building, street, sector" aria-invalid={Boolean(err("address")) || undefined} />
        </Field>
        <Field label="Public email (optional)" htmlFor={id("email")} error={err("email")}>
          <Input id={id("email")} type="email" value={value.email} onChange={(e) => onChange({ email: e.target.value })} placeholder="reception@clinic.example" aria-invalid={Boolean(err("email")) || undefined} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude (GPS)" htmlFor={id("lat")} error={err("latitude")} required>
            <Input id={id("lat")} type="number" step="any" inputMode="decimal" value={value.latitude} onChange={(e) => onChange({ latitude: e.target.value })} placeholder="33.6844" aria-invalid={Boolean(err("latitude")) || undefined} />
          </Field>
          <Field label="Longitude (GPS)" htmlFor={id("lng")} error={err("longitude")} required>
            <Input id={id("lng")} type="number" step="any" inputMode="decimal" value={value.longitude} onChange={(e) => onChange({ longitude: e.target.value })} placeholder="73.0479" aria-invalid={Boolean(err("longitude")) || undefined} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-800 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:opacity-60"
          >
            <Crosshair className="h-3.5 w-3.5" aria-hidden /> {locating ? "Locating…" : "Use my current location"}
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin className="h-3.5 w-3.5" aria-hidden /> Coordinates place the facility on the public map. They prefill from the district if left blank.
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-[13px] font-semibold text-brand-950">Opening hours <span className="text-coral-600" aria-hidden>*</span></p>
          <div className="flex items-center gap-2">
            <Input id={id("open")} type="time" aria-label="Opening time" value={value.openTime} onChange={(e) => onChange({ openTime: e.target.value })} aria-invalid={Boolean(err("openTime")) || undefined} />
            <span className="text-sm text-slate-500">to</span>
            <Input id={id("close")} type="time" aria-label="Closing time" value={value.closeTime} onChange={(e) => onChange({ closeTime: e.target.value })} aria-invalid={Boolean(err("closeTime")) || undefined} />
          </div>
          {err("openTime") || err("closeTime") ? (
            <p role="alert" className="text-xs font-medium text-coral-700">{err("openTime") ?? err("closeTime")}</p>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Min consultation fee" htmlFor={id("feeMin")} error={err("consultationFeeMin")} hint={`In ${FEE_CURRENCY}`} required>
            <Input id={id("feeMin")} type="number" min={0} step={1} value={value.consultationFeeMin} onChange={(e) => onChange({ consultationFeeMin: e.target.value })} aria-invalid={Boolean(err("consultationFeeMin")) || undefined} />
          </Field>
          <Field label="Max consultation fee" htmlFor={id("feeMax")} error={err("consultationFeeMax")} hint={`In ${FEE_CURRENCY}`} required>
            <Input id={id("feeMax")} type="number" min={0} step={1} value={value.consultationFeeMax} onChange={(e) => onChange({ consultationFeeMax: e.target.value })} aria-invalid={Boolean(err("consultationFeeMax")) || undefined} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <DayPicker idPrefix={`${idPrefix}-days`} label="Open days" value={value.openDays} onChange={(openDays) => onChange({ openDays })} error={err("openDays")} />
        </div>
        <Field label="Operating notes (optional)" htmlFor={id("notes")} error={err("operatingNotes")} hint="e.g. Closed on public holidays; emergency care 24/7">
          <Input id={id("notes")} value={value.operatingNotes} onChange={(e) => onChange({ operatingNotes: e.target.value })} maxLength={160} />
        </Field>
        {showLicenseDates ? (
          <>
            <Field label="License issue date" htmlFor={id("issue")} error={err("licenseIssueDate")} required>
              <Input id={id("issue")} type="date" value={value.licenseIssueDate} onChange={(e) => onChange({ licenseIssueDate: e.target.value })} aria-invalid={Boolean(err("licenseIssueDate")) || undefined} />
            </Field>
            <Field label="License expiry date" htmlFor={id("expiry")} error={err("licenseExpiryDate")} required>
              <Input id={id("expiry")} type="date" value={value.licenseExpiryDate} onChange={(e) => onChange({ licenseExpiryDate: e.target.value })} aria-invalid={Boolean(err("licenseExpiryDate")) || undefined} />
            </Field>
          </>
        ) : null}
        <Field label="Description (optional)" htmlFor={id("description")} error={err("description")} hint="Services, departments and facilities available at this location" className="sm:col-span-2">
          <Textarea id={id("description")} value={value.description} onChange={(e) => onChange({ description: e.target.value })} rows={3} maxLength={600} />
        </Field>
      </div>
    </div>
  );
}
