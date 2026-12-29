import { ChevronDown, Download, FileSpreadsheet, FileText, Sheet } from "lucide-react";

/**
 * Export dropdown for staff registers. Each option is a normal download link
 * to the audited export endpoint, preserving the active filters.
 */
export function ExportMenu({
  basePath,
  query,
  label = "Export",
}: {
  basePath: "/api/export/doctors" | "/api/export/clinics";
  query: Record<string, string | undefined>;
  label?: string;
}) {
  const hrefFor = (format: "csv" | "xlsx" | "pdf") => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v) params.set(k, v);
    }
    params.set("format", format);
    return `${basePath}?${params.toString()}`;
  };

  const options = [
    { format: "csv" as const, label: "CSV spreadsheet", hint: "Universal, opens in any tool", icon: Sheet },
    { format: "xlsx" as const, label: "Excel workbook", hint: "Styled sheets with filters", icon: FileSpreadsheet },
    { format: "pdf" as const, label: "PDF report", hint: "Print-ready summary (max 400 rows)", icon: FileText },
  ];

  return (
    <details className="group relative">
      <summary className="inline-flex h-10 cursor-pointer list-none items-center gap-2 whitespace-nowrap rounded-xl border border-sand-300 bg-white px-4 text-sm font-semibold text-brand-950 shadow-soft transition-colors hover:border-brand-300 hover:bg-brand-50 [&::-webkit-details-marker]:hidden">
        <Download className="h-4 w-4" aria-hidden /> {label}
        <ChevronDown className="h-3.5 w-3.5 text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-72 rounded-2xl border border-sand-200 bg-white p-1.5 shadow-lift">
        <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
          Export current results
        </p>
        {options.map((o) => (
          <a
            key={o.format}
            href={hrefFor(o.format)}
            className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-brand-50"
          >
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-700">
              <o.icon className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-[13px] font-bold text-brand-950">{o.label}</span>
              <span className="block text-[11px] text-slate-500">{o.hint}</span>
            </span>
          </a>
        ))}
        <p className="border-t border-sand-200 px-3 pb-1.5 pt-2 text-[11px] leading-snug text-slate-500">
          Exports respect the active filters and are recorded in the audit trail.
        </p>
      </div>
    </details>
  );
}
