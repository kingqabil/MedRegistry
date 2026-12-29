"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/format";

/**
 * GET filter bar for workspace registers. Dropdowns submit immediately when
 * changed; text fields submit on Enter or via the submit button. Because it is
 * a real GET form it also works without JavaScript.
 */
export function FilterForm({
  children,
  className,
  showReset = true,
}: {
  children: React.ReactNode;
  className?: string;
  showReset?: boolean;
}) {
  const pathname = usePathname();

  function handleChange(event: React.ChangeEvent<HTMLFormElement>) {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLSelectElement) {
      event.currentTarget.requestSubmit();
    }
  }

  return (
    <form method="get" onChange={handleChange} className={cn("flex flex-wrap items-end gap-2.5", className)}>
      {children}
      <button
        type="submit"
        className="inline-flex h-10 items-center justify-center rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
      >
        Apply
      </button>
      {showReset ? (
        <Link
          href={pathname}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-brand-50 hover:text-brand-900"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset
        </Link>
      ) : null}
    </form>
  );
}

/** Small labelled wrapper keeping filter controls compact and accessible. */
export function FilterField({
  label,
  htmlFor,
  children,
  className,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-[9.5rem] flex-1", className)}>
      <label htmlFor={htmlFor} className="mb-1 block text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500">
        {label}
      </label>
      {children}
    </div>
  );
}
