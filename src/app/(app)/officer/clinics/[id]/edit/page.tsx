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
export const metadata = { title: "Edit facility — Registration desk" };

export default async function OfficerEditClinicPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["REGISTRATION_OFFICER"]);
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
        eyebrow="Registration desk · Edit facility record"
        title={`Edit ${clinic.name}`}
        description={
          <>
            <span className="font-mono font-semibold text-brand-900">{clinic.registrationNumber}</span> — save your corrections and they will be
            queued for the administrator&apos;s verification.
          </>
        }
        back={{ href: `/officer/clinics/${clinic.id}`, label: "Back to facility record" }}
      />
      <Notice tone="info" className="mb-5 flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Saved changes move this facility to <span className="font-semibold">Pending review</span> and hide a verified facility from the public
          directory until the administrator approves it again.
        </span>
      </Notice>
      <div className="max-w-4xl">
        <ClinicForm
          mode="edit"
          clinicId={clinic.id}
          initialDraft={initialDraft}
          districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
          redirectAfter={`/officer/clinics/${clinic.id}`}
          cancelHref={`/officer/clinics/${clinic.id}`}
        />
      </div>
    </>
  );
}
