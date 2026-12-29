import { DoctorRegistrationWizard } from "@/components/registration/doctor-registration-wizard";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { requirePageUser } from "@/lib/auth";
import { getActiveDistricts, getVerifiedClinicOptions } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export const metadata = { title: "Register a doctor — Registration desk" };

export default async function OfficerNewDoctorPage() {
  await requirePageUser(["REGISTRATION_OFFICER"]);
  const [districts, clinics] = await Promise.all([getActiveDistricts(), getVerifiedClinicOptions()]);

  return (
    <>
      <PageHeader
        eyebrow="Registration desk"
        title="Register a doctor"
        description="Create a complete doctor record on behalf of a practitioner. The record enters the Authority's verification queue as soon as it is submitted."
        back={{ href: "/officer/doctors", label: "Back to doctor register" }}
      />
      <DoctorRegistrationWizard
        mode="staff"
        districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
        verifiedClinics={clinics.map((c) => ({ id: c.id, name: c.name, facilityType: c.facilityType, address: c.address, district: { name: c.district.name } }))}
      />
    </>
  );
}
