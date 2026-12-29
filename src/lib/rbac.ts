import { ApiError } from "./api";
import { getCurrentUser, type SafeUser } from "./auth";
import type { Role } from "./constants";

export const STAFF_ROLES: Role[] = ["SUPER_ADMIN", "REGISTRATION_OFFICER"];

export async function requireUser(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "You need to sign in to continue.", "UNAUTHENTICATED");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<SafeUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) {
    throw new ApiError(403, "You do not have permission to perform this action.", "FORBIDDEN");
  }
  return user;
}

export function isAdmin(user: Pick<SafeUser, "role"> | null | undefined) {
  return user?.role === "SUPER_ADMIN";
}

export function isStaff(user: Pick<SafeUser, "role"> | null | undefined) {
  return user?.role === "SUPER_ADMIN" || user?.role === "REGISTRATION_OFFICER";
}

export function assertAdmin(user: Pick<SafeUser, "role">) {
  if (user.role !== "SUPER_ADMIN") {
    throw new ApiError(403, "Only the Regional Health Authority can perform this action.", "FORBIDDEN");
  }
}
