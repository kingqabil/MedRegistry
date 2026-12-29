"use client";

import { DAY_LABELS, DAYS, type Day } from "@/lib/constants";
import { cn } from "@/lib/format";

/** Toggleable weekday chips. */
export function DayPicker({
  value,
  onChange,
  label,
  error,
  idPrefix = "days",
}: {
  value: string[];
  onChange: (days: string[]) => void;
  label?: string;
  error?: string;
  idPrefix?: string;
}) {
  const toggle = (day: Day) => {
    onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day]);
  };
  return (
    <div>
      {label ? <p className="mb-1.5 text-[13px] font-semibold text-brand-950">{label}</p> : null}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label ?? "Days"}>
        {DAYS.map((day) => {
          const active = value.includes(day);
          return (
            <button
              key={day}
              id={`${idPrefix}-${day}`}
              type="button"
              aria-pressed={active}
              title={DAY_LABELS[day]}
              onClick={() => toggle(day)}
              className={cn(
                "h-9 min-w-[46px] rounded-lg border px-2.5 text-xs font-bold transition-colors",
                active
                  ? "border-brand-700 bg-brand-700 text-white shadow-sm"
                  : "border-sand-300 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-800",
              )}
            >
              {day}
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="mt-1 text-xs font-medium text-coral-700">{error}</p> : null}
    </div>
  );
}

/** Compact time range + weekday picker used for clinic hours and doctor schedules. */
export function ScheduleFields({
  prefix,
  days,
  start,
  end,
  onChange,
  errors,
  labels = { days: "Consultation days", start: "From", end: "To" },
}: {
  prefix: string;
  days: string[];
  start: string;
  end: string;
  onChange: (patch: { days?: string[]; start?: string; end?: string }) => void;
  errors?: Record<string, string[]>;
  labels?: { days: string; start: string; end: string };
}) {
  return (
    <div className="space-y-3">
      <DayPicker
        idPrefix={prefix}
        label={labels.days}
        value={days}
        onChange={(next) => onChange({ days: next })}
        error={errors?.[`${prefix}.days`]?.[0]}
      />
      <div className="grid grid-cols-2 gap-3 sm:max-w-xs">
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-start`} className="block text-[13px] font-semibold text-brand-950">{labels.start}</label>
          <input
            id={`${prefix}-start`}
            type="time"
            value={start}
            onChange={(e) => onChange({ start: e.target.value })}
            className="flex h-11 w-full rounded-xl border border-sand-300 bg-white px-3.5 text-sm text-brand-950 shadow-soft focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-end`} className="block text-[13px] font-semibold text-brand-950">{labels.end}</label>
          <input
            id={`${prefix}-end`}
            type="time"
            value={end}
            onChange={(e) => onChange({ end: e.target.value })}
            className="flex h-11 w-full rounded-xl border border-sand-300 bg-white px-3.5 text-sm text-brand-950 shadow-soft focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
      </div>
      {errors?.[`${prefix}.end`]?.[0] ? (
        <p role="alert" className="text-xs font-medium text-coral-700">{errors[`${prefix}.end`][0]}</p>
      ) : null}
    </div>
  );
}
