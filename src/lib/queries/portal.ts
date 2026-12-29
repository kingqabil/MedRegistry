import { prisma } from "../prisma";

/**
 * Full doctor record for the signed-in doctor's own portal.
 * Returns null when the user has no linked doctor profile.
 */
export async function getDoctorForUser(userId: string) {
  return prisma.doctor.findUnique({
    where: { userId },
    include: {
      user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
      licenseVerifiedBy: { select: { name: true } },
      identityVerifiedBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      photoDocument: { select: { id: true, mimeType: true } },
      qualifications: {
        orderBy: { createdAt: "asc" },
        include: {
          verifiedBy: { select: { name: true } },
          documents: { orderBy: { createdAt: "asc" } },
        },
      },
      documents: {
        where: { qualificationId: null },
        orderBy: { createdAt: "asc" },
        include: { uploadedBy: { select: { name: true } } },
      },
      affiliations: {
        orderBy: { createdAt: "asc" },
        include: {
          clinic: {
            include: {
              district: { select: { id: true, name: true, city: true } },
              _count: { select: { affiliations: true } },
            },
          },
        },
      },
    },
  });
}

export type PortalDoctor = NonNullable<Awaited<ReturnType<typeof getDoctorForUser>>>;

/** Clinics the doctor owns, with the data needed to manage their documents. */
export async function getOwnedClinics(userId: string) {
  return prisma.clinic.findMany({
    where: {
      affiliations: { some: { role: "OWNER", doctor: { userId } } },
    },
    orderBy: { createdAt: "desc" },
    include: {
      district: { select: { id: true, name: true, city: true } },
      documents: { orderBy: { createdAt: "desc" } },
      _count: { select: { affiliations: true } },
    },
  });
}

export type PortalClinic = Awaited<ReturnType<typeof getOwnedClinics>>[number];

/** The latest notifications addressed to this doctor. */
export async function getDoctorNotifications(userId: string, limit = 8) {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { audience: "DOCTOR", recipientId: userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({ where: { audience: "DOCTOR", recipientId: userId, readAt: null } }),
  ]);
  return { notifications, unreadCount };
}
