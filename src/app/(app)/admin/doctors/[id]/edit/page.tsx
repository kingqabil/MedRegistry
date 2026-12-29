import { notFound } from "next/navigation";
import { Info } from "lucide-react";
import { DoctorProfileForm, type DoctorProfileValues } from "@/components/portal/doctor-profile-form";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { Notice } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { toDateInput } from "@/lib/format";
import { getDoctorDetailForStaff } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit doctor — Registry administration" };

export default async function AdminEditDoctorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["SUPER_ADMIN"]);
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
        eyebrow="Super admin · Edit doctor record"
        title={`Edit ${doctor.fullName}`}
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{doctor.registrationNumber}</span> — as super admin your edits are saved
            directly and the record keeps its current verification status.
          </>
        }
        back={{ href: `/admin/doctors/${doctor.id}`, label: "Back to doctor record" }}
      />
      <Notice tone="info" className="mb-5 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Renewing an expired licence? Update the expiry date here, then upload the renewed certificate on the doctor record page and complete the
          licence check before approving again.
        </span>
      </Notice>
      <div className="max-w-4xl">
        <DoctorProfileForm doctorId={doctor.id} initial={initial} role="SUPER_ADMIN" redirectTo={`/admin/doctors/${doctor.id}`} />
      </div>
    </>
  );
}
