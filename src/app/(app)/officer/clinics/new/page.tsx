import { ClinicForm } from "@/components/clinic/clinic-form";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { requirePageUser } from "@/lib/auth";
import { getDoctorChoices } from "@/lib/queries/admin";
import { getActiveDistricts } from "@/lib/queries/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Register a clinic — Registration desk" };

export default async function OfficerNewClinicPage() {
  await requirePageUser(["REGISTRATION_OFFICER"]);
  const [districts, doctors] = await Promise.all([getActiveDistricts(), getDoctorChoices()]);

  return (
    <>
      <PageHeader
        eyebrow="Registration desk · Facility register"
        title="Register a clinic"
        description="Add a hospital, clinic or diagnostic centre to the registry on behalf of its operator. Upload the facility licence and optionally link a doctor. The facility enters the verification queue as soon as it is saved."
        back={{ href: "/officer/clinics", label: "Back to clinic register" }}
      />
      <div className="max-w-4xl">
        <ClinicForm
          mode="create"
          districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
          doctorOptions={doctors.map((d) => ({
            id: d.id,
            fullName: d.fullName,
            registrationNumber: d.registrationNumber,
            primarySpecialization: d.primarySpecialization,
          }))}
          redirectAfter="/officer/clinics"
          cancelHref="/officer/clinics"
        />
      </div>
    </>
  );
}
