import { notFound } from "next/navigation";
import { Info } from "lucide-react";
import { ClinicForm } from "@/components/clinic/clinic-form";
import { type ClinicDraft } from "@/components/forms/clinic-fields";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { Notice } from "@/components/ui/misc";
import { requirePageUser } from "@/lib/auth";
import { toDateInput } from "@/lib/format";
import { getClinicDetailForStaff } from "@/lib/queries/admin";
import { getActiveDistricts } from "@/lib/queries/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit facility — Registry administration" };

export default async function AdminEditClinicPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const { id } = await params;
  const [clinic, districts] = await Promise.all([getClinicDetailForStaff(id), getActiveDistricts()]);
  if (!clinic) notFound();

  const hours = clinic.operatingHours as { openTime?: string; closeTime?: string; days?: string[]; notes?: string } | null;
  const initialDraft: ClinicDraft = {
    name: clinic.name,
    licenseNumber: clinic.licenseNumber,
    facilityType: clinic.facilityType,
    districtId: clinic.districtId,
    address: clinic.address,
    latitude: String(clinic.latitude),
    longitude: String(clinic.longitude),
    phone: clinic.phone,
    email: clinic.email ?? "",
    description: clinic.description ?? "",
    openTime: hours?.openTime ?? "09:00",
    closeTime: hours?.closeTime ?? "17:00",
    openDays: Array.isArray(hours?.days) && hours!.days!.length > 0 ? hours!.days! : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    operatingNotes: hours?.notes ?? "",
    consultationFeeMin: String(clinic.consultationFeeMin),
    consultationFeeMax: String(clinic.consultationFeeMax),
    licenseIssueDate: toDateInput(clinic.licenseIssueDate),
    licenseExpiryDate: toDateInput(clinic.licenseExpiryDate),
  };

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Edit facility record"
        title={`Edit ${clinic.name}`}
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{clinic.registrationNumber}</span> — as super admin your edits are saved
            directly and the facility keeps its current verification status.
          </>
        }
        back={{ href: `/admin/clinics/${clinic.id}`, label: "Back to facility record" }}
      />
      <Notice tone="info" className="mb-5 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Renewing an expired facility licence? Update the expiry date and details here, then upload the renewed certificate on the facility record
          page and mark the licence check verified before approving again.
        </span>
      </Notice>
      <div className="max-w-4xl">
        <ClinicForm
          mode="edit"
          clinicId={clinic.id}
          initialDraft={initialDraft}
          districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
          redirectAfter={`/admin/clinics/${clinic.id}`}
          cancelHref={`/admin/clinics/${clinic.id}`}
        />
      </div>
    </>
  );
}
