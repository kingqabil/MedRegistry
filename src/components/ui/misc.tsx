import Link from "next/link";
import * as React from "react";
import { cn, initials } from "@/lib/format";

/**
 * Avatar: shows the photo when available, falling back to initials.
 * `photoUrl` should be a same-origin endpoint (e.g. /api/doctors/[id]/photo).
 */
export function Avatar({
  name,
  photoUrl,
  size = "md",
  className,
}: {
  name: string;
  photoUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizes = {
    xs: "h-8 w-8 text-[11px]",
    sm: "h-10 w-10 text-xs",
    md: "h-12 w-12 text-sm",
    lg: "h-16 w-16 text-base",
    xl: "h-24 w-24 text-xl",
  } as const;
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 font-bold tracking-wide text-brand-50 ring-1 ring-brand-900/10",
        sizes[size],
        className,
      )}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-sand-50/60 px-6 py-12 text-center", className)}>
      {icon ? <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-soft ring-1 ring-sand-200">{icon}</div> : null}
      <h3 className="font-display text-xl text-brand-950">{title}</h3>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Crumb({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-500">
      {items.map((item, index) => (
        <React.Fragment key={`${item.label}-${index}`}>
          {index > 0 ? <span aria-hidden className="text-sand-300">/</span> : null}
          {item.href ? (
            <Link href={item.href} className="rounded transition-colors hover:text-brand-700">
              {item.label}
            </Link>
          ) : (
            <span className="text-slate-700" aria-current="page">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn(align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl", className)}>
      {eyebrow ? <p className="eyebrow mb-2.5">{eyebrow}</p> : null}
      <h2 className="display-title text-3xl leading-[1.12] sm:text-4xl">{title}</h2>
      {description ? <p className="mt-3 text-[15px] leading-relaxed text-slate-600">{description}</p> : null}
    </div>
  );
}

export function Notice({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "warning" | "danger" | "success";
  children: React.ReactNode;
  className?: string;
}) {
  const tones = {
    info: "border-brand-200 bg-brand-50/70 text-brand-900",
    warning: "border-amber-200 bg-amber-50 text-amber-800",
    danger: "border-coral-200 bg-coral-50 text-coral-700",
    success: "border-brand-200 bg-brand-50 text-brand-800",
  } as const;
  return <div className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", tones[tone], className)}>{children}</div>;
}
