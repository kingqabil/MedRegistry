import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  AFFILIATION_ROLE_LABELS,
  DAY_LABELS,
  DAYS,
  FACILITY_TYPE_LABELS,
  FEE_CURRENCY,
  GENDER_LABELS,
  type AffiliationRole,
  type Day,
  type FacilityType,
  type Gender,
} from "./constants";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function initials(name: string) {
  const clean = name.replace(/^(dr\.?|prof\.?|consultant)\s+/i, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function formatDateTime(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date) + " UTC";
}

export function toDateInput(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatFee(amount: number) {
  const formatted = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: FEE_CURRENCY,
    maximumFractionDigits: 0,
  }).format(amount);
  return formatted;
}

export function formatFeeRange(min: number, max: number) {
  if (min === max) return formatFee(min);
  return `${formatFee(min)} – ${formatFee(max)}`;
}

export function formatTime(time: string) {
  const [hStr, mStr] = time.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h)) return time;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m || 0).padStart(2, "0")} ${suffix}`;
}

export function compressDays(days: string[]) {
  const allowed = DAYS.filter((d) => days.includes(d));
  if (allowed.length === 0) return "Days not set";
  if (allowed.length === 7) return "Daily";
  const indices = allowed.map((d) => DAYS.indexOf(d));
  const consecutive = indices.every((n, i) => i === 0 || n === indices[i - 1] + 1);
  if (allowed.length >= 3 && consecutive) {
    return `${allowed[0]}–${allowed[allowed.length - 1]}`;
  }
  return allowed.join(", ");
}

export type OperatingHours = {
  openTime?: string;
  closeTime?: string;
  days?: string[];
  notes?: string;
};

export function formatOperatingHours(value: unknown) {
  const hours = (value ?? {}) as OperatingHours;
  const days = compressDays(Array.isArray(hours.days) ? hours.days : []);
  const time =
    hours.openTime && hours.closeTime
      ? `${formatTime(hours.openTime)} – ${formatTime(hours.closeTime)}`
      : "Hours not listed";
  return `${days} · ${time}`;
}

export function parseOperatingHours(value: unknown): Required<Pick<OperatingHours, "openTime" | "closeTime" | "days">> & { notes: string } {
  const hours = (value ?? {}) as OperatingHours;
  return {
    openTime: hours.openTime ?? "09:00",
    closeTime: hours.closeTime ?? "17:00",
    days: Array.isArray(hours.days) && hours.days.length > 0 ? hours.days : [...DAYS.slice(0, 6)],
    notes: hours.notes ?? "",
  };
}

export type Schedule = {
  days?: string[];
  start?: string;
  end?: string;
  notes?: string;
};

export function formatSchedule(value: unknown) {
  if (!value || typeof value !== "object") return "Schedule not listed";
  const s = value as Schedule;
  if (!s.days || s.days.length === 0) return "Schedule not listed";
  const days = compressDays(s.days);
  if (!s.start || !s.end) return days;
  return `${days} · ${formatTime(s.start)} – ${formatTime(s.end)}`;
}

export function formatDayList(days: string[]) {
  return DAYS.filter((d) => days.includes(d))
    .map((d) => DAY_LABELS[d as Day])
    .join(", ");
}

export function facilityLabel(value: FacilityType | string) {
  return FACILITY_TYPE_LABELS[value as FacilityType] ?? value;
}

export function affiliationRoleLabel(value: AffiliationRole | string) {
  return AFFILIATION_ROLE_LABELS[value as AffiliationRole] ?? value;
}

export function genderLabel(value: Gender | string) {
  return GENDER_LABELS[value as Gender] ?? value;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function daysUntil(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  const ms = date.getTime() - Date.now();
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export function ageFromDob(dob: Date | string) {
  const date = typeof dob === "string" ? new Date(dob) : dob;
  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  const m = now.getUTCMonth() - date.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < date.getUTCDate())) age -= 1;
  return age;
}

export function maskNationalId(last4: string) {
  return `•••• •••• •••• ${last4}`;
}

export function greetingForNow() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function truncate(text: string, max = 120) {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}
