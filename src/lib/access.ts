import type { Prisma } from "@prisma/client";
import type { SafeUser } from "./auth";

/**
 * Centralized authorization helpers for record-level access. API routes call
 * these in addition to route-level RBAC so that a doctor can never read or
 * mutate another doctor's data by guessing IDs.
 */

export function isAdmin(user: Pick<SafeUser, "role">) {
  return user.role === "SUPER_ADMIN";
}

export function isStaff(user: Pick<SafeUser, "role">) {
  return user.role === "SUPER_ADMIN" || user.role === "REGISTRATION_OFFICER";
}

export const doctorOwnerSelect = {
  userId: true,
  user: { select: { email: true } },
} satisfies Prisma.DoctorSelect;

export function canAccessDoctor(
  user: SafeUser,
  doctor: { userId?: string | null },
): boolean {
  if (isStaff(user)) return true;
  return user.role === "DOCTOR" && doctor.userId === user.id;
}

export function canEditDoctor(user: SafeUser, doctor: { userId?: string | null }) {
  return canAccessDoctor(user, doctor);
}

export function canAccessClinic(
  user: SafeUser,
  clinic: { affiliations?: Array<{ role: string; isActive?: boolean; doctor?: { userId?: string | null } | null }> },
): boolean {
  if (isStaff(user)) return true;
  if (user.role !== "DOCTOR") return false;
  return (clinic.affiliations ?? []).some((a) => a.doctor?.userId === user.id);
}

export function canManageClinic(
  user: SafeUser,
  clinic: { affiliations?: Array<{ role: string; isActive?: boolean; doctor?: { userId?: string | null } | null }> },
): boolean {
  if (isStaff(user)) return true;
  if (user.role !== "DOCTOR") return false;
  return (clinic.affiliations ?? []).some((a) => a.role === "OWNER" && a.doctor?.userId === user.id);
}

/** Prisma include/select fragment for ownership checks on clinics. */
export const clinicAccessInclude = {
  affiliations: {
    select: {
      role: true,
      isActive: true,
      doctor: { select: { userId: true } },
    },
  },
} satisfies Prisma.ClinicInclude;

/** Include fragment to determine document access. */
export const documentAccessInclude = {
  doctor: { select: { userId: true } },
  qualification: { select: { doctor: { select: { userId: true } } } },
  clinic: {
    select: {
      affiliations: {
        select: {
          role: true,
          doctor: { select: { userId: true } },
        },
      },
    },
  },
} satisfies Prisma.DocumentInclude;

type DocumentWithAccess = Prisma.DocumentGetPayload<{ include: typeof documentAccessInclude }>;

export function canAccessDocument(user: SafeUser, document: DocumentWithAccess): boolean {
  if (isStaff(user)) return true;
  if (user.role !== "DOCTOR") return false;
  if (document.doctor?.userId === user.id) return true;
  if (document.qualification?.doctor.userId === user.id) return true;
  if (document.clinic?.affiliations.some((a) => a.doctor.userId === user.id)) return true;
  return false;
}
