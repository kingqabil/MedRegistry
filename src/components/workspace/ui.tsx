import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/format";

/** KPI tile used across dashboards. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
  href,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "brand" | "amber" | "coral" | "slate" | "sky";
  href?: string;
  className?: string;
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-700 ring-brand-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
    coral: "bg-coral-50 text-coral-700 ring-coral-100",
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    sky: "bg-sky-50 text-sky-700 ring-sky-100",
  } as const;

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-slate-500">{label}</p>
        {Icon ? (
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1", tones[tone])}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
        ) : null}
      </div>
      <p className="mt-2 font-display text-4xl leading-none tracking-tight text-brand-950">{value}</p>
      {hint ? (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs leading-snug text-slate-600">
          {hint}
          {href ? <ArrowUpRight className="h-3.5 w-3.5 text-brand-600" aria-hidden /> : null}
        </p>
      ) : null}
    </>
  );

  const classes = cn(
    "block rounded-2xl border border-sand-200 bg-white p-5 shadow-soft transition-colors",
    href && "hover:border-brand-300 hover:shadow-lift",
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}

/** Section card with an optional title row and action area. */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-sand-200 bg-white shadow-soft", className)}>
      {title || actions ? (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-sand-200 px-5 py-4">
          <div className="min-w-0">
            {title ? <h2 className="font-display text-xl leading-tight text-brand-950">{title}</h2> : null}
            {description ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** Compact definition row (label on the left, value on the right). */
export function DetailRow({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2 text-sm", className)}>
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="min-w-0 text-right font-semibold text-brand-950 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Small inline meta item with an icon. */
export function MetaItem({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
      <Icon className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden />
      {children}
    </span>
  );
}
