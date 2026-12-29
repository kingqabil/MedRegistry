import Link from "next/link";
import { ArrowUpRight, GraduationCap, Languages, MapPin } from "lucide-react";
import { VerifiedPill } from "@/components/ui/badges";
import { Avatar } from "@/components/ui/misc";
import { affiliationRoleLabel, cn, formatFeeRange } from "@/lib/format";
import type { PublicDoctorCard as PublicDoctorCardType } from "@/lib/queries/public";

export function DoctorCard({ doctor, className }: { doctor: PublicDoctorCardType; className?: string }) {
  const primary = doctor.affiliations[0];
  const topQualification = doctor.qualifications[0];
  const clinicCount = doctor.affiliations.length;

  return (
    <article
      className={cn(
        "group relative flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift",
        className,
      )}
    >
      <div className="flex items-start gap-4">
        <Avatar
          name={doctor.fullName}
          photoUrl={doctor.hasPhoto ? `/api/doctors/${doctor.id}/photo` : null}
          size="lg"
          className="rounded-2xl"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate font-display text-[21px] font-medium leading-tight text-brand-950">
              <Link href={`/doctors/${doctor.id}`} className="after:absolute after:inset-0 focus:outline-none">
                {doctor.fullName}
              </Link>
            </h3>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-brand-700">{doctor.primarySpecialization}</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <VerifiedPill />
            {doctor.isAcceptingPatients ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden /> Accepting patients
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">Not accepting new patients</span>
            )}
          </div>
        </div>
      </div>

      <dl className="mt-4 space-y-2 text-[13px] text-slate-600">
        {topQualification ? (
          <div className="flex items-start gap-2">
            <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <dd className="leading-snug">
              <span className="font-semibold text-slate-800">{topQualification.title}</span>
              <span className="text-slate-500"> · {topQualification.institution}, {topQualification.graduationYear}</span>
            </dd>
          </div>
        ) : null}
        {primary ? (
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <dd className="leading-snug">
              {clinicCount === 1 ? (
                <>
                  <span className="font-semibold text-slate-800">{primary.clinic.name}</span>
                  <span className="text-slate-500"> · {primary.clinic.district.name}</span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-slate-800">{primary.clinic.name}</span>
                  <span className="text-slate-500"> and {clinicCount - 1} more {clinicCount - 1 === 1 ? "clinic" : "clinics"}</span>
                </>
              )}
            </dd>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <dd className="text-slate-500">No clinic affiliation listed — contact for appointments</dd>
          </div>
        )}
        {doctor.languages.length > 0 ? (
          <div className="flex items-start gap-2">
            <Languages className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <dd>{doctor.languages.join(", ")}</dd>
          </div>
        ) : null}
      </dl>

      <div className="mt-5 flex items-end justify-between gap-3 border-t border-sand-200 pt-4">
        <div className="min-w-0">
          {primary ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Consultation fee</p>
              <p className="text-sm font-bold text-brand-950">{formatFeeRange(primary.clinic.consultationFeeMin, primary.clinic.consultationFeeMax)}</p>
            </>
          ) : (
            <p className="text-xs text-slate-500">Independent practitioner — no clinic listed</p>
          )}
        </div>
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white">
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </span>
      </div>
    </article>
  );
}
