import { revalidatePath } from "next/cache";

/** Revalidate every surface that can display registry data. */
export function revalidateRegistry() {
  for (const path of [
    "/",
    "/doctors",
    "/clinics",
    "/map",
    "/admin",
    "/admin/verifications",
    "/admin/doctors",
    "/admin/clinics",
    "/admin/audit",
    "/admin/notifications",
    "/officer",
    "/officer/doctors",
    "/officer/clinics",
  ]) {
    revalidatePath(path);
  }
}

export function revalidateDoctorSurfaces(doctorId?: string) {
  revalidateRegistry();
  if (doctorId) {
    revalidatePath(`/doctors/${doctorId}`);
    revalidatePath(`/admin/doctors/${doctorId}`);
    revalidatePath(`/officer/doctors/${doctorId}`);
  }
  revalidatePath("/portal");
}

export function revalidateClinicSurfaces(clinicId?: string) {
  revalidateRegistry();
  if (clinicId) {
    revalidatePath(`/clinics/${clinicId}`);
    revalidatePath(`/admin/clinics/${clinicId}`);
    revalidatePath(`/officer/clinics/${clinicId}`);
  }
}
