import { Eye, FileText, GraduationCap, Info, Lock } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { AddQualificationForm } from "@/components/portal/portal-widgets";
import { QualificationBadge } from "@/components/ui/badges";
import { EmptyState, Notice } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { formatDate, formatFileSize } from "@/lib/format";
import { getDoctorForUser } from "@/lib/queries/portal";

export const dynamic = "force-dynamic";
export const metadata = { title: "Qualifications — Doctor portal" };

export default async function PortalQualificationsPage() {
  const user = await requirePageUser(["DOCTOR"]);
  const doctor = await getDoctorForUser(user.id);

  if (!doctor) {
    return (
      <>
        <PageHeader eyebrow="Doctor portal" title="Qualifications" back={{ href: "/portal", label: "Back to overview" }} />
        <EmptyState
          icon={<GraduationCap className="h-5 w-5" aria-hidden />}
          title="No doctor profile linked"
          description="Your login is not linked to a doctor record yet."
        />
      </>
    );
  }

  const suspended = doctor.verificationStatus === "SUSPENDED";
  const verifiedCount = doctor.qualifications.filter((q) => q.status === "VERIFIED").length;

  return (
    <>
      <PageHeader
        eyebrow="Doctor portal"
        title="Qualifications"
        description="Degrees, fellowships and certifications on file. Each qualification is reviewed by the Authority along with its certificate document."
        back={{ href: "/portal", label: "Back to overview" }}
        actions={!suspended ? <AddQualificationForm doctorId={doctor.id} /> : undefined}
      />

      <Notice tone="info" className="mb-5 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          At least <span className="font-semibold">one verified qualification</span> is required before your record can be approved for the
          public directory. New or updated qualifications always start as <span className="font-semibold">Pending review</span>.
        </span>
      </Notice>

      {suspended ? (
        <Notice tone="danger" className="mb-5 flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Your record is suspended, so new qualifications cannot be added until the Authority reopens it.</span>
        </Notice>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
        <span className="rounded-full border border-sand-200 bg-white px-3 py-1.5">{doctor.qualifications.length} on file</span>
        <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-brand-800">{verifiedCount} verified</span>
        {doctor.qualifications.length - verifiedCount > 0 ? (
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-700">
            {doctor.qualifications.length - verifiedCount} awaiting review or rejected
          </span>
        ) : null}
      </div>

      {doctor.qualifications.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-5 w-5" aria-hidden />}
          title="No qualifications recorded yet"
          description="Add your primary medical degree first, then any postgraduate fellowships or certifications. Upload the certificate for each one."
        />
      ) : (
        <ol className="space-y-4">
          {doctor.qualifications.map((q) => (
            <li key={q.id} className="rounded-2xl border border-sand-200 bg-white p-5 shadow-soft sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <GraduationCap className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-xl leading-snug text-brand-950">{q.title}</h2>
                    <p className="mt-0.5 text-sm text-slate-600">
                      {q.institution}
                      <span className="text-slate-400"> · </span>
                      {q.country}
                      <span className="text-slate-400"> · </span>
                      Graduated {q.graduationYear}
                    </p>
                  </div>
                </div>
                <QualificationBadge status={q.status} />
              </div>

              {q.status === "REJECTED" && q.reviewNote ? (
                <div className="mt-4 rounded-xl border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-800">
                  <p className="font-semibold">Reviewer note</p>
                  <p className="mt-0.5 leading-relaxed">{q.reviewNote}</p>
                </div>
              ) : null}

              {q.status === "VERIFIED" ? (
                <p className="mt-3 text-xs text-slate-500">
                  Verified {formatDate(q.verifiedAt)}
                  {q.verifiedBy?.name ? ` by ${q.verifiedBy.name}` : ""}.
                </p>
              ) : q.status === "PENDING" ? (
                <p className="mt-3 text-xs text-slate-500">Submitted {formatDate(q.createdAt)} — awaiting review by the Authority.</p>
              ) : null}

              {q.documents.length > 0 ? (
                <ul className="mt-4 divide-y divide-sand-200 overflow-hidden rounded-xl border border-sand-200">
                  {q.documents.map((doc) => (
                    <li key={doc.id} className="flex flex-wrap items-center gap-3 bg-sand-50/50 px-4 py-2.5">
                      <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold text-brand-950">{doc.title}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {doc.originalName} · {formatFileSize(doc.sizeBytes)} · uploaded {formatDate(doc.createdAt)}
                        </span>
                      </span>
                      <a
                        href={`/api/documents/${doc.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-brand-800 hover:border-brand-300 hover:bg-brand-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden /> View certificate
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-slate-500">No certificate document is attached to this qualification.</p>
              )}
            </li>
          ))}
        </ol>
      )}

      {!suspended && doctor.qualifications.length > 0 ? (
        <div className="mt-6 flex justify-end">
          <AddQualificationForm doctorId={doctor.id} />
        </div>
      ) : null}
    </>
  );
}
