import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/format";

export function buildQuery(params: Record<string, string | undefined>, overrides: Record<string, string | number | undefined> = {}) {
  const sp = new URLSearchParams();
  const merged: Record<string, string | number | undefined> = { ...params, ...overrides };
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== null && String(value) !== "") sp.set(key, String(value));
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

export function Pagination({
  basePath,
  page,
  totalPages,
  params,
}: {
  basePath: string;
  page: number;
  totalPages: number;
  params: Record<string, string | undefined>;
}) {
  if (totalPages <= 1) return null;

  const pages: Array<number | "…"> = [];
  const push = (n: number) => pages.push(n);
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i += 1) push(i);
  } else {
    push(1);
    if (page > 3) pages.push("…");
    for (let i = Math.max(2, page - 1); i <= Math.min(totalPages - 1, page + 1); i += 1) push(i);
    if (page < totalPages - 2) pages.push("…");
    push(totalPages);
  }

  const itemClass = "inline-flex h-10 min-w-10 items-center justify-center rounded-xl border px-3 text-sm font-semibold transition-colors";

  return (
    <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-1.5">
      {page > 1 ? (
        <Link href={`${basePath}${buildQuery(params, { page: page - 1 })}`} className={cn(itemClass, "border-sand-300 bg-white text-brand-900 hover:border-brand-300")} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(itemClass, "cursor-not-allowed border-sand-200 bg-sand-50 text-slate-400")} aria-disabled="true">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </span>
      )}
      {pages.map((p, idx) =>
        p === "…" ? (
          <span key={`gap-${idx}`} className="px-1.5 text-slate-400">…</span>
        ) : (
          <Link
            key={p}
            href={`${basePath}${buildQuery(params, { page: p })}`}
            aria-current={p === page ? "page" : undefined}
            className={cn(
              itemClass,
              p === page ? "border-brand-700 bg-brand-700 text-white" : "border-sand-300 bg-white text-brand-900 hover:border-brand-300",
            )}
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages ? (
        <Link href={`${basePath}${buildQuery(params, { page: page + 1 })}`} className={cn(itemClass, "border-sand-300 bg-white text-brand-900 hover:border-brand-300")} aria-label="Next page">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      ) : (
        <span className={cn(itemClass, "cursor-not-allowed border-sand-200 bg-sand-50 text-slate-400")} aria-disabled="true">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </span>
      )}
    </nav>
  );
}
