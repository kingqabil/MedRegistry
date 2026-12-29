import { DoctorRegistrationWizard } from "@/components/registration/doctor-registration-wizard";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { requirePageUser } from "@/lib/auth";
import { getActiveDistricts, getVerifiedClinicOptions } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export const metadata = { title: "Register a doctor — Authority" };

export default async function AdminNewDoctorPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const [districts, clinics] = await Promise.all([getActiveDistricts(), getVerifiedClinicOptions()]);

  return (
    <>
      <PageHeader
        eyebrow="Authority workspace"
        title="Register a doctor"
        description="Add a practitioner directly to the registry on their behalf. The new record starts in the verification queue."
        back={{ href: "/admin/doctors", label: "Back to doctors" }}
      />
      <DoctorRegistrationWizard
        mode="staff"
        districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
        verifiedClinics={clinics.map((c) => ({ id: c.id, name: c.name, facilityType: c.facilityType, address: c.address, district: { name: c.district.name } }))}
      />
    </>
  );
}
