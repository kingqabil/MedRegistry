import { cn } from "@/lib/format";

/**
 * Lightweight, dependency-free SVG/CSS charts used on the analytics dashboard.
 * They are plain server components: no client JS, no charting library.
 */

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  segments,
  centerLabel,
  centerValue,
  size = 168,
  thickness = 15,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string | number;
  size?: number;
  thickness?: number;
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const visible = segments.filter((s) => s.value > 0);
  let offset = 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 140 140" role="img" aria-label={`${centerLabel}: ${centerValue}`} className="h-full w-full -rotate-90">
          <circle cx="70" cy="70" r={radius} fill="none" stroke="#F4F0E6" strokeWidth={thickness} />
          {total > 0
            ? visible.map((segment) => {
                const fraction = segment.value / total;
                const dash = fraction * circumference;
                const dashOffset = -offset;
                offset += dash;
                return (
                  <circle
                    key={segment.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth={thickness}
                    strokeDasharray={`${Math.max(dash - 1.2, 0)} ${circumference - Math.max(dash - 1.2, 0)}`}
                    strokeDashoffset={dashOffset}
                  >
                    <title>{`${segment.label}: ${segment.value}`}</title>
                  </circle>
                );
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-3xl leading-none text-brand-950">{centerValue}</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">{centerLabel}</p>
          </div>
        </div>
      </div>
      <ul className="grid min-w-[9.5rem] gap-2">
        {segments.map((segment) => (
          <li key={segment.label} className="flex items-center justify-between gap-4 text-sm">
            <span className="flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: segment.color }} aria-hidden />
              {segment.label}
            </span>
            <span className="font-bold tabular-nums text-brand-950">
              {segment.value}
              {total > 0 ? <span className="ml-1 text-[11px] font-semibold text-slate-400">{Math.round((segment.value / total) * 100)}%</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarList({
  items,
  emptyText = "No data yet.",
  colorClassName = "bg-brand-600",
  valueSuffix,
}: {
  items: Array<{ label: string; value: number; hint?: string }>;
  emptyText?: string;
  colorClassName?: string;
  valueSuffix?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-500">{emptyText}</p>;
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label} title={item.hint ?? `${item.label}: ${item.value}`}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-brand-950">{item.label}</span>
            <span className="shrink-0 text-xs font-bold tabular-nums text-slate-600">
              {item.value}
              {valueSuffix ? <span className="ml-0.5 font-semibold text-slate-400">{valueSuffix}</span> : null}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-sand-100">
            <div
              className={cn("h-full rounded-full transition-[width]", colorClassName)}
              style={{ width: `${Math.max(item.value > 0 ? 4 : 0, (item.value / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface TrendPoint {
  key: string;
  label: string;
  doctors: number;
  clinics: number;
}

export function TrendChart({ data }: { data: TrendPoint[] }) {
  const max = Math.max(1, ...data.flatMap((d) => [d.doctors, d.clinics]));
  const ticks = [max, Math.round(max * 0.66), Math.round(max * 0.33), 0];

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand-600" aria-hidden /> Doctors registered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" aria-hidden /> Clinics registered
        </span>
      </div>
      <div className="flex gap-3">
        <div className="flex h-44 w-7 shrink-0 flex-col justify-between pb-6 text-right text-[10px] font-semibold tabular-nums text-slate-400" aria-hidden>
          {ticks.map((t, i) => (
            <span key={i} className="-translate-y-0.5">
              {t}
            </span>
          ))}
        </div>
        <div className="relative h-44 flex-1 border-b border-sand-300">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-sand-200" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-sand-100" aria-hidden />
          <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-sand-100" aria-hidden />
          <div className="relative flex h-full items-end justify-around gap-2 px-1">
            {data.map((point) => (
              <div key={point.key} className="flex h-full flex-1 flex-col items-center justify-end">
                <div className="flex h-[calc(100%-1.5rem)] w-full max-w-[4.5rem] items-end justify-center gap-1.5">
                  <div className="flex h-full w-1/2 max-w-[1.4rem] flex-col items-center justify-end">
                    <span className="mb-1 text-[11px] font-bold tabular-nums text-brand-800">{point.doctors || ""}</span>
                    <div
                      className="w-full rounded-t-md bg-brand-600"
                      style={{ height: `${(point.doctors / max) * 100}%`, minHeight: point.doctors > 0 ? 4 : 0 }}
                      title={`${point.label}: ${point.doctors} doctors`}
                    />
                  </div>
                  <div className="flex h-full w-1/2 max-w-[1.4rem] flex-col items-center justify-end">
                    <span className="mb-1 text-[11px] font-bold tabular-nums text-amber-700">{point.clinics || ""}</span>
                    <div
                      className="w-full rounded-t-md bg-amber-500"
                      style={{ height: `${(point.clinics / max) * 100}%`, minHeight: point.clinics > 0 ? 4 : 0 }}
                      title={`${point.label}: ${point.clinics} clinics`}
                    />
                  </div>
                </div>
                <span className="mt-1.5 h-4 text-[11px] font-semibold text-slate-500">{point.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
