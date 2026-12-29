import { Prisma } from "@prisma/client";
import {
  FACILITY_TYPES,
  VERIFICATION_STATUSES,
  type FacilityType,
  type VerificationStatus,
} from "../constants";
import { prisma } from "../prisma";

// ─── Filter builders ─────────────────────────────────────────────────────────

export interface StaffDoctorFilters {
  q?: string;
  status?: string;
  specialty?: string;
  district?: string;
  clinic?: string;
  page?: number;
  pageSize?: number;
}

export interface StaffClinicFilters {
  q?: string;
  status?: string;
  type?: string;
  district?: string;
  page?: number;
  pageSize?: number;
}

export function normalizeStatus(value: string | undefined | null): VerificationStatus | undefined {
  return value && (VERIFICATION_STATUSES as readonly string[]).includes(value)
    ? (value as VerificationStatus)
    : undefined;
}

export function normalizeFacilityType(value: string | undefined | null): FacilityType | undefined {
  return value && (FACILITY_TYPES as readonly string[]).includes(value) ? (value as FacilityType) : undefined;
}

export function buildStaffDoctorWhere(filters: StaffDoctorFilters): Prisma.DoctorWhereInput {
  const and: Prisma.DoctorWhereInput[] = [];
  const q = filters.q?.trim();
  if (q) {
    and.push({
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { registrationNumber: { contains: q, mode: "insensitive" } },
        { licenseNumber: { contains: q, mode: "insensitive" } },
        { primarySpecialization: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  const status = normalizeStatus(filters.status);
  if (status) and.push({ verificationStatus: status });
  if (filters.specialty) {
    and.push({ OR: [{ primarySpecialization: filters.specialty }, { subSpecialties: { has: filters.specialty } }] });
  }
  if (filters.district) {
    and.push({
      affiliations: {
        some: { clinic: { district: { OR: [{ id: filters.district }, { slug: filters.district }] } } },
      },
    });
  }
  if (filters.clinic?.trim()) {
    and.push({
      affiliations: { some: { clinic: { name: { contains: filters.clinic.trim(), mode: "insensitive" } } } },
    });
  }
  return and.length > 0 ? { AND: and } : {};
}

export function buildStaffClinicWhere(filters: StaffClinicFilters): Prisma.ClinicWhereInput {
  const and: Prisma.ClinicWhereInput[] = [];
  const q = filters.q?.trim();
  if (q) {
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { registrationNumber: { contains: q, mode: "insensitive" } },
        { licenseNumber: { contains: q, mode: "insensitive" } },
        { address: { contains: q, mode: "insensitive" } },
        { district: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  const status = normalizeStatus(filters.status);
  if (status) and.push({ verificationStatus: status });
  const type = normalizeFacilityType(filters.type);
  if (type) and.push({ facilityType: type });
  if (filters.district) {
    and.push({ district: { OR: [{ id: filters.district }, { slug: filters.district }] } });
  }
  return and.length > 0 ? { AND: and } : {};
}

// ─── Staff list queries ──────────────────────────────────────────────────────

const staffDoctorListSelect = {
  id: true,
  registrationNumber: true,
  fullName: true,
  primarySpecialization: true,
  licenseNumber: true,
  licenseExpiryDate: true,
  verificationStatus: true,
  statusReason: true,
  email: true,
  phone: true,
  createdAt: true,
  submittedAt: true,
  photoDocumentId: true,
  licenseVerifiedAt: true,
  identityVerifiedAt: true,
  user: { select: { email: true, isActive: true } },
  _count: { select: { qualifications: true, affiliations: true } },
  affiliations: {
    where: { isActive: true },
    take: 3,
    orderBy: { createdAt: "asc" },
    select: { clinic: { select: { name: true, district: { select: { name: true } } } } },
  },
  qualifications: {
    where: { status: "VERIFIED" },
    select: { id: true },
  },
} satisfies Prisma.DoctorSelect;

export async function getStaffDoctors(filters: StaffDoctorFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 12));
  const where = buildStaffDoctorWhere(filters);

  const [total, rows] = await prisma.$transaction([
    prisma.doctor.count({ where }),
    prisma.doctor.findMany({
      where,
      select: staffDoctorListSelect,
      orderBy: [{ submittedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

const staffClinicListSelect = {
  id: true,
  registrationNumber: true,
  name: true,
  licenseNumber: true,
  facilityType: true,
  address: true,
  phone: true,
  verificationStatus: true,
  statusReason: true,
  licenseExpiryDate: true,
  consultationFeeMin: true,
  consultationFeeMax: true,
  submittedAt: true,
  createdAt: true,
  licenseVerifiedAt: true,
  district: { select: { id: true, name: true, slug: true } },
  _count: { select: { affiliations: true } },
} satisfies Prisma.ClinicSelect;

export async function getStaffClinics(filters: StaffClinicFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 12));
  const where = buildStaffClinicWhere(filters);

  const [total, rows] = await prisma.$transaction([
    prisma.clinic.count({ where }),
    prisma.clinic.findMany({
      where,
      select: staffClinicListSelect,
      orderBy: [{ submittedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

// ─── Staff detail queries ────────────────────────────────────────────────────

export async function getDoctorDetailForStaff(id: string) {
  return prisma.doctor.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, isActive: true, lastLoginAt: true } },
      licenseVerifiedBy: { select: { name: true } },
      identityVerifiedBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      createdBy: { select: { name: true } },
      photoDocument: { select: { id: true, mimeType: true, storageKey: true } },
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
              district: { select: { id: true, name: true } },
              _count: { select: { affiliations: true } },
            },
          },
        },
      },
    },
  });
}

export type DoctorDetail = NonNullable<Awaited<ReturnType<typeof getDoctorDetailForStaff>>>;

export async function getClinicDetailForStaff(id: string) {
  return prisma.clinic.findUnique({
    where: { id },
    include: {
      district: true,
      licenseVerifiedBy: { select: { name: true } },
      reviewedBy: { select: { name: true } },
      createdBy: { select: { name: true } },
      documents: { orderBy: { createdAt: "asc" }, include: { uploadedBy: { select: { name: true } } } },
      affiliations: {
        orderBy: { createdAt: "asc" },
        include: {
          doctor: {
            select: {
              id: true,
              fullName: true,
              registrationNumber: true,
              primarySpecialization: true,
              verificationStatus: true,
              photoDocumentId: true,
              licenseExpiryDate: true,
              user: { select: { email: true } },
            },
          },
        },
      },
    },
  });
}

export type ClinicDetail = NonNullable<Awaited<ReturnType<typeof getClinicDetailForStaff>>>;

/** Lightweight doctor list for "link a doctor to this clinic" pickers. */
export async function getDoctorChoices() {
  return prisma.doctor.findMany({
    orderBy: { fullName: "asc" },
    take: 500,
    select: {
      id: true,
      fullName: true,
      registrationNumber: true,
      primarySpecialization: true,
      verificationStatus: true,
    },
  });
}

// ─── Verification queue ──────────────────────────────────────────────────────

export async function getVerificationQueue() {
  const [doctors, clinics] = await Promise.all([
    prisma.doctor.findMany({
      where: { verificationStatus: "PENDING" },
      orderBy: { submittedAt: "asc" },
      select: {
        id: true,
        registrationNumber: true,
        fullName: true,
        primarySpecialization: true,
        submittedAt: true,
        licenseExpiryDate: true,
        licenseVerifiedAt: true,
        identityVerifiedAt: true,
        photoDocumentId: true,
        _count: { select: { qualifications: true, affiliations: true } },
        qualifications: { where: { status: "VERIFIED" }, select: { id: true } },
      },
    }),
    prisma.clinic.findMany({
      where: { verificationStatus: "PENDING" },
      orderBy: { submittedAt: "asc" },
      select: {
        id: true,
        registrationNumber: true,
        name: true,
        facilityType: true,
        licenseNumber: true,
        licenseExpiryDate: true,
        submittedAt: true,
        licenseVerifiedAt: true,
        district: { select: { name: true } },
        _count: { select: { affiliations: true } },
      },
    }),
  ]);
  return { doctors, clinics };
}

export async function getPendingCounts() {
  const [doctors, clinics] = await Promise.all([
    prisma.doctor.count({ where: { verificationStatus: "PENDING" } }),
    prisma.clinic.count({ where: { verificationStatus: "PENDING" } }),
  ]);
  return { doctors, clinics, total: doctors + clinics };
}

// ─── Notifications ───────────────────────────────────────────────────────────

export async function getAdminNotifications(limit = 40) {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { audience: "ADMINS" },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({ where: { audience: "ADMINS", readAt: null } }),
  ]);
  return { notifications, unreadCount };
}

export async function getUnreadAdminCount() {
  return prisma.notification.count({ where: { audience: "ADMINS", readAt: null } });
}

// ─── Expiring licences ───────────────────────────────────────────────────────

const DAY_MS = 86_400_000;

export async function getExpiringLicences() {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 30 * DAY_MS);
  const soon = { gte: now, lte: cutoff };

  const [doctors, clinics] = await Promise.all([
    prisma.doctor.findMany({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: soon },
      orderBy: { licenseExpiryDate: "asc" },
      select: {
        id: true,
        fullName: true,
        registrationNumber: true,
        licenseNumber: true,
        licenseExpiryDate: true,
        verificationStatus: true,
        primarySpecialization: true,
      },
    }),
    prisma.clinic.findMany({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: soon },
      orderBy: { licenseExpiryDate: "asc" },
      select: {
        id: true,
        name: true,
        registrationNumber: true,
        licenseNumber: true,
        licenseExpiryDate: true,
        verificationStatus: true,
        district: { select: { name: true } },
      },
    }),
  ]);
  return { doctors, clinics, cutoff };
}

// ─── Dashboard analytics ─────────────────────────────────────────────────────

export interface MonthlyPoint {
  key: string;
  label: string;
  doctors: number;
  clinics: number;
}

export async function getAdminMetrics() {
  const now = new Date();
  const cutoff = new Date(now.getTime() + 30 * DAY_MS);
  const monthStarts: Date[] = [];
  for (let i = 5; i >= 0; i -= 1) {
    monthStarts.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)));
  }
  const rangeStart = monthStarts[0];

  const [
    doctorStatusGroups,
    clinicStatusGroups,
    specialtyGroups,
    districts,
    unaffiliatedDoctorCount,
    doctorsExpiringSoon,
    clinicsExpiringSoon,
    expiringDoctors,
    expiringClinics,
    recentAudit,
    pendingDoctors,
    pendingClinics,
    doctorsForTrend,
    clinicsForTrend,
    totalQualifications,
    verifiedQualifications,
    unreadNotifications,
  ] = await Promise.all([
    prisma.doctor.groupBy({ by: ["verificationStatus"], _count: { _all: true } }),
    prisma.clinic.groupBy({ by: ["verificationStatus"], _count: { _all: true } }),
    prisma.doctor.groupBy({
      by: ["primarySpecialization"],
      _count: { _all: true },
      orderBy: { _count: { primarySpecialization: "desc" } },
    }),
    prisma.district.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        clinics: {
          select: {
            affiliations: {
              where: { isActive: true, doctor: { verificationStatus: { not: "REJECTED" } } },
              select: { doctorId: true },
            },
          },
        },
      },
    }),
    prisma.doctor.count({
      where: { verificationStatus: { not: "REJECTED" }, affiliations: { none: { isActive: true } } },
    }),
    prisma.doctor.count({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: { gte: now, lte: cutoff } },
    }),
    prisma.clinic.count({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: { gte: now, lte: cutoff } },
    }),
    prisma.doctor.findMany({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: { gte: now, lte: cutoff } },
      orderBy: { licenseExpiryDate: "asc" },
      take: 4,
      select: { id: true, fullName: true, licenseExpiryDate: true, registrationNumber: true, licenseNumber: true },
    }),
    prisma.clinic.findMany({
      where: { verificationStatus: { in: ["VERIFIED", "PENDING"] }, licenseExpiryDate: { gte: now, lte: cutoff } },
      orderBy: { licenseExpiryDate: "asc" },
      take: 4,
      select: { id: true, name: true, licenseExpiryDate: true, registrationNumber: true, licenseNumber: true },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 7,
      select: {
        id: true,
        action: true,
        summary: true,
        actorName: true,
        createdAt: true,
        entityType: true,
        entityId: true,
      },
    }),
    prisma.doctor.findMany({
      where: { verificationStatus: "PENDING" },
      orderBy: { submittedAt: "asc" },
      take: 5,
      select: {
        id: true,
        fullName: true,
        primarySpecialization: true,
        registrationNumber: true,
        submittedAt: true,
        photoDocumentId: true,
        _count: { select: { qualifications: true } },
      },
    }),
    prisma.clinic.findMany({
      where: { verificationStatus: "PENDING" },
      orderBy: { submittedAt: "asc" },
      take: 5,
      select: {
        id: true,
        name: true,
        facilityType: true,
        registrationNumber: true,
        submittedAt: true,
        district: { select: { name: true } },
      },
    }),
    prisma.doctor.findMany({ where: { createdAt: { gte: rangeStart } }, select: { createdAt: true } }),
    prisma.clinic.findMany({ where: { createdAt: { gte: rangeStart } }, select: { createdAt: true } }),
    prisma.qualification.count(),
    prisma.qualification.count({ where: { status: "VERIFIED" } }),
    prisma.notification.count({ where: { audience: "ADMINS", readAt: null } }),
  ]);

  const doctorCounts: Record<VerificationStatus, number> = {
    PENDING: 0,
    VERIFIED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
    EXPIRED: 0,
  };
  for (const g of doctorStatusGroups) doctorCounts[g.verificationStatus] = g._count._all;

  const clinicCounts: Record<VerificationStatus, number> = {
    PENDING: 0,
    VERIFIED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
    EXPIRED: 0,
  };
  for (const g of clinicStatusGroups) clinicCounts[g.verificationStatus] = g._count._all;

  const totalDoctors = Object.values(doctorCounts).reduce((a, b) => a + b, 0);
  const totalClinics = Object.values(clinicCounts).reduce((a, b) => a + b, 0);

  // Doctor distribution across districts (unique doctors with an active affiliation in the district)
  const byDistrict = districts.map((district) => {
    const doctorIds = new Set<string>();
    for (const clinic of district.clinics) {
      for (const a of clinic.affiliations) doctorIds.add(a.doctorId);
    }
    return { id: district.id, name: district.name, count: doctorIds.size };
  });

  // Specialty breakdown (top 7 + other)
  const sortedSpecialties = specialtyGroups.map((g) => ({
    name: g.primarySpecialization,
    count: g._count._all,
  }));
  const topSpecialties = sortedSpecialties.slice(0, 7);
  const otherSpecialtyCount = sortedSpecialties.slice(7).reduce((sum, s) => sum + s.count, 0);
  const bySpecialty =
    otherSpecialtyCount > 0
      ? [...topSpecialties, { name: "Other specialties", count: otherSpecialtyCount }]
      : topSpecialties;

  // Monthly registration trend (last 6 months)
  const monthKeys = monthStarts.map((d) => ({
    key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`,
    label: new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(d),
    doctors: 0,
    clinics: 0,
  }));
  const keyIndex = new Map(monthKeys.map((m, i) => [m.key, i]));
  for (const d of doctorsForTrend) {
    const key = `${d.createdAt.getUTCFullYear()}-${String(d.createdAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const idx = keyIndex.get(key);
    if (idx !== undefined) monthKeys[idx].doctors += 1;
  }
  for (const c of clinicsForTrend) {
    const key = `${c.createdAt.getUTCFullYear()}-${String(c.createdAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const idx = keyIndex.get(key);
    if (idx !== undefined) monthKeys[idx].clinics += 1;
  }

  return {
    generatedAt: now.toISOString(),
    totals: {
      doctors: totalDoctors,
      verifiedDoctors: doctorCounts.VERIFIED,
      pendingDoctors: doctorCounts.PENDING,
      rejectedDoctors: doctorCounts.REJECTED,
      suspendedDoctors: doctorCounts.SUSPENDED,
      expiredDoctors: doctorCounts.EXPIRED,
      clinics: totalClinics,
      verifiedClinics: clinicCounts.VERIFIED,
      pendingClinics: clinicCounts.PENDING,
      rejectedClinics: clinicCounts.REJECTED,
      suspendedClinics: clinicCounts.SUSPENDED,
      expiredClinics: clinicCounts.EXPIRED,
      expiringSoonDoctors: doctorsExpiringSoon,
      expiringSoonClinics: clinicsExpiringSoon,
      unaffiliatedDoctors: unaffiliatedDoctorCount,
      totalQualifications,
      verifiedQualifications,
      unreadNotifications,
    },
    doctorCounts,
    clinicCounts,
    bySpecialty: sortedSpecialties,
    byDistrict,
    unaffiliatedDoctors: unaffiliatedDoctorCount,
    monthly: monthKeys,
    expiring: { doctors: expiringDoctors, clinics: expiringClinics },
    recentAudit,
    pending: { doctors: pendingDoctors, clinics: pendingClinics },
  };
}

export type AdminMetrics = Awaited<ReturnType<typeof getAdminMetrics>>;

// ─── Audit log explorer ──────────────────────────────────────────────────────

export interface AuditFilters {
  q?: string;
  action?: string;
  entityType?: string;
  actorId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export function buildAuditWhere(filters: AuditFilters): Prisma.AuditLogWhereInput {
  const and: Prisma.AuditLogWhereInput[] = [];
  const q = filters.q?.trim();
  if (q) {
    and.push({
      OR: [
        { summary: { contains: q, mode: "insensitive" } },
        { actorName: { contains: q, mode: "insensitive" } },
        { entityId: { contains: q, mode: "insensitive" } },
        { action: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (filters.action) and.push({ action: filters.action });
  if (filters.entityType) and.push({ entityType: filters.entityType });
  if (filters.actorId) and.push({ actorId: filters.actorId });
  if (filters.from) {
    const from = new Date(`${filters.from}T00:00:00.000Z`);
    if (!Number.isNaN(from.getTime())) and.push({ createdAt: { gte: from } });
  }
  if (filters.to) {
    const to = new Date(`${filters.to}T23:59:59.999Z`);
    if (!Number.isNaN(to.getTime())) and.push({ createdAt: { lte: to } });
  }
  return and.length > 0 ? { AND: and } : {};
}

export async function getAuditLogs(filters: AuditFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 25));
  const where = buildAuditWhere(filters);

  const [total, rows, actions, entityTypes] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } }),
    prisma.auditLog.groupBy({ by: ["entityType"], _count: { _all: true }, orderBy: { entityType: "asc" } }),
  ]);

  return {
    items: rows,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    actions: actions.map((a) => a.action),
    entityTypes: entityTypes.map((e) => e.entityType),
  };
}

export type AuditLogItem = Awaited<ReturnType<typeof getAuditLogs>>["items"][number];
