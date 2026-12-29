import { Prisma } from "@prisma/client";
import type { FacilityType } from "../constants";
import { prisma } from "../prisma";

// ─── Shared selects (never expose national IDs, documents or internal user data publicly) ──

const publicClinicSelect = {
  id: true,
  name: true,
  facilityType: true,
  address: true,
  latitude: true,
  longitude: true,
  phone: true,
  email: true,
  description: true,
  operatingHours: true,
  consultationFeeMin: true,
  consultationFeeMax: true,
  district: { select: { id: true, name: true, slug: true, city: true } },
} satisfies Prisma.ClinicSelect;

const publicDoctorCardSelect = {
  id: true,
  registrationNumber: true,
  fullName: true,
  primarySpecialization: true,
  subSpecialties: true,
  languages: true,
  yearsOfExperience: true,
  biography: true,
  isAcceptingPatients: true,
  photoDocumentId: true,
  licenseNumber: true,
  licenseExpiryDate: true,
  verificationStatus: true,
  qualifications: {
    where: { status: "VERIFIED" },
    orderBy: [{ graduationYear: "desc" }],
    select: { id: true, title: true, institution: true, country: true, graduationYear: true, verifiedAt: true },
  },
  affiliations: {
    where: { isActive: true, clinic: { verificationStatus: "VERIFIED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      role: true,
      schedule: true,
      clinic: { select: publicClinicSelect },
    },
  },
} satisfies Prisma.DoctorSelect;

function mapDoctorCard<T extends { photoDocumentId: string | null }>(doctor: T) {
  const { photoDocumentId, ...rest } = doctor;
  return { ...rest, hasPhoto: Boolean(photoDocumentId) };
}

export type PublicDoctorCard = ReturnType<typeof mapDoctorCard<Prisma.DoctorGetPayload<{ select: typeof publicDoctorCardSelect }>>>;

// ─── Public doctor directory ─────────────────────────────────────────────────

export interface PublicDoctorFilters {
  q?: string;
  specialty?: string;
  district?: string; // slug or id
  clinic?: string; // clinic id
  license?: string;
  accepting?: boolean;
  page?: number;
  pageSize?: number;
}

export function buildPublicDoctorWhere(filters: PublicDoctorFilters): Prisma.DoctorWhereInput {
  const and: Prisma.DoctorWhereInput[] = [{ verificationStatus: "VERIFIED" }];
  const q = filters.q?.trim();

  if (q) {
    and.push({
      OR: [
        { fullName: { contains: q, mode: "insensitive" } },
        { licenseNumber: { contains: q, mode: "insensitive" } },
        { primarySpecialization: { contains: q, mode: "insensitive" } },
        { registrationNumber: { contains: q, mode: "insensitive" } },
        {
          affiliations: {
            some: {
              isActive: true,
              clinic: { verificationStatus: "VERIFIED", name: { contains: q, mode: "insensitive" } },
            },
          },
        },
      ],
    });
  }

  if (filters.specialty) {
    and.push({
      OR: [
        { primarySpecialization: filters.specialty },
        { subSpecialties: { has: filters.specialty } },
      ],
    });
  }

  if (filters.license?.trim()) {
    and.push({ licenseNumber: { contains: filters.license.trim(), mode: "insensitive" } });
  }

  if (filters.accepting) {
    and.push({ isAcceptingPatients: true });
  }

  const clinicWhere: Prisma.ClinicWhereInput = { verificationStatus: "VERIFIED" };
  if (filters.clinic) clinicWhere.id = filters.clinic;
  if (filters.district) {
    clinicWhere.district = { OR: [{ id: filters.district }, { slug: filters.district }] };
  }
  if (filters.clinic || filters.district) {
    and.push({ affiliations: { some: { isActive: true, clinic: clinicWhere } } });
  }

  return { AND: and };
}

export async function getPublicDoctors(filters: PublicDoctorFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, filters.pageSize ?? 9));
  const where = buildPublicDoctorWhere(filters);

  const [total, rows] = await prisma.$transaction([
    prisma.doctor.count({ where }),
    prisma.doctor.findMany({
      where,
      select: publicDoctorCardSelect,
      orderBy: { fullName: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(mapDoctorCard),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPublicDoctorById(id: string) {
  const doctor = await prisma.doctor.findFirst({
    where: { id, verificationStatus: "VERIFIED" },
    select: {
      ...publicDoctorCardSelect,
      phone: true,
      email: true,
      licenseIssueDate: true,
      licenseVerifiedAt: true,
      reviewedAt: true,
      createdAt: true,
    },
  });
  return doctor ? mapDoctorCard(doctor) : null;
}

// ─── Public clinic directory ─────────────────────────────────────────────────

export interface PublicClinicFilters {
  q?: string;
  type?: string;
  district?: string;
  specialty?: string;
  page?: number;
  pageSize?: number;
}

export function buildPublicClinicWhere(filters: PublicClinicFilters): Prisma.ClinicWhereInput {
  const and: Prisma.ClinicWhereInput[] = [{ verificationStatus: "VERIFIED" }];

  if (filters.q?.trim()) {
    const q = filters.q.trim();
    and.push({
      OR: [
        { name: { contains: q, mode: "insensitive" } },
        { address: { contains: q, mode: "insensitive" } },
        { licenseNumber: { contains: q, mode: "insensitive" } },
        { district: { name: { contains: q, mode: "insensitive" } } },
        {
          affiliations: {
            some: {
              isActive: true,
              doctor: {
                verificationStatus: "VERIFIED",
                OR: [
                  { fullName: { contains: q, mode: "insensitive" } },
                  { primarySpecialization: { contains: q, mode: "insensitive" } },
                ],
              },
            },
          },
        },
      ],
    });
  }
  if (filters.type) and.push({ facilityType: filters.type as FacilityType });
  if (filters.district) {
    and.push({ district: { OR: [{ id: filters.district }, { slug: filters.district }] } });
  }
  if (filters.specialty) {
    and.push({
      affiliations: {
        some: {
          isActive: true,
          doctor: {
            verificationStatus: "VERIFIED",
            OR: [{ primarySpecialization: filters.specialty }, { subSpecialties: { has: filters.specialty } }],
          },
        },
      },
    });
  }
  return { AND: and };
}

const publicClinicCardSelect = {
  ...publicClinicSelect,
  licenseNumber: true,
  registrationNumber: true,
  licenseExpiryDate: true,
  affiliations: {
    where: { isActive: true, doctor: { verificationStatus: "VERIFIED" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      role: true,
      schedule: true,
      doctor: {
        select: {
          id: true,
          fullName: true,
          primarySpecialization: true,
          photoDocumentId: true,
        },
      },
    },
  },
} satisfies Prisma.ClinicSelect;

type RawClinicCard = Prisma.ClinicGetPayload<{ select: typeof publicClinicCardSelect }>;

type RawClinicAffiliation = RawClinicCard["affiliations"][number];

function mapClinicDoctors(affiliations: RawClinicAffiliation[]) {
  return affiliations.map((a) => ({
    id: a.doctor.id,
    fullName: a.doctor.fullName,
    primarySpecialization: a.doctor.primarySpecialization,
    hasPhoto: Boolean(a.doctor.photoDocumentId),
    role: a.role,
    schedule: a.schedule,
  }));
}

export function mapClinicCard<T extends { affiliations: RawClinicAffiliation[] }>(clinic: T) {
  const { affiliations, ...rest } = clinic;
  return { ...rest, doctors: mapClinicDoctors(affiliations) };
}

export async function getPublicClinics(filters: PublicClinicFilters) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, filters.pageSize ?? 9));
  const where = buildPublicClinicWhere(filters);

  const [total, rows] = await prisma.$transaction([
    prisma.clinic.count({ where }),
    prisma.clinic.findMany({
      where,
      select: publicClinicCardSelect,
      orderBy: { name: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(mapClinicCard),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPublicClinicById(id: string) {
  const clinic = await prisma.clinic.findFirst({
    where: { id, verificationStatus: "VERIFIED" },
    select: {
      ...publicClinicCardSelect,
      licenseIssueDate: true,
      licenseVerifiedAt: true,
      reviewedAt: true,
      createdAt: true,
    },
  });
  return clinic ? mapClinicCard(clinic) : null;
}

// ─── Map data ────────────────────────────────────────────────────────────────

export async function getMapClinics() {
  const rows = await prisma.clinic.findMany({
    where: { verificationStatus: "VERIFIED" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      facilityType: true,
      address: true,
      latitude: true,
      longitude: true,
      phone: true,
      operatingHours: true,
      consultationFeeMin: true,
      consultationFeeMax: true,
      district: { select: { id: true, name: true, slug: true, city: true } },
      affiliations: {
        where: { isActive: true, doctor: { verificationStatus: "VERIFIED" } },
        select: {
          id: true,
          role: true,
          schedule: true,
          doctor: {
            select: { id: true, fullName: true, primarySpecialization: true, photoDocumentId: true },
          },
        },
      },
    },
  });
  return rows.map((clinic) => ({
    ...clinic,
    doctors: clinic.affiliations.map((a) => ({
      id: a.doctor.id,
      fullName: a.doctor.fullName,
      primarySpecialization: a.doctor.primarySpecialization,
      hasPhoto: Boolean(a.doctor.photoDocumentId),
      role: a.role,
      schedule: a.schedule,
    })),
    affiliations: undefined,
  }));
}

export type MapClinic = Awaited<ReturnType<typeof getMapClinics>>[number];

// ─── Filter options & public stats ───────────────────────────────────────────

export async function getActiveDistricts() {
  return prisma.district.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true, slug: true, city: true, region: true, latitude: true, longitude: true },
  });
}

export async function getVerifiedClinicOptions() {
  return prisma.clinic.findMany({
    where: { verificationStatus: "VERIFIED" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      facilityType: true,
      address: true,
      latitude: true,
      longitude: true,
      district: { select: { id: true, name: true, latitude: true, longitude: true } },
    },
  });
}

export async function getSpecialtyOptions() {
  const grouped = await prisma.doctor.groupBy({
    by: ["primarySpecialization"],
    where: { verificationStatus: "VERIFIED" },
    _count: { _all: true },
    orderBy: { _count: { primarySpecialization: "desc" } },
  });
  return grouped.map((g) => ({ name: g.primarySpecialization, count: g._count._all }));
}

export async function getPublicStats() {
  const now = new Date();
  const [doctorCount, clinicCount, districtCount, specialtyGroups, pendingDoctors] = await Promise.all([
    prisma.doctor.count({ where: { verificationStatus: "VERIFIED" } }),
    prisma.clinic.count({ where: { verificationStatus: "VERIFIED" } }),
    prisma.district.count({ where: { isActive: true } }),
    prisma.doctor.groupBy({ by: ["primarySpecialization"], where: { verificationStatus: "VERIFIED" } }),
    prisma.doctor.count({ where: { verificationStatus: "PENDING" } }),
  ]);
  return {
    doctorCount,
    clinicCount,
    districtCount,
    specialtyCount: specialtyGroups.length,
    pendingDoctors,
    asOf: now.toISOString(),
  };
}
