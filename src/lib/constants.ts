export const ROLES = ["SUPER_ADMIN", "REGISTRATION_OFFICER", "DOCTOR"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Regional Health Authority",
  REGISTRATION_OFFICER: "Registration Officer",
  DOCTOR: "Doctor",
};

export const VERIFICATION_STATUSES = [
  "PENDING",
  "VERIFIED",
  "REJECTED",
  "SUSPENDED",
  "EXPIRED",
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_STATUS_LABELS: Record<VerificationStatus, string> = {
  PENDING: "Pending review",
  VERIFIED: "Verified",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
  EXPIRED: "License expired",
};

export const QUALIFICATION_STATUSES = ["PENDING", "VERIFIED", "REJECTED"] as const;
export type QualificationStatus = (typeof QUALIFICATION_STATUSES)[number];

export const QUALIFICATION_STATUS_LABELS: Record<QualificationStatus, string> = {
  PENDING: "Awaiting review",
  VERIFIED: "Verified",
  REJECTED: "Not accepted",
};

export const GENDERS = ["MALE", "FEMALE", "OTHER"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  MALE: "Male",
  FEMALE: "Female",
  OTHER: "Prefer not to say",
};

export const FACILITY_TYPES = [
  "PRIVATE_CLINIC",
  "POLYCLINIC",
  "HOSPITAL",
  "DIAGNOSTIC_CENTER",
] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

export const FACILITY_TYPE_LABELS: Record<FacilityType, string> = {
  PRIVATE_CLINIC: "Private Clinic",
  POLYCLINIC: "Polyclinic",
  HOSPITAL: "Hospital",
  DIAGNOSTIC_CENTER: "Diagnostic Center",
};

export const AFFILIATION_ROLES = [
  "OWNER",
  "VISITING_CONSULTANT",
  "FULL_TIME_PRACTITIONER",
] as const;
export type AffiliationRole = (typeof AFFILIATION_ROLES)[number];

export const AFFILIATION_ROLE_LABELS: Record<AffiliationRole, string> = {
  OWNER: "Owner",
  VISITING_CONSULTANT: "Visiting Consultant",
  FULL_TIME_PRACTITIONER: "Full-Time Practitioner",
};

export const DOCUMENT_TYPES = [
  "PROFILE_PHOTO",
  "NATIONAL_ID",
  "MEDICAL_LICENSE",
  "DEGREE_CERTIFICATE",
  "CLINIC_LICENSE",
  "OTHER",
] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  PROFILE_PHOTO: "Profile photo",
  NATIONAL_ID: "National ID / Passport",
  MEDICAL_LICENSE: "Medical license",
  DEGREE_CERTIFICATE: "Degree certificate",
  CLINIC_LICENSE: "Clinic license",
  OTHER: "Supporting document",
};

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export type Day = (typeof DAYS)[number];

export const DAY_LABELS: Record<Day, string> = {
  Mon: "Monday",
  Tue: "Tuesday",
  Wed: "Wednesday",
  Thu: "Thursday",
  Fri: "Friday",
  Sat: "Saturday",
  Sun: "Sunday",
};

export const SPECIALTIES = [
  "Cardiology",
  "Dermatology",
  "Pediatrics",
  "Obstetrics & Gynecology",
  "Orthopedics",
  "Neurology",
  "General Medicine",
  "ENT",
  "Ophthalmology",
  "Psychiatry",
  "Pulmonology",
  "Urology",
  "Gastroenterology",
  "Nephrology",
  "Endocrinology",
  "General Surgery",
  "Oncology",
  "Rheumatology",
  "Anesthesiology",
  "Radiology",
] as const;

export const COMMON_LANGUAGES = [
  "English",
  "Somali",
  "Arabic",
  "Swahili",
  "Amharic",
  "French",
] as const;

export const COMMON_COUNTRIES = [
  "Somaliland",
  "Somalia",
  "Ethiopia",
  "Djibouti",
  "Kenya",
  "United Kingdom",
  "United States",
  "Ireland",
  "Canada",
  "Australia",
  "Germany",
  "Turkey",
  "Sudan",
  "Egypt",
  "Saudi Arabia",
  "United Arab Emirates",
  "India",
  "South Africa",
] as const;

export const NATIONAL_ID_TYPES = ["NATIONAL_ID", "PASSPORT"] as const;

export const BRAND_NAME = "MedRegistry";
export const APP_NAME =
  process.env.NEXT_PUBLIC_APP_NAME || "MedRegistry Togdheer Sool Sanaag Regions";
export const REGION_NAME =
  process.env.NEXT_PUBLIC_REGION_LABEL || "Togdheer, Sool, Sanaag Regions";
export const REGION_CENTER = {
  lat: Number(process.env.NEXT_PUBLIC_REGION_LAT || 9.2),
  lng: Number(process.env.NEXT_PUBLIC_REGION_LNG || 46.6),
};
export const FEE_CURRENCY = process.env.NEXT_PUBLIC_CURRENCY_CODE || "USD";

export const LICENSE_EXPIRY_WINDOW_DAYS = 30;
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES || 5 * 1024 * 1024);
export const MAX_UPLOAD_MB = Math.round((MAX_UPLOAD_BYTES / (1024 * 1024)) * 10) / 10;

export const SPECIALTY_ICONS: Record<string, string> = {
  Cardiology: "HeartPulse",
  Dermatology: "Sparkles",
  Pediatrics: "Baby",
  "Obstetrics & Gynecology": "Flower2",
  Orthopedics: "Bone",
  Neurology: "Brain",
  "General Medicine": "Stethoscope",
  ENT: "Ear",
  Ophthalmology: "Eye",
  Psychiatry: "BrainCircuit",
  Pulmonology: "Wind",
  Urology: "Droplets",
  Gastroenterology: "Activity",
  Nephrology: "Filter",
  Endocrinology: "Syringe",
  "General Surgery": "Scissors",
  Oncology: "Ribbon",
  Rheumatology: "Hand",
  Anesthesiology: "Bed",
  Radiology: "Scan",
};
