import { notFound } from "next/navigation";
import { Info } from "lucide-react";
import { DoctorProfileForm, type DoctorProfileValues } from "@/components/portal/doctor-profile-form";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { Notice } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { toDateInput } from "@/lib/format";
import { getDoctorDetailForStaff } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit doctor — Registration desk" };

export default async function OfficerEditDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["REGISTRATION_OFFICER"]);
  const { id } = await params;
  const doctor = await getDoctorDetailForStaff(id);
  if (!doctor) notFound();

  const initial: DoctorProfileValues = {
    fullName: doctor.fullName,
    gender: doctor.gender,
    dateOfBirth: toDateInput(doctor.dateOfBirth),
    phone: doctor.phone,
    email: doctor.email ?? "",
    primarySpecialization: doctor.primarySpecialization,
    subSpecialties: doctor.subSpecialties,
    biography: doctor.biography ?? "",
    languages: doctor.languages,
    yearsOfExperience: doctor.yearsOfExperience,
    licenseNumber: doctor.licenseNumber,
    licenseIssueDate: toDateInput(doctor.licenseIssueDate),
    licenseExpiryDate: toDateInput(doctor.licenseExpiryDate),
    isAcceptingPatients: doctor.isAcceptingPatients,
  };

  return (
    <>
      <PageHeader
        eyebrow="Registration desk · Edit doctor record"
        title={`Edit ${doctor.fullName}`}
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{doctor.registrationNumber}</span> — save your corrections and they will be
            queued for the administrator&apos;s verification.
          </>
        }
        back={{ href: `/officer/doctors/${doctor.id}`, label: "Back to doctor record" }}
      />
      <Notice tone="info" className="mb-5 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Saved changes move this record to <span className="font-semibold">Pending review</span> and hide a verified profile from the public
          directory until the administrator approves it again. Photo uploads and the availability toggle do not reset verification.
        </span>
      </Notice>
      <div className="max-w-4xl">
        <DoctorProfileForm doctorId={doctor.id} initial={initial} role="REGISTRATION_OFFICER" redirectTo={`/officer/doctors/${doctor.id}`} />
      </div>
    </>
  );
}
