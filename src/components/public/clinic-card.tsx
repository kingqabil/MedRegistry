import Link from "next/link";
import { ArrowUpRight, Clock, MapPin, Stethoscope } from "lucide-react";
import { Avatar } from "@/components/ui/misc";
import { facilityLabel, formatFeeRange, formatOperatingHours } from "@/lib/format";

export interface ClinicCardData {
  id: string;
  name: string;
  facilityType: string;
  address: string;
  phone: string;
  description: string | null;
  operatingHours: unknown;
  consultationFeeMin: number;
  consultationFeeMax: number;
  district: { id: string; name: string; slug: string; city: string };
  doctors: Array<{ id: string; fullName: string; primarySpecialization: string; hasPhoto: boolean }>;
}

export function ClinicCard({ clinic }: { clinic: ClinicCardData }) {
  const doctorCount = clinic.doctors.length;
  return (
    <article className="group relative flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700">
            {facilityLabel(clinic.facilityType)}
          </span>
          <h3 className="mt-2.5 font-display text-[22px] font-medium leading-tight text-brand-950">
            <Link href={`/clinics/${clinic.id}`} className="after:absolute after:inset-0 focus:outline-none">
              {clinic.name}
            </Link>
          </h3>
        </div>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 transition-colors group-hover:bg-brand-700 group-hover:text-white">
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </span>
      </div>

      <dl className="mt-4 space-y-2 text-[13px] text-slate-600">
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <dd className="leading-snug">
            <span className="font-semibold text-slate-800">{clinic.district.name}</span>
            <span className="text-slate-500"> · {clinic.address}</span>
          </dd>
        </div>
        <div className="flex items-start gap-2">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <dd>{formatOperatingHours(clinic.operatingHours)}</dd>
        </div>
        <div className="flex items-start gap-2">
          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <dd className="leading-snug">
            {doctorCount === 0 ? (
              <span className="text-slate-500">Doctors not listed</span>
            ) : (
              <>
                <span className="font-semibold text-slate-800">
                  {clinic.doctors
                    .slice(0, 2)
                    .map((d) => d.fullName)
                    .join(", ")}
                </span>
                {doctorCount > 2 ? <span className="text-slate-500"> +{doctorCount - 2} more</span> : null}
              </>
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex items-center gap-1.5">
        {clinic.doctors.slice(0, 5).map((d) => (
          <Avatar key={d.id} name={d.fullName} photoUrl={d.hasPhoto ? `/api/doctors/${d.id}/photo` : null} size="xs" className="rounded-xl ring-2 ring-white" />
        ))}
        {doctorCount > 5 ? (
          <span className="ml-1 text-xs font-semibold text-slate-500">+{doctorCount - 5}</span>
        ) : null}
      </div>

      <div className="mt-5 flex items-end justify-between gap-3 border-t border-sand-200 pt-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Consultation fee</p>
          <p className="text-sm font-bold text-brand-950">{formatFeeRange(clinic.consultationFeeMin, clinic.consultationFeeMax)}</p>
        </div>
        <p className="text-xs font-semibold text-brand-700">
          {doctorCount === 0 ? "No doctors listed" : `${doctorCount} doctor${doctorCount === 1 ? "" : "s"}`}
        </p>
      </div>
    </article>
  );
}
