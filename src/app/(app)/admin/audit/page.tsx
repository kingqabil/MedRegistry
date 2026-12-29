import { ScrollText, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { FilterField, FilterForm } from "@/components/workspace/filter-form";
import { Panel } from "@/components/workspace/ui";
import { Pagination, buildQuery } from "@/components/public/pagination";
import { EmptyState } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { getAuditLogs } from "@/lib/queries/admin";
import { firstParam, pageParam, type RawSearchParams } from "@/lib/search-params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Audit trail — Registry administration" };

const inputClass =
  "h-10 w-full rounded-xl border border-sand-300 bg-white px-3 text-sm text-brand-950 shadow-soft focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-600/20";

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const sp = await searchParams;

  const filters = {
    q: firstParam(sp, "q"),
    action: firstParam(sp, "action"),
    entityType: firstParam(sp, "entityType"),
    actorId: firstParam(sp, "actorId"),
    from: firstParam(sp, "from"),
    to: firstParam(sp, "to"),
    page: pageParam(sp),
  };

  const result = await getAuditLogs(filters);
  const query: Record<string, string | undefined> = {
    q: filters.q,
    action: filters.action,
    entityType: filters.entityType,
    actorId: filters.actorId,
    from: filters.from,
    to: filters.to,
  };
  const hasFilters = Object.values(query).some(Boolean);

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Governance"
        title="Audit trail"
        description="An append-only record of every verification decision, registry change, PII reveal, export and sign-in. Database triggers reject updates, deletes and truncation — entries can never be altered."
        actions={
          <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3.5 text-xs font-bold text-brand-800">
            <ShieldCheck className="h-4 w-4" aria-hidden /> Tamper-evident log
          </span>
        }
      />

      <Panel bodyClassName="p-4 sm:p-5" className="mb-5">
        <FilterForm>
          <FilterField label="Search" htmlFor="audit-q" className="min-w-[15rem] flex-[2]">
            <input id="audit-q" name="q" type="search" defaultValue={filters.q ?? ""} placeholder="Summary, actor, entity id, action…" className={inputClass} />
          </FilterField>
          <FilterField label="Action" htmlFor="audit-action">
            <select id="audit-action" name="action" defaultValue={filters.action ?? ""} className={inputClass}>
              <option value="">All actions</option>
              {result.actions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="Entity" htmlFor="audit-entity">
            <select id="audit-entity" name="entityType" defaultValue={filters.entityType ?? ""} className={inputClass}>
              <option value="">All entities</option>
              {result.entityTypes.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </FilterField>
          <FilterField label="From" htmlFor="audit-from" className="min-w-[9rem] flex-none">
            <input id="audit-from" name="from" type="date" defaultValue={filters.from ?? ""} className={inputClass} />
          </FilterField>
          <FilterField label="To" htmlFor="audit-to" className="min-w-[9rem] flex-none">
            <input id="audit-to" name="to" type="date" defaultValue={filters.to ?? ""} className={inputClass} />
          </FilterField>
          {filters.actorId ? <input type="hidden" name="actorId" value={filters.actorId} /> : null}
        </FilterForm>
      </Panel>

      <Panel
        bodyClassName="p-0"
        title={
          <span className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-brand-600" aria-hidden /> {result.total.toLocaleString("en-GB")} {result.total === 1 ? "entry" : "entries"}
          </span>
        }
        description={
          hasFilters
            ? `Filtered view · page ${result.page} of ${result.totalPages} · 25 entries per page.`
            : `Newest activity first · page ${result.page} of ${result.totalPages} · 25 entries per page.`
        }
      >
        {result.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ScrollText className="h-5 w-5" aria-hidden />}
              title="No audit entries match these filters"
              description="Try a wider date range, a different action/entity type, or clear the search filters."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sand-200 bg-sand-50/70 text-[11px] font-bold uppercase tracking-[0.09em] text-slate-500">
                  <th scope="col" className="px-5 py-3">When</th>
                  <th scope="col" className="px-4 py-3">Action</th>
                  <th scope="col" className="px-4 py-3">Entity</th>
                  <th scope="col" className="px-4 py-3">Actor</th>
                  <th scope="col" className="px-4 py-3">Summary</th>
                  <th scope="col" className="px-5 py-3">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sand-200">
                {result.items.map((entry) => {
                  const metadata =
                    entry.metadata && typeof entry.metadata === "object" && Object.keys(entry.metadata as Record<string, unknown>).length > 0
                      ? (entry.metadata as Record<string, unknown>)
                      : null;
                  return (
                    <tr key={entry.id} className="align-top">
                      <td className="whitespace-nowrap px-5 py-3.5">
                        <time dateTime={entry.createdAt.toISOString()} className="text-xs font-semibold text-slate-700">
                          {formatDateTime(entry.createdAt)}
                        </time>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">{entry.id.slice(-8)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-block rounded-md bg-brand-50 px-2 py-0.5 font-mono text-[11px] font-bold text-brand-800">{entry.action}</span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        <span className="font-semibold text-brand-950">{entry.entityType}</span>
                        {entry.entityId ? <p className="mt-0.5 max-w-[10rem] truncate font-mono text-[10px] text-slate-400">{entry.entityId}</p> : null}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700">
                        <span className="font-semibold">{entry.actorName ?? "System"}</span>
                        {entry.actorRole ? <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{entry.actorRole.replace(/_/g, " ")}</p> : null}
                      </td>
                      <td className="max-w-[22rem] px-4 py-3.5">
                        <p className="text-[13px] leading-snug text-slate-700">{entry.summary}</p>
                        {metadata ? (
                          <details className="mt-1.5">
                            <summary className="cursor-pointer text-[11px] font-semibold text-brand-700 hover:underline">Metadata</summary>
                            <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-sand-50 p-2 font-mono text-[10px] leading-relaxed text-slate-600">
                              {JSON.stringify(metadata, null, 2)}
                            </pre>
                          </details>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5 text-[11px] text-slate-500">
                        <p className="font-mono">{entry.ipAddress ?? "—"}</p>
                        {entry.userAgent ? (
                          <p className="mt-0.5 max-w-[11rem] truncate" title={entry.userAgent}>
                            {entry.userAgent}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {result.totalPages > 1 ? (
          <div className="border-t border-sand-200 px-5 pb-5">
            <Pagination basePath="/admin/audit" page={result.page} totalPages={result.totalPages} params={query} />
          </div>
        ) : null}
      </Panel>

      <p className="mt-4 text-center text-[11px] text-slate-400">
        Audit entries are written inside the same database transaction as the change they describe. There are {result.items.length} rows on this page
        {hasFilters ? ` matching the current filters (${buildQuery(query) ? "filtered" : "unfiltered"})` : ""}.
      </p>
    </>
  );
}
