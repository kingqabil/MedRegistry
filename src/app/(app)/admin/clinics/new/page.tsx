import { ClinicForm } from "@/components/clinic/clinic-form";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { requirePageUser } from "@/lib/auth";
import { getDoctorChoices } from "@/lib/queries/admin";
import { getActiveDistricts } from "@/lib/queries/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Register a clinic — Registry administration" };

export default async function AdminNewClinicPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const [districts, doctors] = await Promise.all([getActiveDistricts(), getDoctorChoices()]);

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Facility register"
        title="Register a clinic"
        description="Add a hospital, clinic or diagnostic centre to the registry. Upload its facility licence and optionally link a doctor. The facility stays hidden from the public directory until it is approved."
        back={{ href: "/admin/clinics", label: "Back to clinic register" }}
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
          redirectAfter="/admin/clinics"
          cancelHref="/admin/clinics"
        />
      </div>
    </>
  );
}
