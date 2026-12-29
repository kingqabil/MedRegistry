import { z } from "zod";
import {
  AFFILIATION_ROLES,
  DAYS,
  FACILITY_TYPES,
  GENDERS,
  QUALIFICATION_STATUSES,
  VERIFICATION_STATUSES,
} from "./constants";

const CURRENT_YEAR = new Date().getUTCFullYear();
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Password is too long")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[0-9]/, "Include at least one number");

const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(160);
const optionalEmailSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  emailSchema.optional(),
);
const phoneSchema = z
  .string()
  .trim()
  .regex(/^[+0-9()\-\s]{7,22}$/, "Enter a valid phone number (7–22 digits)");
const dateStringSchema = z
  .string()
  .trim()
  .regex(DATE_REGEX, "Select a valid date")
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00.000Z`)), "Select a valid date");

function isAfterOrEqual(end: string, start: string) {
  return Date.parse(`${end}T00:00:00.000Z`) >= Date.parse(`${start}T00:00:00.000Z`);
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(72),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(72),
    newPassword: passwordSchema,
  })
  .strict();
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

// ── Admin user management (SUPER_ADMIN) ────────────────────────────────────

const optionalPhoneSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
  phoneSchema.optional(),
);
const clearablePhoneSchema = z.preprocess(
  (v) => (typeof v === "string" && v.trim() === "" ? null : v),
  phoneSchema.nullable().optional(),
);

export const staffAccountRoles = ["SUPER_ADMIN", "REGISTRATION_OFFICER"] as const;

export const adminUserCreateSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the user's full name").max(120),
    email: emailSchema,
    phone: optionalPhoneSchema,
    role: z.enum(staffAccountRoles, { errorMap: () => ({ message: "Choose a staff role" }) }),
    password: passwordSchema,
    isActive: z.boolean().default(true),
  })
  .strict();
export type AdminUserCreateInput = z.infer<typeof adminUserCreateSchema>;

export const adminUserUpdateSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the user's full name").max(120).optional(),
    email: emailSchema.optional(),
    phone: clearablePhoneSchema,
    role: z.enum(["SUPER_ADMIN", "REGISTRATION_OFFICER", "DOCTOR"], {
      errorMap: () => ({ message: "Choose a valid role" }),
    }).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type AdminUserUpdateInput = z.infer<typeof adminUserUpdateSchema>;

export const adminPasswordResetSchema = z
  .object({
    newPassword: passwordSchema,
  })
  .strict();
export type AdminPasswordResetInput = z.infer<typeof adminPasswordResetSchema>;

// ─── Schedules ───────────────────────────────────────────────────────────────

export const daySchema = z.enum(DAYS);

export const scheduleSchema = z
  .object({
    days: z.array(daySchema).min(1, "Choose at least one consultation day").max(7),
    start: z.string().regex(TIME_REGEX, "Choose a start time"),
    end: z.string().regex(TIME_REGEX, "Choose an end time"),
    notes: z.string().trim().max(160).optional(),
  })
  .refine((v) => v.end > v.start, { message: "End time must be after start time", path: ["end"] });
export type ScheduleInput = z.infer<typeof scheduleSchema>;

export const operatingHoursSchema = z
  .object({
    openTime: z.string().regex(TIME_REGEX, "Choose an opening time"),
    closeTime: z.string().regex(TIME_REGEX, "Choose a closing time"),
    days: z.array(daySchema).min(1, "Choose at least one open day").max(7),
    notes: z.string().trim().max(160).optional(),
  })
  .refine((v) => v.closeTime > v.openTime, {
    message: "Closing time must be after opening time",
    path: ["closeTime"],
  });
export type OperatingHoursInput = z.infer<typeof operatingHoursSchema>;

// ─── Qualifications ──────────────────────────────────────────────────────────

export const qualificationInputSchema = z.object({
  title: z.string().trim().min(2, "Enter the degree or certification title").max(120),
  institution: z.string().trim().min(2, "Enter the issuing institution").max(160),
  country: z.string().trim().min(2, "Enter the country").max(80),
  graduationYear: z.coerce
    .number({ invalid_type_error: "Enter a graduation year" })
    .int("Enter a valid year")
    .min(1950, "Year looks too early")
    .max(CURRENT_YEAR + 1, "Graduation year cannot be in the future"),
});
export type QualificationInput = z.infer<typeof qualificationInputSchema>;

// ─── Clinics ─────────────────────────────────────────────────────────────────

export const clinicBaseSchema = z.object({
    name: z.string().trim().min(2, "Enter the clinic or facility name").max(140),
    licenseNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9/-]{3,39}$/, "Use 4–40 letters, numbers, hyphens or slashes"),
    facilityType: z.enum(FACILITY_TYPES, { errorMap: () => ({ message: "Choose a facility type" }) }),
    districtId: z.string().min(1, "Choose a district"),
    address: z.string().trim().min(5, "Enter the physical address").max(240),
    latitude: z.coerce.number().min(-90, "Latitude must be between -90 and 90").max(90),
    longitude: z.coerce.number().min(-180, "Longitude must be between -180 and 180").max(180),
    phone: phoneSchema,
    email: optionalEmailSchema,
    description: z.string().trim().max(600).optional(),
    openTime: z.string().regex(TIME_REGEX, "Choose an opening time"),
    closeTime: z.string().regex(TIME_REGEX, "Choose a closing time"),
    openDays: z.array(daySchema).min(1, "Choose at least one open day").max(7),
    operatingNotes: z.string().trim().max(160).optional(),
    consultationFeeMin: z.coerce
      .number({ invalid_type_error: "Enter the minimum fee" })
      .int("Use a whole number")
      .min(0, "Fee cannot be negative")
      .max(1_000_000, "Fee is too high"),
    consultationFeeMax: z.coerce
      .number({ invalid_type_error: "Enter the maximum fee" })
      .int("Use a whole number")
      .min(0, "Fee cannot be negative")
      .max(1_000_000, "Fee is too high"),
    licenseIssueDate: dateStringSchema,
    licenseExpiryDate: dateStringSchema,
});

function withClinicRefinements<T extends z.ZodTypeAny>(schema: T) {
  type Out = z.output<T> & {
    closeTime: string;
    openTime: string;
    consultationFeeMin: number;
    consultationFeeMax: number;
    licenseIssueDate: string;
    licenseExpiryDate: string;
  };
  return schema
    .refine((v: Out) => v.closeTime > v.openTime, {
      message: "Closing time must be after opening time",
      path: ["closeTime"],
    })
    .refine((v: Out) => v.consultationFeeMax >= v.consultationFeeMin, {
      message: "Maximum fee must be at least the minimum fee",
      path: ["consultationFeeMax"],
    })
    .refine((v: Out) => isAfterOrEqual(v.licenseExpiryDate, v.licenseIssueDate), {
      message: "Expiry date must be on or after the issue date",
      path: ["licenseExpiryDate"],
    });
}

export const clinicCoreSchema = withClinicRefinements(clinicBaseSchema);
export type ClinicCoreInput = z.infer<typeof clinicCoreSchema>;

export const existingClinicLinkSchema = z.object({
  clinicId: z.string().min(1, "Choose a clinic"),
  role: z.enum(AFFILIATION_ROLES).default("FULL_TIME_PRACTITIONER"),
  schedule: scheduleSchema.optional(),
});
export type ExistingClinicLinkInput = z.infer<typeof existingClinicLinkSchema>;

// ─── Doctor registration ─────────────────────────────────────────────────────

export const accountSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});
export type AccountInput = z.infer<typeof accountSchema>;

export const doctorBaseSchema = z.object({
    fullName: z
      .string()
      .trim()
      .min(3, "Enter the doctor's full name")
      .max(120)
      .regex(/^[A-Za-z][A-Za-z.'\-\s]+$/, "Use letters, spaces, hyphens and apostrophes only"),
    gender: z.enum(GENDERS, { errorMap: () => ({ message: "Choose a gender" }) }),
    dateOfBirth: dateStringSchema,
    nationalIdType: z.enum(["NATIONAL_ID", "PASSPORT"]).default("NATIONAL_ID"),
    nationalId: z
      .string()
      .trim()
      .min(5, "Enter the national ID or passport number")
      .max(24)
      .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and hyphens only"),
    phone: phoneSchema,
    email: optionalEmailSchema,
    primarySpecialization: z.string().trim().min(2, "Choose a primary specialization").max(100),
    subSpecialties: z.array(z.string().trim().min(2).max(100)).max(12).default([]),
    biography: z.string().trim().max(1500).optional(),
    languages: z.array(z.string().trim().min(2).max(40)).max(10).default(["English"]),
    yearsOfExperience: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? undefined : v),
      z.coerce.number().int().min(0).max(70).optional(),
    ),
    licenseNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9/-]{3,39}$/, "Use 4–40 letters, numbers, hyphens or slashes"),
    licenseIssueDate: dateStringSchema,
    licenseExpiryDate: dateStringSchema,
    isAcceptingPatients: z.boolean().default(true),
    qualifications: z
      .array(qualificationInputSchema)
      .min(1, "Add at least one qualification")
      .max(8, "You can add up to 8 qualifications"),
    existingClinics: z.array(existingClinicLinkSchema).max(8).default([]),
    newClinics: z.array(clinicCoreSchema).max(5, "You can add up to 5 new clinics").default([]),
    account: accountSchema.optional(),
    consent: z.literal(true, {
      errorMap: () => ({ message: "Confirm that the information provided is accurate" }),
    }),
});

export const doctorCoreSchema = doctorBaseSchema
  .refine((v) => isAfterOrEqual(v.licenseExpiryDate, v.licenseIssueDate), {
    message: "Expiry date must be on or after the issue date",
    path: ["licenseExpiryDate"],
  })
  .refine((v) => new Date(`${v.dateOfBirth}T00:00:00.000Z`) < new Date(), {
    message: "Date of birth must be in the past",
    path: ["dateOfBirth"],
  })
  .refine(
    (v) => {
      const ids = v.existingClinics.map((c) => c.clinicId);
      return new Set(ids).size === ids.length;
    },
    { message: "A clinic is linked more than once", path: ["existingClinics"] },
  );
export type DoctorCoreInput = z.infer<typeof doctorCoreSchema>;
export type DoctorRegistrationInput = z.infer<typeof doctorCoreSchema>;
export const doctorRegistrationSchema: z.ZodType<DoctorRegistrationInput, z.ZodTypeDef, unknown> =
  doctorCoreSchema;

export const doctorUpdateSchema = z
  .object({
    fullName: doctorBaseSchema.shape.fullName.optional(),
    gender: z.enum(GENDERS).optional(),
    dateOfBirth: dateStringSchema.optional(),
    phone: phoneSchema.optional(),
    email: optionalEmailSchema,
    primarySpecialization: z.string().trim().min(2).max(100).optional(),
    subSpecialties: z.array(z.string().trim().min(2).max(100)).max(12).optional(),
    biography: z.string().trim().max(1500).nullable().optional(),
    languages: z.array(z.string().trim().min(2).max(40)).max(10).optional(),
    yearsOfExperience: z.coerce.number().int().min(0).max(70).nullable().optional(),
    licenseNumber: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9/-]{3,39}$/, "Use 4–40 letters, numbers, hyphens or slashes")
      .optional(),
    licenseIssueDate: dateStringSchema.optional(),
    licenseExpiryDate: dateStringSchema.optional(),
    isAcceptingPatients: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type DoctorUpdateInput = z.infer<typeof doctorUpdateSchema>;

// ─── Clinic direct create / update ───────────────────────────────────────────

export const clinicCreateSchema = withClinicRefinements(
  clinicBaseSchema.extend({
    doctorId: z.string().optional(),
    linkRole: z.enum(AFFILIATION_ROLES).optional(),
    linkSchedule: scheduleSchema.optional(),
  }),
);
export type ClinicCreateInput = z.infer<typeof clinicCreateSchema>;

export const clinicUpdateSchema = clinicBaseSchema.partial().strict();
export type ClinicUpdateInput = z.infer<typeof clinicUpdateSchema>;

// ─── Affiliations ────────────────────────────────────────────────────────────

export const affiliationCreateSchema = z.object({
  clinicId: z.string().min(1, "Choose a clinic"),
  role: z.enum(AFFILIATION_ROLES).default("FULL_TIME_PRACTITIONER"),
  schedule: scheduleSchema.optional(),
  isActive: z.boolean().default(true),
});
export type AffiliationCreateInput = z.infer<typeof affiliationCreateSchema>;

export const affiliationUpdateSchema = z
  .object({
    role: z.enum(AFFILIATION_ROLES).optional(),
    schedule: scheduleSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");
export type AffiliationUpdateInput = z.infer<typeof affiliationUpdateSchema>;

export const affiliationClinicCreateSchema = z.object({
  doctorId: z.string().min(1, "Choose a doctor"),
  role: z.enum(AFFILIATION_ROLES).default("FULL_TIME_PRACTITIONER"),
  schedule: scheduleSchema.optional(),
});
export type AffiliationClinicCreateInput = z.infer<typeof affiliationClinicCreateSchema>;

// ─── Reviews / verification ──────────────────────────────────────────────────

export const reviewActionSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT", "SUSPEND", "REOPEN"]),
    note: z.string().trim().max(500, "Keep the note under 500 characters").optional(),
  })
  .refine((v) => !["REJECT", "SUSPEND"].includes(v.action) || (v.note && v.note.length >= 5), {
    message: "Provide a short reason (at least 5 characters)",
    path: ["note"],
  });
export type ReviewActionInput = z.infer<typeof reviewActionSchema>;

export const verifyCheckSchema = z.object({
  check: z.enum(["IDENTITY", "LICENSE"]),
  verified: z.boolean(),
});
export type VerifyCheckInput = z.infer<typeof verifyCheckSchema>;

export const clinicVerifyCheckSchema = z.object({
  verified: z.boolean(),
});

export const qualificationReviewSchema = z
  .object({
    status: z.enum(["VERIFIED", "REJECTED"]),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.status !== "REJECTED" || (v.note && v.note.length >= 3), {
    message: "Add a brief reason for rejecting this qualification",
    path: ["note"],
  });
export type QualificationReviewInput = z.infer<typeof qualificationReviewSchema>;

export const availabilitySchema = z.object({ isAcceptingPatients: z.boolean() });

// ─── Districts ───────────────────────────────────────────────────────────────

export const districtCreateSchema = z.object({
  name: z.string().trim().min(2, "Enter a district name").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens"),
  city: z.string().trim().min(2, "Enter the city").max(80),
  region: z.string().trim().min(2, "Enter the region").max(120),
  description: z.string().trim().max(400).optional(),
  latitude: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().min(-90).max(90).optional(),
  ),
  longitude: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().min(-180).max(180).optional(),
  ),
  isActive: z.boolean().default(true),
});
export type DistrictCreateInput = z.infer<typeof districtCreateSchema>;

export const districtUpdateSchema = districtCreateSchema.partial().strict();
export type DistrictUpdateInput = z.infer<typeof districtUpdateSchema>;

// ─── Query parsing ───────────────────────────────────────────────────────────

export const verificationStatusSchema = z.enum(VERIFICATION_STATUSES);
export const qualificationStatusSchema = z.enum(QUALIFICATION_STATUSES);

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

export function parseEnumParam<T extends readonly [string, ...string[]]>(
  schema: z.ZodType<string, z.ZodTypeDef, unknown>,
  value: string | null | undefined,
): string | undefined {
  if (!value) return undefined;
  const result = schema.safeParse(value);
  return result.success ? result.data : undefined;
}

export const exportFormatSchema = z.enum(["csv", "xlsx", "pdf"]).default("csv");
export type ExportFormat = z.infer<typeof exportFormatSchema>;
