import type { Prisma } from "@prisma/client";
import type { Role } from "@/lib/constants";

/**
 * Safe projection for user management screens and APIs.
 * Never select `passwordHash` or `tokenVersion` in a response payload.
 */
export const adminUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  doctor: {
    select: {
      id: true,
      registrationNumber: true,
      verificationStatus: true,
    },
  },
} satisfies Prisma.UserSelect;

export type AdminUserRecord = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  linkedDoctor: {
    id: string;
    registrationNumber: string;
    verificationStatus: string;
  } | null;
}

export function toAdminUserRow(user: AdminUserRecord): AdminUserRow {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role as Role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    linkedDoctor: user.doctor
      ? {
          id: user.doctor.id,
          registrationNumber: user.doctor.registrationNumber,
          verificationStatus: user.doctor.verificationStatus,
        }
      : null,
  };
}

export const ROLE_ORDER: Record<string, number> = {
  SUPER_ADMIN: 0,
  REGISTRATION_OFFICER: 1,
  DOCTOR: 2,
};

export function sortAdminUsers<T extends { role: string; name: string }>(users: T[]): T[] {
  return [...users].sort((a, b) => {
    const roleDiff = (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9);
    if (roleDiff !== 0) return roleDiff;
    return a.name.localeCompare(b.name);
  });
}
