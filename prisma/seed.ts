/**
 * MedRegistry seed — deterministic demo dataset for the Meridian Health Region.
 *
 * Run with:  npm run db:seed   (or: npx prisma db seed)
 *
 * Idempotent: wipes registry tables + seeded upload files, then rebuilds a
 * realistic dataset (districts, staff accounts, doctors & clinics in every
 * verification state, expiring/expired licences, sample PDF documents,
 * notifications and audit history).
 */
import "../src/lib/db-env";
import { Prisma, PrismaClient, type NotificationType } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { protectNationalId } from "../src/lib/crypto";
import { REGION_NAME } from "../src/lib/constants";
import { deleteStoragePrefix, persistBuffer } from "../src/lib/storage";

// Load .env when run directly through tsx (Prisma CLI already does this).
try {
  process.loadEnvFile?.();
} catch {
  /* .env is optional when variables are exported by the shell */
}

const prisma = new PrismaClient();

// ─── Date helpers ────────────────────────────────────────────────────────────

const now = new Date();
const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const YEAR = now.getUTCFullYear();
const DAY = 86_400_000;

function addDays(base: Date, days: number) {
  return new Date(base.getTime() + days * DAY);
}
function monthsAgo(months: number, day = 10, hour = 9) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day, hour, 15, 0));
}
function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}

// ─── PDF generator (sample documents) ────────────────────────────────────────

const PALETTES: Array<[number, number, number]> = [
  [0.07, 0.34, 0.27],
  [0.05, 0.16, 0.13],
  [0.34, 0.54, 0.47],
];

async function makePdf(opts: { heading: string; title: string; lines: string[]; stamp?: string; palette?: number }) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const [r, g, b] = PALETTES[opts.palette ?? 0];
  const ink = rgb(0.05, 0.12, 0.1);
  const muted = rgb(0.4, 0.45, 0.48);

  page.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.984, 0.98, 0.965) });
  page.drawRectangle({ x: 0, y: 701.89, width: 595.28, height: 140, color: rgb(r, g, b) });
  page.drawRectangle({ x: 0, y: 691.89, width: 595.28, height: 10, color: rgb(0.85, 0.37, 0.26) });
  page.drawText(REGION_NAME.toUpperCase(), { x: 48, y: 795, size: 9, font: bold, color: rgb(0.85, 0.93, 0.9) });
  page.drawText(opts.heading, { x: 48, y: 750, size: 25, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Official registry document — sample record generated for demonstration", {
    x: 48,
    y: 726,
    size: 9,
    font,
    color: rgb(0.86, 0.94, 0.91),
  });

  const cardX = 48;
  const cardW = 595.28 - 96;
  const cardTop = 650;
  const cardH = 130 + opts.lines.length * 30;
  page.drawRectangle({
    x: cardX,
    y: cardTop - cardH,
    width: cardW,
    height: cardH,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.9, 0.87, 0.82),
    borderWidth: 1,
  });
  page.drawText(opts.title, { x: cardX + 26, y: cardTop - 44, size: 19, font: bold, color: ink });
  page.drawLine({
    start: { x: cardX + 26, y: cardTop - 58 },
    end: { x: cardX + cardW - 26, y: cardTop - 58 },
    thickness: 0.75,
    color: rgb(0.9, 0.87, 0.82),
  });
  opts.lines.forEach((line, i) => {
    const [label, value] = line.split("::");
    const y = cardTop - 88 - i * 30;
    page.drawText(label.toUpperCase(), { x: cardX + 26, y, size: 7.5, font: bold, color: muted });
    page.drawText(value ?? "", { x: cardX + 170, y: y - 1, size: 11.5, font: bold, color: ink });
  });

  if (opts.stamp) {
    const sx = 430;
    const sy = cardTop - cardH - 70;
    page.drawCircle({ x: sx, y: sy, size: 46, borderColor: rgb(r, g, b), borderWidth: 2.2, color: rgb(0.984, 0.98, 0.965) });
    page.drawCircle({ x: sx, y: sy, size: 38, borderColor: rgb(r, g, b), borderWidth: 0.9, color: rgb(0.984, 0.98, 0.965) });
    page.drawText(opts.stamp, { x: sx - bold.widthOfTextAtSize(opts.stamp, 9) / 2, y: sy - 3, size: 9, font: bold, color: rgb(r, g, b) });
  }

  page.drawText("MedRegistry", { x: 48, y: 92, size: 10, font: bold, color: rgb(r, g, b) });
  page.drawText(
    "This file is a demonstration sample stored in private object storage. It is served only through authenticated, access-controlled endpoints.",
    { x: 48, y: 74, size: 8.5, font, color: muted, maxWidth: 500, lineHeight: 12 },
  );
  page.drawText(`Reference: MR-${Math.abs(hashCode(opts.title + opts.heading)).toString(36).toUpperCase().padStart(8, "0")}`, {
    x: 48,
    y: 46,
    size: 8,
    font: serif,
    color: muted,
  });
  const bytes = await doc.save();
  return Buffer.from(bytes);
}

function hashCode(value: string) {
  let h = 0;
  for (let i = 0; i < value.length; i += 1) h = (h * 31 + value.charCodeAt(i)) | 0;
  return h;
}

/** Store a sample PDF through the active storage driver (local disk, Vercel Blob or S3). */
async function writePdf(folder: string, name: string, buffer: Buffer) {
  const storageKey = await persistBuffer(buffer, "pdf", `seed/${folder}`);
  return { storageKey, originalName: `${name}.pdf`, mimeType: "application/pdf", sizeBytes: buffer.length };
}

// ─── Dataset definitions ─────────────────────────────────────────────────────

const DISTRICTS = [
  { name: "Northgate", slug: "northgate", city: "Meridian City", lat: 33.722, lng: 73.078, description: "Northern residential and institutional corridor of the capital." },
  { name: "Old Town", slug: "old-town", city: "Meridian City", lat: 33.681, lng: 73.049, description: "Historic commercial core with the highest density of family practices." },
  { name: "Riverside", slug: "riverside", city: "Meridian City", lat: 33.663, lng: 73.094, description: "Riverside neighbourhoods stretching along the eastern bank." },
  { name: "Eastfield", slug: "eastfield", city: "Meridian City", lat: 33.694, lng: 73.138, description: "Rapidly growing eastern suburbs and industrial belt." },
  { name: "Cedar Hills", slug: "cedar-hills", city: "Cedar Hills", lat: 33.742, lng: 72.982, description: "Elevated hill towns with referral hospitals and specialty centres." },
  { name: "Southbank", slug: "southbank", city: "Southbank", lat: 33.621, lng: 73.061, description: "Southern agricultural belt and market towns." },
  { name: "Lakeshore", slug: "lakeshore", city: "Lakeshore", lat: 33.648, lng: 72.938, description: "Lakeside communities served by the community hospital network." },
  { name: "Westbrook", slug: "westbrook", city: "Westbrook", lat: 33.703, lng: 72.896, description: "Western gateway district with clinics along the highway corridor." },
] as const;

type DistrictSlug = (typeof DISTRICTS)[number]["slug"];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

interface ClinicSeed {
  key: string;
  name: string;
  licenseNumber: string;
  facilityType: "PRIVATE_CLINIC" | "POLYCLINIC" | "HOSPITAL" | "DIAGNOSTIC_CENTER";
  district: DistrictSlug;
  offset: [number, number];
  address: string;
  phone: string;
  email: string;
  description: string;
  openTime: string;
  closeTime: string;
  openDays: string[];
  notes?: string;
  feeMin: number;
  feeMax: number;
  licenseIssue: string;
  licenseExpiryOffset: number; // days from today
  status: "VERIFIED" | "PENDING" | "REJECTED" | "SUSPENDED" | "EXPIRED";
  statusReason?: string;
  createdMonthsAgo: number;
  createdDay: number;
}

const CLINICS: ClinicSeed[] = [
  {
    key: "heart", name: "Meridian Heart Institute", licenseNumber: "MHC-2101", facilityType: "HOSPITAL", district: "northgate", offset: [-0.006, 0.008],
    address: "12 Scholars Avenue, Northgate", phone: "+92 51 555 0101", email: "frontdesk@meridianheart.example",
    description: "Tertiary cardiac care hospital with a 24/7 emergency department, interventional cardiology labs and a dedicated stroke unit.",
    openTime: "00:00", closeTime: "23:59", openDays: [...ALL_DAYS], notes: "Emergency department open 24 hours",
    feeMin: 3000, feeMax: 9000, licenseIssue: "2019-04-12", licenseExpiryOffset: 240, status: "VERIFIED", createdMonthsAgo: 5, createdDay: 4,
  },
  {
    key: "cedar", name: "Cedar Hills Medical Centre", licenseNumber: "MHC-2102", facilityType: "HOSPITAL", district: "cedar-hills", offset: [0.004, -0.006],
    address: "48 Ridge Road, Cedar Hills", phone: "+92 51 555 0102", email: "care@cedarmedical.example",
    description: "Multi-specialty hospital offering inpatient surgery, maternity care, nephrology and outpatient consultant clinics.",
    openTime: "08:00", closeTime: "22:00", openDays: [...ALL_DAYS], notes: "Inpatient and emergency services 24/7",
    feeMin: 2500, feeMax: 8000, licenseIssue: "2021-02-01", licenseExpiryOffset: 420, status: "VERIFIED", createdMonthsAgo: 5, createdDay: 18,
  },
  {
    key: "riverside", name: "Riverside Family Clinic", licenseNumber: "MHC-2103", facilityType: "PRIVATE_CLINIC", district: "riverside", offset: [0.003, 0.002],
    address: "7 Bank Street, Riverside", phone: "+92 51 555 0103", email: "hello@riversidefamily.example",
    description: "Family medicine practice focused on preventive care, chronic disease follow-up and minor procedures.",
    openTime: "09:00", closeTime: "20:00", openDays: [...WEEKDAYS], notes: "Walk-ins welcome before 11:00",
    feeMin: 1500, feeMax: 3000, licenseIssue: "2022-06-15", licenseExpiryOffset: 180, status: "VERIFIED", createdMonthsAgo: 4, createdDay: 6,
  },
  {
    key: "oldtown", name: "Old Town Polyclinic", licenseNumber: "MHC-2104", facilityType: "POLYCLINIC", district: "old-town", offset: [0.001, -0.004],
    address: "221 Bazaar Road, Old Town", phone: "+92 51 555 0104", email: "reception@oldtownpolyclinic.example",
    description: "Long-established polyclinic hosting visiting consultants across ENT, ophthalmology, pulmonology and gastroenterology.",
    openTime: "08:30", closeTime: "21:00", openDays: [...ALL_DAYS], notes: "Evening consultant clinics 17:00 – 21:00",
    feeMin: 1200, feeMax: 4000, licenseIssue: "2018-09-20", licenseExpiryOffset: 150, status: "VERIFIED", createdMonthsAgo: 4, createdDay: 14,
  },
  {
    key: "eastfield", name: "Eastfield Diagnostics & Imaging", licenseNumber: "MHC-2105", facilityType: "DIAGNOSTIC_CENTER", district: "eastfield", offset: [-0.004, 0.005],
    address: "Plot 9, Industrial Link Road, Eastfield", phone: "+92 51 555 0105", email: "bookings@eastfielddx.example",
    description: "Outpatient diagnostic centre offering MRI, CT, ultrasound, echocardiography and a full clinical laboratory.",
    openTime: "07:30", closeTime: "22:00", openDays: [...ALL_DAYS], notes: "Lab samples accepted until 20:00",
    feeMin: 2000, feeMax: 12000, licenseIssue: "2020-03-10", licenseExpiryOffset: 12, status: "VERIFIED", createdMonthsAgo: 3, createdDay: 8,
  },
  {
    key: "southbank", name: "Southbank Women & Children Clinic", licenseNumber: "MHC-2106", facilityType: "PRIVATE_CLINIC", district: "southbank", offset: [0.003, -0.003],
    address: "15 Market Square, Southbank", phone: "+92 51 555 0106", email: "appointments@southbankcare.example",
    description: "Dedicated obstetrics, gynaecology and paediatric clinic with antenatal classes and immunisation services.",
    openTime: "09:00", closeTime: "19:00", openDays: [...WEEKDAYS], notes: "Saturday morning antenatal clinic",
    feeMin: 1800, feeMax: 4500, licenseIssue: "2021-11-05", licenseExpiryOffset: 310, status: "VERIFIED", createdMonthsAgo: 3, createdDay: 21,
  },
  {
    key: "lakeshore", name: "Lakeshore Community Hospital", licenseNumber: "MHC-2107", facilityType: "HOSPITAL", district: "lakeshore", offset: [0.005, 0.004],
    address: "1 Lakeview Drive, Lakeshore", phone: "+92 51 555 0107", email: "info@lakeshorehospital.example",
    description: "Community hospital serving the lakeside towns with internal medicine, pulmonology, dialysis and emergency care.",
    openTime: "00:00", closeTime: "23:59", openDays: [...ALL_DAYS], notes: "Emergency department open 24 hours",
    feeMin: 2200, feeMax: 6500, licenseIssue: "2019-12-01", licenseExpiryOffset: 6, status: "VERIFIED", createdMonthsAgo: 2, createdDay: 9,
  },
  {
    key: "westbrook", name: "Westbrook Skin & Laser Clinic", licenseNumber: "MHC-2108", facilityType: "PRIVATE_CLINIC", district: "westbrook", offset: [-0.003, 0.003],
    address: "88 Highway Plaza, Westbrook", phone: "+92 51 555 0108", email: "studio@westbrookskin.example",
    description: "Dermatology and aesthetic medicine clinic offering medical dermatology, minor skin surgery and laser therapy.",
    openTime: "10:00", closeTime: "20:00", openDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], notes: "Laser procedures by appointment only",
    feeMin: 2000, feeMax: 7000, licenseIssue: "2022-01-25", licenseExpiryOffset: 365, status: "VERIFIED", createdMonthsAgo: 2, createdDay: 22,
  },
  {
    key: "bone", name: "Northgate Bone & Joint Centre", licenseNumber: "MHC-2109", facilityType: "PRIVATE_CLINIC", district: "northgate", offset: [0.005, 0.002],
    address: "31 Park Lane, Northgate", phone: "+92 51 555 0109", email: "clinic@northgatebone.example",
    description: "Orthopaedic and physiotherapy centre with on-site X-ray, cast room and sports injury rehabilitation.",
    openTime: "09:00", closeTime: "18:00", openDays: [...WEEKDAYS], notes: "",
    feeMin: 2500, feeMax: 6000, licenseIssue: "2023-02-14", licenseExpiryOffset: 200, status: "VERIFIED", createdMonthsAgo: 1, createdDay: 7,
  },
  {
    key: "harbour", name: "Harbour View Polyclinic", licenseNumber: "MHC-2110", facilityType: "POLYCLINIC", district: "old-town", offset: [-0.005, 0.006],
    address: "4 Harbour View Road, Old Town", phone: "+92 51 555 0110", email: "admin@harbourviewpoly.example",
    description: "New polyclinic offering general medicine, endocrinology and diagnostic ultrasound in a single outpatient facility.",
    openTime: "08:00", closeTime: "20:00", openDays: [...WEEKDAYS], notes: "Opening this quarter",
    feeMin: 1500, feeMax: 3500, licenseIssue: `${YEAR}-01-15`, licenseExpiryOffset: 330, status: "PENDING", createdMonthsAgo: 0, createdDay: 12,
  },
  {
    key: "eastcare", name: "Eastfield Care Clinic", licenseNumber: "MHC-2111", facilityType: "PRIVATE_CLINIC", district: "eastfield", offset: [0.002, -0.004],
    address: "112 Canal Road, Eastfield", phone: "+92 51 555 0111", email: "contact@eastfieldcare.example",
    description: "Neighbourhood general practice and minor surgery clinic.",
    openTime: "09:00", closeTime: "18:00", openDays: [...WEEKDAYS], notes: "",
    feeMin: 1000, feeMax: 2500, licenseIssue: "2020-08-01", licenseExpiryOffset: -9, status: "EXPIRED",
    statusReason: "Facility license expired. Renewal verification required.", createdMonthsAgo: 1, createdDay: 19,
  },
  {
    key: "lakeswell", name: "Lakeshore Wellness Clinic", licenseNumber: "MHC-2112", facilityType: "PRIVATE_CLINIC", district: "lakeshore", offset: [-0.004, -0.005],
    address: "27 Shoreline Road, Lakeshore", phone: "+92 51 555 0112", email: "care@lakeshorewellness.example",
    description: "Lifestyle medicine, nutrition and general practice clinic.",
    openTime: "09:00", closeTime: "17:00", openDays: [...WEEKDAYS], notes: "",
    feeMin: 1200, feeMax: 2800, licenseIssue: "2021-05-10", licenseExpiryOffset: 140, status: "SUSPENDED",
    statusReason: "Suspended pending investigation into an unlicensed aesthetic procedure complaint (ref. RHA-2026-041).", createdMonthsAgo: 0, createdDay: 3,
  },
];

interface QualSeed {
  title: string;
  institution: string;
  country: string;
  year: number;
  status?: "PENDING" | "VERIFIED" | "REJECTED";
  note?: string;
}

interface DoctorSeed {
  fullName: string;
  gender: "MALE" | "FEMALE";
  dob: string;
  nationalIdType?: "NATIONAL_ID" | "PASSPORT";
  nationalId: string;
  phone: string;
  email?: string;
  account?: { email: string; name?: string };
  specialization: string;
  subSpecialties?: string[];
  bio: string;
  languages: string[];
  years: number;
  licenseNumber: string;
  licenseIssue: string;
  licenseExpiryOffset: number;
  accepting?: boolean;
  status: "VERIFIED" | "PENDING" | "REJECTED" | "SUSPENDED" | "EXPIRED";
  statusReason?: string;
  checks?: { identity?: boolean; license?: boolean };
  quals: QualSeed[];
  affiliations?: Array<{ clinic: string; role: "OWNER" | "VISITING_CONSULTANT" | "FULL_TIME_PRACTITIONER"; days?: string[]; start?: string; end?: string; active?: boolean }>;
  createdMonthsAgo: number;
  createdDay: number;
}

const D = (
  title: string,
  institution: string,
  country: string,
  year: number,
  status: QualSeed["status"] = "VERIFIED",
  note?: string,
): QualSeed => ({
  title, institution, country, year, status, note,
});

const DOCTORS: DoctorSeed[] = [
  // ── Verified ───────────────────────────────────────────────────────────────
  {
    fullName: "Dr. Ayesha Khan", gender: "FEMALE", dob: "1984-06-14", nationalId: "35202-4183056-2", phone: "+92 300 555 1001",
    email: "ayesha.khan@medreg.health", account: { email: "doctor@medreg.health" },
    specialization: "Cardiology", subSpecialties: ["Interventional Cardiology", "Heart Failure"],
    bio: "Consultant cardiologist with 15 years of experience in interventional cardiology, preventive heart care and women's cardiovascular health. Leads the cath lab at Meridian Heart Institute and runs a preventive cardiology clinic at Cedar Hills.",
    languages: ["English", "Urdu"], years: 15, licenseNumber: "PMDC-4821", licenseIssue: "2016-03-01", licenseExpiryOffset: 9,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "King Edward Medical University", "Pakistan", 2008), D("FCPS (Cardiology)", "College of Physicians & Surgeons", "Pakistan", 2015)],
    affiliations: [
      { clinic: "heart", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Thu"], start: "09:00", end: "15:00" },
      { clinic: "cedar", role: "VISITING_CONSULTANT", days: ["Wed", "Fri"], start: "16:00", end: "20:00" },
    ],
    createdMonthsAgo: 5, createdDay: 6,
  },
  {
    fullName: "Dr. Bilal Ahmed", gender: "MALE", dob: "1979-11-02", nationalId: "35202-1938472-5", phone: "+92 300 555 1002",
    specialization: "Orthopedics", subSpecialties: ["Sports Medicine", "Joint Replacement"],
    bio: "Orthopaedic surgeon specialising in arthroscopic sports surgery, knee and hip replacement, and complex trauma. Team physician for regional athletics.",
    languages: ["English", "Urdu", "Punjabi"], years: 18, licenseNumber: "PMDC-4102", licenseIssue: "2014-08-20", licenseExpiryOffset: 160,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Punjab Medical College", "Pakistan", 2003), D("FCPS (Orthopaedics)", "College of Physicians & Surgeons", "Pakistan", 2012)],
    affiliations: [{ clinic: "bone", role: "OWNER", days: ["Mon", "Wed", "Fri"], start: "09:00", end: "17:00" }],
    createdMonthsAgo: 5, createdDay: 22,
  },
  {
    fullName: "Dr. Sana Javed", gender: "FEMALE", dob: "1988-02-27", nationalId: "35202-7740119-8", phone: "+92 300 555 1003",
    specialization: "Dermatology", subSpecialties: ["Cosmetic Dermatology", "Paediatric Dermatology"],
    bio: "Dermatologist focused on acne, pigmentation, hair loss and laser dermatology. Runs a dedicated paediatric eczema clinic every Saturday.",
    languages: ["English", "Urdu"], years: 10, licenseNumber: "PMDC-5203", licenseIssue: "2018-01-10", licenseExpiryOffset: 290,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Aga Khan University", "Pakistan", 2011), D("FCPS (Dermatology)", "College of Physicians & Surgeons", "Pakistan", 2017)],
    affiliations: [{ clinic: "westbrook", role: "OWNER", days: ["Mon", "Tue", "Thu", "Sat"], start: "10:00", end: "18:00" }],
    createdMonthsAgo: 4, createdDay: 8,
  },
  {
    fullName: "Dr. Usman Ghani", gender: "MALE", dob: "1986-09-21", nationalId: "35202-5529841-3", phone: "+92 300 555 1004",
    specialization: "Pediatrics", subSpecialties: ["Neonatology", "Paediatric Asthma"],
    bio: "Paediatrician with a special interest in newborn care, childhood asthma and developmental assessments. Known for calm, family-centred consultations.",
    languages: ["English", "Urdu", "Pashto"], years: 12, licenseNumber: "PMDC-4304", licenseIssue: "2017-04-18", licenseExpiryOffset: 210,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Khyber Medical College", "Pakistan", 2009), D("FCPS (Paediatrics)", "College of Physicians & Surgeons", "Pakistan", 2016)],
    affiliations: [{ clinic: "southbank", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed", "Thu"], start: "09:00", end: "15:00" }],
    createdMonthsAgo: 4, createdDay: 19,
  },
  {
    fullName: "Dr. Fatima Noor", gender: "FEMALE", dob: "1982-04-05", nationalId: "35202-3001129-4", phone: "+92 300 555 1005",
    specialization: "Obstetrics & Gynecology", subSpecialties: ["Maternal Medicine", "Laparoscopic Surgery"],
    bio: "Obstetrician and gynaecologist providing antenatal care, high-risk pregnancy management and minimally invasive gynaecological surgery.",
    languages: ["English", "Urdu"], years: 16, licenseNumber: "PMDC-4005", licenseIssue: "2013-07-01", licenseExpiryOffset: 230,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Fatima Jinnah Medical University", "Pakistan", 2005), D("MRCOG", "Royal College of Obstetricians & Gynaecologists", "United Kingdom", 2013)],
    affiliations: [
      { clinic: "southbank", role: "OWNER", days: ["Tue", "Wed", "Fri"], start: "10:00", end: "18:00" },
      { clinic: "cedar", role: "VISITING_CONSULTANT", days: ["Mon"], start: "14:00", end: "18:00" },
    ],
    createdMonthsAgo: 5, createdDay: 11,
  },
  {
    fullName: "Dr. Hamza Sheikh", gender: "MALE", dob: "1983-12-09", nationalId: "35202-6612093-7", phone: "+92 300 555 1006",
    specialization: "Neurology", subSpecialties: ["Stroke Medicine", "Epilepsy"],
    bio: "Neurologist leading the stroke response pathway at Meridian Heart Institute, with clinics for headache, epilepsy and movement disorders.",
    languages: ["English", "Urdu"], years: 14, licenseNumber: "PMDC-4606", licenseIssue: "2015-05-12", licenseExpiryOffset: 175,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Allama Iqbal Medical College", "Pakistan", 2006), D("FCPS (Neurology)", "College of Physicians & Surgeons", "Pakistan", 2014)],
    affiliations: [{ clinic: "heart", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed", "Thu"], start: "08:00", end: "14:00" }],
    createdMonthsAgo: 4, createdDay: 2,
  },
  {
    fullName: "Dr. Zainab Raza", gender: "FEMALE", dob: "1990-07-30", nationalId: "35202-8851203-1", phone: "+92 300 555 1007",
    specialization: "General Medicine", subSpecialties: ["Diabetes & Metabolism", "Women's Health"],
    bio: "Family physician providing continuity of care for adults, with special clinics for diabetes, hypertension and preventive health screening.",
    languages: ["English", "Urdu", "Punjabi"], years: 8, licenseNumber: "PMDC-5507", licenseIssue: "2019-09-01", licenseExpiryOffset: 250,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Services Institute of Medical Sciences", "Pakistan", 2013), D("MRCP (UK)", "Royal College of Physicians", "United Kingdom", 2018)],
    affiliations: [{ clinic: "riverside", role: "OWNER", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start: "09:00", end: "17:00" }],
    createdMonthsAgo: 3, createdDay: 12,
  },
  {
    fullName: "Dr. Maryam Siddiqui", gender: "FEMALE", dob: "1985-03-18", nationalId: "35202-2273841-9", phone: "+92 300 555 1008",
    specialization: "Psychiatry", subSpecialties: ["Adult Psychiatry", "Cognitive Behavioural Therapy"],
    bio: "Consultant psychiatrist offering evidence-based care for anxiety, depression, ADHD and sleep disorders. Currently practising through teleconsultation and referrals while establishing a clinic.",
    languages: ["English", "Urdu"], years: 11, licenseNumber: "PMDC-5808", licenseIssue: "2017-10-05", licenseExpiryOffset: 270,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Dow Medical College", "Pakistan", 2008), D("MRCPsych", "Royal College of Psychiatrists", "United Kingdom", 2016)],
    affiliations: [],
    createdMonthsAgo: 3, createdDay: 25,
  },
  {
    fullName: "Dr. Tariq Mehmood", gender: "MALE", dob: "1975-01-12", nationalId: "35202-1194028-6", phone: "+92 300 555 1009",
    specialization: "Ophthalmology", subSpecialties: ["Cataract Surgery", "Glaucoma"],
    bio: "Ophthalmologist with 20 years of experience in phacoemulsification cataract surgery, glaucoma management and diabetic eye screening.",
    languages: ["English", "Urdu"], years: 20, licenseNumber: "PMDC-3909", licenseIssue: "2011-03-15", licenseExpiryOffset: 130,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Nishtar Medical University", "Pakistan", 1999), D("FCPS (Ophthalmology)", "College of Physicians & Surgeons", "Pakistan", 2008)],
    affiliations: [{ clinic: "oldtown", role: "VISITING_CONSULTANT", days: ["Mon", "Wed", "Sat"], start: "17:00", end: "21:00" }],
    createdMonthsAgo: 2, createdDay: 4,
  },
  {
    fullName: "Dr. Hina Aslam", gender: "FEMALE", dob: "1987-08-08", nationalId: "35202-9384720-2", phone: "+92 300 555 1010",
    specialization: "ENT", subSpecialties: ["Rhinology", "Paediatric ENT"],
    bio: "Ear, nose and throat surgeon treating sinus disease, hearing loss, tonsillar disorders and paediatric ENT conditions.",
    languages: ["English", "Urdu"], years: 11, licenseNumber: "PMDC-5110", licenseIssue: "2016-06-20", licenseExpiryOffset: 190,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Rawalpindi Medical University", "Pakistan", 2010), D("FCPS (ENT)", "College of Physicians & Surgeons", "Pakistan", 2016)],
    affiliations: [{ clinic: "oldtown", role: "FULL_TIME_PRACTITIONER", days: ["Tue", "Thu", "Fri"], start: "15:00", end: "21:00" }],
    createdMonthsAgo: 2, createdDay: 14,
  },
  {
    fullName: "Dr. Kamran Yousaf", gender: "MALE", dob: "1980-10-25", nationalId: "35202-7019283-5", phone: "+92 300 555 1011",
    specialization: "Cardiology", subSpecialties: ["Electrophysiology", "Preventive Cardiology"],
    bio: "Cardiologist with expertise in arrhythmia management and cardiac imaging. Runs rapid-access chest pain and hypertension clinics.",
    languages: ["English", "Urdu"], years: 16, licenseNumber: "PMDC-4511", licenseIssue: "2013-11-11", licenseExpiryOffset: 320,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "King Edward Medical University", "Pakistan", 2004), D("FCPS (Cardiology)", "College of Physicians & Surgeons", "Pakistan", 2012)],
    affiliations: [
      { clinic: "heart", role: "FULL_TIME_PRACTITIONER", days: ["Wed", "Thu", "Fri"], start: "09:00", end: "16:00" },
      { clinic: "eastfield", role: "VISITING_CONSULTANT", days: ["Sat"], start: "10:00", end: "14:00" },
    ],
    createdMonthsAgo: 2, createdDay: 20,
  },
  {
    fullName: "Dr. Rabia Malik", gender: "FEMALE", dob: "1986-05-16", nationalId: "35202-4810293-3", phone: "+92 300 555 1012",
    specialization: "Endocrinology", subSpecialties: ["Thyroid Disorders", "Obesity Medicine"],
    bio: "Endocrinologist managing diabetes, thyroid disease, osteoporosis and hormonal disorders, with a multidisciplinary obesity clinic.",
    languages: ["English", "Urdu"], years: 12, licenseNumber: "PMDC-5312", licenseIssue: "2017-02-14", licenseExpiryOffset: 22,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Quaid-e-Azam Medical College", "Pakistan", 2009), D("FCPS (Endocrinology)", "College of Physicians & Surgeons", "Pakistan", 2016)],
    affiliations: [{ clinic: "cedar", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Thu"], start: "09:00", end: "15:00" }],
    createdMonthsAgo: 1, createdDay: 5,
  },
  {
    fullName: "Dr. Salman Iqbal", gender: "MALE", dob: "1978-02-11", nationalId: "35202-3320918-7", phone: "+92 300 555 1013",
    specialization: "General Surgery", subSpecialties: ["Laparoscopic Surgery", "Hepatobiliary Surgery"],
    bio: "General surgeon performing laparoscopic gallbladder, hernia and colorectal procedures with an enhanced recovery pathway.",
    languages: ["English", "Urdu", "Punjabi"], years: 19, licenseNumber: "PMDC-4013", licenseIssue: "2012-08-01", licenseExpiryOffset: 280,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "King Edward Medical University", "Pakistan", 2002), D("FRCS", "Royal College of Surgeons of Edinburgh", "United Kingdom", 2011)],
    affiliations: [
      { clinic: "heart", role: "VISITING_CONSULTANT", days: ["Mon", "Thu"], start: "10:00", end: "14:00" },
      { clinic: "cedar", role: "FULL_TIME_PRACTITIONER", days: ["Tue", "Wed", "Fri"], start: "09:00", end: "16:00" },
    ],
    createdMonthsAgo: 1, createdDay: 14,
  },
  {
    fullName: "Dr. Nadia Chaudhry", gender: "FEMALE", dob: "1984-09-03", nationalId: "35202-5821047-4", phone: "+92 300 555 1014",
    specialization: "Pulmonology", subSpecialties: ["Sleep Medicine", "Interventional Pulmonology"],
    bio: "Chest physician running asthma, COPD and sleep apnoea services, with bronchoscopy and pulmonary function testing at Lakeshore Community Hospital.",
    languages: ["English", "Urdu"], years: 13, licenseNumber: "PMDC-4914", licenseIssue: "2015-01-19", licenseExpiryOffset: 140,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Punjab Medical College", "Pakistan", 2007), D("FCPS (Pulmonology)", "College of Physicians & Surgeons", "Pakistan", 2014)],
    affiliations: [{ clinic: "lakeshore", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed", "Thu"], start: "08:00", end: "14:00" }],
    createdMonthsAgo: 1, createdDay: 21,
  },
  {
    fullName: "Dr. Adeel Abbas", gender: "MALE", dob: "1982-12-19", nationalId: "35202-1284736-8", phone: "+92 300 555 1015",
    specialization: "Urology", subSpecialties: ["Endourology", "Kidney Stone Disease"],
    bio: "Urologist offering laser stone surgery, prostate assessment and minimally invasive urological procedures.",
    languages: ["English", "Urdu"], years: 14, licenseNumber: "PMDC-4715", licenseIssue: "2014-04-02", licenseExpiryOffset: 95,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Army Medical College", "Pakistan", 2005), D("FCPS (Urology)", "College of Physicians & Surgeons", "Pakistan", 2013)],
    affiliations: [{ clinic: "cedar", role: "VISITING_CONSULTANT", days: ["Wed", "Sat"], start: "10:00", end: "14:00" }],
    createdMonthsAgo: 1, createdDay: 27,
  },
  {
    fullName: "Dr. Saima Bashir", gender: "FEMALE", dob: "1989-01-24", nationalId: "35202-6291038-6", phone: "+92 300 555 1016",
    specialization: "Rheumatology", subSpecialties: ["Autoimmune Disease", "Osteoporosis"],
    bio: "Rheumatologist treating rheumatoid arthritis, lupus, gout and osteoporosis with a nurse-led biologics monitoring clinic.",
    languages: ["English", "Urdu"], years: 9, licenseNumber: "PMDC-5616", licenseIssue: "2019-03-11", licenseExpiryOffset: 360,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Dow Medical College", "Pakistan", 2012), D("FCPS (Rheumatology)", "College of Physicians & Surgeons", "Pakistan", 2018)],
    affiliations: [{ clinic: "riverside", role: "VISITING_CONSULTANT", days: ["Wed", "Fri"], start: "15:00", end: "19:00" }],
    createdMonthsAgo: 0, createdDay: 3,
  },
  {
    fullName: "Dr. Waqar Haider", gender: "MALE", dob: "1977-06-07", nationalId: "35202-8547102-1", phone: "+92 300 555 1017",
    specialization: "Gastroenterology", subSpecialties: ["Hepatology", "Endoscopy"],
    bio: "Gastroenterologist and endoscopist providing colon cancer screening, hepatitis care and inflammatory bowel disease clinics.",
    languages: ["English", "Urdu"], years: 18, licenseNumber: "PMDC-4217", licenseIssue: "2012-02-27", licenseExpiryOffset: 115,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "King Edward Medical University", "Pakistan", 2001), D("FCPS (Gastroenterology)", "College of Physicians & Surgeons", "Pakistan", 2010)],
    affiliations: [
      { clinic: "oldtown", role: "VISITING_CONSULTANT", days: ["Tue", "Sat"], start: "17:00", end: "21:00" },
      { clinic: "eastfield", role: "VISITING_CONSULTANT", days: ["Thu"], start: "10:00", end: "14:00" },
    ],
    createdMonthsAgo: 0, createdDay: 7,
  },
  {
    fullName: "Dr. Areeba Shah", gender: "FEMALE", dob: "1986-04-28", nationalId: "35202-3948571-2", phone: "+92 300 555 1018",
    specialization: "Oncology", subSpecialties: ["Medical Oncology", "Breast Cancer"],
    bio: "Medical oncologist leading systemic therapy planning and survivorship care, with a weekly multidisciplinary tumour board.",
    languages: ["English", "Urdu"], years: 11, licenseNumber: "PMDC-5018", licenseIssue: "2017-08-03", licenseExpiryOffset: 27,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Aga Khan University", "Pakistan", 2009), D("FCPS (Medical Oncology)", "College of Physicians & Surgeons", "Pakistan", 2016)],
    affiliations: [{ clinic: "heart", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed"], start: "10:00", end: "16:00" }],
    createdMonthsAgo: 0, createdDay: 10,
  },
  {
    fullName: "Dr. Danish Riaz", gender: "MALE", dob: "1981-08-15", nationalId: "35202-7391046-3", phone: "+92 300 555 1019",
    specialization: "Nephrology", subSpecialties: ["Dialysis", "Hypertension"],
    bio: "Nephrologist overseeing the dialysis unit at Lakeshore Community Hospital and running chronic kidney disease clinics.",
    languages: ["English", "Urdu"], years: 15, licenseNumber: "PMDC-4419", licenseIssue: "2013-05-22", licenseExpiryOffset: 205,
    status: "VERIFIED", checks: { identity: true, license: true },
    quals: [D("MBBS", "Punjab Medical College", "Pakistan", 2004), D("FCPS (Nephrology)", "College of Physicians & Surgeons", "Pakistan", 2012)],
    affiliations: [
      { clinic: "lakeshore", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start: "08:00", end: "15:00" },
      { clinic: "eastfield", role: "VISITING_CONSULTANT", days: ["Sat"], start: "09:00", end: "13:00" },
    ],
    createdMonthsAgo: 0, createdDay: 16,
  },
  // ── Pending ────────────────────────────────────────────────────────────────
  {
    fullName: "Dr. Hassan Ali", gender: "MALE", dob: "1991-10-08", nationalId: "35202-1957382-4", phone: "+92 300 555 1020",
    email: "dr.hassan@medreg.health", account: { email: "dr.hassan@medreg.health" },
    specialization: "General Medicine", subSpecialties: ["Emergency Medicine"],
    bio: "Internal medicine physician with seven years of emergency and acute medicine experience, joining Old Town Polyclinic.",
    languages: ["English", "Urdu"], years: 7, licenseNumber: "PMDC-5720", licenseIssue: "2020-02-10", licenseExpiryOffset: 300,
    status: "PENDING", checks: { identity: true, license: false },
    quals: [D("MBBS", "Rawalpindi Medical University", "Pakistan", 2014, "VERIFIED"), D("MRCP (UK)", "Royal College of Physicians", "United Kingdom", 2019, "PENDING")],
    affiliations: [{ clinic: "oldtown", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed", "Thu", "Fri"], start: "15:00", end: "21:00" }],
    createdMonthsAgo: 0, createdDay: 21,
  },
  {
    fullName: "Dr. Mahnoor Tariq", gender: "FEMALE", dob: "1993-02-19", nationalId: "35202-4839201-7", phone: "+92 300 555 1021",
    specialization: "Pediatrics", subSpecialties: ["Paediatric Emergency"],
    bio: "Paediatrician completing a neonatology fellowship, applying to join the Southbank paediatric rota.",
    languages: ["English", "Urdu"], years: 5, licenseNumber: "PMDC-6121", licenseIssue: "2021-07-01", licenseExpiryOffset: 340,
    status: "PENDING", checks: { identity: false, license: false },
    quals: [D("MBBS", "Services Institute of Medical Sciences", "Pakistan", 2016, "PENDING"), D("FCPS Part II (Paediatrics)", "College of Physicians & Surgeons", "Pakistan", 2023, "PENDING")],
    affiliations: [{ clinic: "southbank", role: "FULL_TIME_PRACTITIONER", days: ["Mon", "Tue", "Wed"], start: "14:00", end: "19:00" }],
    createdMonthsAgo: 0, createdDay: 22,
  },
  {
    fullName: "Dr. Faizan Akram", gender: "MALE", dob: "1987-11-27", nationalId: "AB4829103", nationalIdType: "PASSPORT", phone: "+92 300 555 1022",
    specialization: "Anesthesiology", subSpecialties: ["Critical Care", "Regional Anaesthesia"],
    bio: "Consultant anaesthetist returning from the United Kingdom with ten years of critical care and perioperative medicine.",
    languages: ["English", "Urdu"], years: 10, licenseNumber: "PMDC-5922", licenseIssue: "2025-09-01", licenseExpiryOffset: 280,
    status: "PENDING", checks: { identity: true, license: true },
    quals: [D("MBBS", "University of Manchester", "United Kingdom", 2011, "PENDING"), D("FRCA", "Royal College of Anaesthetists", "United Kingdom", 2018, "PENDING")],
    affiliations: [{ clinic: "heart", role: "VISITING_CONSULTANT", days: ["Wed", "Fri"], start: "08:00", end: "14:00" }],
    createdMonthsAgo: 0, createdDay: 23,
  },
  {
    fullName: "Dr. Kiran Shahid", gender: "FEMALE", dob: "1988-06-22", nationalId: "35202-7109384-5", phone: "+92 300 555 1023",
    specialization: "Radiology", subSpecialties: ["Musculoskeletal Imaging", "Breast Imaging"],
    bio: "Diagnostic radiologist with sub-specialty training in musculoskeletal and breast imaging, applying to join Eastfield Diagnostics.",
    languages: ["English", "Urdu"], years: 9, licenseNumber: "PMDC-6023", licenseIssue: "2020-11-12", licenseExpiryOffset: 250,
    status: "PENDING", checks: { identity: false, license: true },
    quals: [D("MBBS", "Aga Khan University", "Pakistan", 2012, "VERIFIED"), D("FCPS (Radiology)", "College of Physicians & Surgeons", "Pakistan", 2020, "PENDING")],
    affiliations: [{ clinic: "eastfield", role: "VISITING_CONSULTANT", days: ["Mon", "Tue", "Wed", "Thu"], start: "09:00", end: "17:00" }],
    createdMonthsAgo: 0, createdDay: 24,
  },
  // ── Rejected ───────────────────────────────────────────────────────────────
  {
    fullName: "Dr. Junaid Anwar", gender: "MALE", dob: "1985-03-02", nationalId: "35202-2019384-9", phone: "+92 300 555 1024",
    specialization: "General Medicine",
    bio: "General practitioner who applied with an expired licence certificate.",
    languages: ["English", "Urdu"], years: 10, licenseNumber: "PMDC-3824", licenseIssue: "2012-01-01", licenseExpiryOffset: 44,
    status: "REJECTED", statusReason: "The uploaded medical licence expired last year and the council registration could not be verified. Renew the licence and submit a new application.",
    checks: { identity: false, license: false },
    quals: [D("MBBS", "Bahria University Medical & Dental College", "Pakistan", 2009, "REJECTED", "Certificate did not match the licence record.")],
    affiliations: [], createdMonthsAgo: 0, createdDay: 15,
  },
  {
    fullName: "Dr. Sidra Kanwal", gender: "FEMALE", dob: "1990-12-12", nationalId: "35202-8472910-1", phone: "+92 300 555 1025",
    specialization: "Dermatology",
    bio: "Aesthetic practitioner applying for dermatology registration; credentials could not be confirmed with the issuing institution.",
    languages: ["English", "Urdu"], years: 6, licenseNumber: "PMDC-6325", licenseIssue: "2022-06-01", licenseExpiryOffset: 310,
    status: "REJECTED", statusReason: "The dermatology diploma could not be verified with the issuing institution. Please upload notarised copies.",
    checks: { identity: true, license: false },
    quals: [D("MBBS", "Shifa College of Medicine", "Pakistan", 2013, "REJECTED", "Degree attestation missing."), D("Diploma in Aesthetic Dermatology", "International Aesthetic Academy", "United Arab Emirates", 2020, "REJECTED", "Issuing institution not recognised by the council.")],
    affiliations: [], createdMonthsAgo: 0, createdDay: 18,
  },
  // ── Suspended ──────────────────────────────────────────────────────────────
  {
    fullName: "Dr. Arslan Mahmood", gender: "MALE", dob: "1980-07-04", nationalId: "35202-4710293-6", phone: "+92 300 555 1026",
    specialization: "General Surgery",
    bio: "Surgeon with a broad general surgery practice including emergency laparotomy and trauma care.",
    languages: ["English", "Urdu"], years: 15, licenseNumber: "PMDC-4526", licenseIssue: "2013-01-20", licenseExpiryOffset: 170,
    status: "SUSPENDED", statusReason: "Temporary suspension pending a fitness-to-practise review (ref. RHA-2026-018). Contact the Authority before making changes.",
    checks: { identity: true, license: true },
    quals: [D("MBBS", "King Edward Medical University", "Pakistan", 2003), D("FCPS (General Surgery)", "College of Physicians & Surgeons", "Pakistan", 2012)],
    affiliations: [{ clinic: "eastcare", role: "VISITING_CONSULTANT", days: ["Tue", "Thu"], start: "10:00", end: "14:00", active: false }],
    createdMonthsAgo: 4, createdDay: 27,
  },
  // ── Expired ────────────────────────────────────────────────────────────────
  {
    fullName: "Dr. Shahid Abbasi", gender: "MALE", dob: "1976-09-17", nationalId: "35202-9041736-3", phone: "+92 300 555 1027",
    specialization: "Cardiology", subSpecialties: ["Heart Failure"],
    bio: "Cardiologist with a long-standing heart failure clinic; licence renewal is pending with the council.",
    languages: ["English", "Urdu"], years: 21, licenseNumber: "PMDC-3727", licenseIssue: "2010-09-01", licenseExpiryOffset: -15,
    status: "EXPIRED", statusReason: "Medical license expired. Renewal verification required.",
    checks: { identity: true, license: true },
    quals: [D("MBBS", "Sindh Medical College", "Pakistan", 2000), D("FCPS (Cardiology)", "College of Physicians & Surgeons", "Pakistan", 2009)],
    affiliations: [{ clinic: "heart", role: "VISITING_CONSULTANT", days: ["Fri"], start: "14:00", end: "18:00", active: false }],
    createdMonthsAgo: 2, createdDay: 1,
  },
  {
    fullName: "Dr. Amna Perveen", gender: "FEMALE", dob: "1983-05-09", nationalId: "35202-5620194-8", phone: "+92 300 555 1028",
    specialization: "Obstetrics & Gynecology",
    bio: "Gynaecologist providing antenatal and postnatal care in Southbank.",
    languages: ["English", "Urdu"], years: 13, licenseNumber: "PMDC-5028", licenseIssue: "2015-04-01", licenseExpiryOffset: -42,
    status: "EXPIRED", statusReason: "Medical license expired. Renewal verification required.",
    checks: { identity: true, license: true },
    quals: [D("MBBS", "Fatima Jinnah Medical University", "Pakistan", 2006), D("FCPS (Obstetrics & Gynaecology)", "College of Physicians & Surgeons", "Pakistan", 2014)],
    affiliations: [{ clinic: "southbank", role: "VISITING_CONSULTANT", days: ["Mon", "Wed"], start: "10:00", end: "14:00", active: false }],
    createdMonthsAgo: 3, createdDay: 15,
  },
];

// ─── Seed ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("› Clearing existing registry data…");
  // AuditLog is append-only (UPDATE/DELETE/TRUNCATE blocked by trigger). A full
  // demo reseed runs as the table owner and lifts the user triggers only for
  // this reset, re-enabling them immediately afterwards.
  await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" DISABLE TRIGGER USER');
  try {
    await prisma.$executeRawUnsafe(
      'TRUNCATE TABLE "AuditLog", "Notification", "Document", "DoctorClinic", "Qualification", "Clinic", "Doctor", "User", "District", "Counter" RESTART IDENTITY CASCADE',
    );
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" ENABLE TRIGGER USER');
  }
  await deleteStoragePrefix("seed");

  const adminPasswordHash = await bcrypt.hash("Admin@12345", 10);
  const officerPasswordHash = await bcrypt.hash("Officer@12345", 10);
  const doctorPasswordHash = await bcrypt.hash("Doctor@12345", 10);

  // ── Users ────────────────────────────────────────────────────────────────
  const admin = await prisma.user.create({
    data: {
      email: "admin@medreg.health", passwordHash: adminPasswordHash, name: "Dr. Imran Qureshi", role: "SUPER_ADMIN", phone: "+92 51 555 0001",
      lastLoginAt: addDays(now, -1), createdAt: monthsAgo(6, 1),
    },
  });
  const officer = await prisma.user.create({
    data: {
      email: "officer@medreg.health", passwordHash: officerPasswordHash, name: "Sana Tariq", role: "REGISTRATION_OFFICER", phone: "+92 51 555 0002",
      lastLoginAt: addDays(now, -2), createdAt: monthsAgo(6, 2),
    },
  });
  console.log("› Seeded staff accounts");

  // ── Districts ────────────────────────────────────────────────────────────
  const districtBySlug = new Map<string, { id: string; name: string; latitude: number; longitude: number }>();
  for (const d of DISTRICTS) {
    const created = await prisma.district.create({
      data: {
        name: d.name, slug: d.slug, city: d.city, region: REGION_NAME, description: d.description,
        latitude: d.lat, longitude: d.lng, isActive: true, createdAt: monthsAgo(6, 1),
      },
    });
    districtBySlug.set(d.slug, { id: created.id, name: created.name, latitude: d.lat, longitude: d.lng });
  }
  console.log(`› Seeded ${DISTRICTS.length} districts`);

  const auditRows: Prisma.AuditLogCreateManyInput[] = [];
  const pushAudit = (row: {
    at: Date; actorId?: string | null; actorName: string; actorRole: string; action: string;
    entityType: string; entityId: string; summary: string; metadata?: Prisma.InputJsonValue;
  }) => {
    auditRows.push({
      createdAt: row.at, actorId: row.actorId ?? null, actorName: row.actorName, actorRole: row.actorRole,
      action: row.action, entityType: row.entityType, entityId: row.entityId, summary: row.summary,
      metadata: row.metadata ?? {}, ipAddress: "127.0.0.1", userAgent: "MedRegistry seed",
    });
  };

  // ── Clinics ──────────────────────────────────────────────────────────────
  const clinicByName = new Map<string, { id: string; name: string; registrationNumber: string }>();
  let clinicSeq = 0;
  for (const c of CLINICS) {
    clinicSeq += 1;
    const district = districtBySlug.get(c.district)!;
    const createdAt = monthsAgo(c.createdMonthsAgo, c.createdDay);
    const verifiedAt = addDays(createdAt, 3 + (clinicSeq % 5));
    const isResolved = c.status !== "PENDING";
    const registrationNumber = `CLN-${YEAR}-${String(clinicSeq).padStart(4, "0")}`;
    const licenseIssueDate = new Date(`${c.licenseIssue}T00:00:00.000Z`);
    const licenseExpiryDate = addDays(today, c.licenseExpiryOffset);

    const suffix = String(clinicSeq).padStart(3, "0");
    const pdf = await makePdf({
      heading: "Facility License",
      title: c.name,
      palette: clinicSeq % 3,
      stamp: "VALID",
      lines: [
        `Facility::${c.name}`,
        `Facility license::${c.licenseNumber}`,
        `Registration no.::${registrationNumber}`,
        `District::${district.name}, ${REGION_NAME}`,
        `Valid from::${iso(licenseIssueDate)}`,
        `Valid until::${iso(licenseExpiryDate)}`,
      ],
    });
    const stored = await writePdf("clinics", `${suffix}-${c.key}-license`, pdf);

    const clinic = await prisma.clinic.create({
      data: {
        registrationNumber, name: c.name, licenseNumber: c.licenseNumber, facilityType: c.facilityType,
        districtId: district.id, address: c.address,
        latitude: district.latitude + c.offset[0], longitude: district.longitude + c.offset[1],
        phone: c.phone, email: c.email, description: c.description,
        operatingHours: { openTime: c.openTime, closeTime: c.closeTime, days: c.openDays, notes: c.notes ?? "" },
        consultationFeeMin: c.feeMin, consultationFeeMax: c.feeMax,
        licenseIssueDate, licenseExpiryDate,
        verificationStatus: c.status, statusReason: c.statusReason ?? null,
        submittedAt: createdAt, createdAt,
        licenseVerifiedAt: isResolved ? verifiedAt : null,
        licenseVerifiedById: isResolved ? admin.id : null,
        reviewedAt: isResolved && c.status !== "EXPIRED" ? verifiedAt : null,
        reviewedById: isResolved && c.status !== "EXPIRED" ? admin.id : null,
        createdById: officer.id,
        documents: {
          create: [{
            type: "CLINIC_LICENSE", title: `${c.name} facility license`, ...stored, uploadedById: officer.id, createdAt,
          }],
        },
      },
    });
    clinicByName.set(c.key, { id: clinic.id, name: clinic.name, registrationNumber });

    pushAudit({
      at: createdAt, actorId: officer.id, actorName: officer.name, actorRole: officer.role, action: "CLINIC_CREATED",
      entityType: "Clinic", entityId: clinic.id,
      summary: `${c.name} (${registrationNumber}) was registered and submitted for facility verification.`,
      metadata: { registrationNumber, facilityType: c.facilityType, districtId: district.id },
    });
    if (c.status === "VERIFIED") {
      pushAudit({
        at: verifiedAt, actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "CLINIC_APPROVED",
        entityType: "Clinic", entityId: clinic.id,
        summary: `${c.name} (${registrationNumber}) approved and published in the public directory.`,
        metadata: { from: "PENDING", to: "VERIFIED" },
      });
    } else if (c.status === "SUSPENDED") {
      pushAudit({
        at: addDays(now, -1), actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "CLINIC_SUSPENDED",
        entityType: "Clinic", entityId: clinic.id, summary: `${c.name} (${registrationNumber}) suspended and hidden from the public directory.`,
        metadata: { from: "VERIFIED", to: "SUSPENDED", note: c.statusReason },
      });
    } else if (c.status === "EXPIRED") {
      pushAudit({
        at: addDays(licenseExpiryDate, 0), actorId: null, actorName: "System (expiry monitor)", actorRole: "SYSTEM",
        action: "CLINIC_LICENSE_EXPIRED", entityType: "Clinic", entityId: clinic.id,
        summary: `${c.name}'s facility license expired and the clinic was hidden from the public directory.`,
        metadata: { previousStatus: "VERIFIED", newStatus: "EXPIRED", licenseExpiryDate: iso(licenseExpiryDate) },
      });
    }
    // Admin notification for pending clinic applications
    if (c.status === "PENDING") {
      await prisma.notification.create({
        data: {
          audience: "ADMINS", type: "APPLICATION_SUBMITTED", title: "New clinic application",
          message: `${c.name} (${registrationNumber}) was submitted for facility verification.`,
          entityType: "Clinic", entityId: clinic.id, actionUrl: `/admin/clinics/${clinic.id}`, severity: "info",
          createdAt, dedupeKey: `seed:clinic-pending:${clinic.id}`,
        },
      });
    }
  }
  console.log(`› Seeded ${CLINICS.length} clinics`);

  // ── Doctors ──────────────────────────────────────────────────────────────
  const doctorByName = new Map<string, { id: string; userId: string | null; name: string }>();
  let doctorSeq = 0;

  for (const d of DOCTORS) {
    doctorSeq += 1;
    const createdAt = monthsAgo(d.createdMonthsAgo, d.createdDay);
    const reviewedAt = addDays(createdAt, 2 + (doctorSeq % 4));
    const registrationNumber = `DOC-${YEAR}-${String(doctorSeq).padStart(4, "0")}`;
    const suffix = String(doctorSeq).padStart(3, "0");
    const id = protectNationalId(d.nationalId);
    const licenseIssueDate = new Date(`${d.licenseIssue}T00:00:00.000Z`);
    const licenseExpiryDate = addDays(today, d.licenseExpiryOffset);
    const isResolved = d.status !== "PENDING";
    const identityOk = d.checks?.identity ?? false;
    const licenseOk = d.checks?.license ?? false;

    let portalUser: { id: string; email: string } | null = null;
    if (d.account) {
      portalUser = await prisma.user.create({
        data: {
          email: d.account.email, passwordHash: doctorPasswordHash, name: d.fullName, role: "DOCTOR", phone: d.phone,
          lastLoginAt: addDays(now, -1), createdAt,
        },
        select: { id: true, email: true },
      });
    }

    const nidPdf = await makePdf({
      heading: d.nationalIdType === "PASSPORT" ? "Passport Bio Page" : "National Identity Card",
      title: d.fullName, palette: 1, stamp: "VERIFIED",
      lines: [
        `Full name::${d.fullName}`,
        `Document no.::${d.nationalId}`,
        `Date of birth::${d.dob}`,
        `Gender::${d.gender === "MALE" ? "Male" : "Female"}`,
      ],
    });
    const nidStored = await writePdf("doctors", `${suffix}-national-id`, nidPdf);

    const licPdf = await makePdf({
      heading: "Medical License Certificate",
      title: `Licence ${d.licenseNumber}`, palette: 0, stamp: "ACTIVE",
      lines: [
        `Practitioner::${d.fullName}`,
        `Specialization::${d.specialization}`,
        `License number::${d.licenseNumber}`,
        `Issued::${d.licenseIssue}`,
        `Expires::${iso(licenseExpiryDate)}`,
      ],
    });
    const licStored = await writePdf("doctors", `${suffix}-medical-license`, licPdf);

    const doctor = await prisma.doctor.create({
      data: {
        registrationNumber, userId: portalUser?.id ?? null, fullName: d.fullName,
        nationalIdType: d.nationalIdType ?? "NATIONAL_ID", nationalIdEncrypted: id.encrypted, nationalIdHash: id.hash, nationalIdLast4: id.last4,
        gender: d.gender, dateOfBirth: new Date(`${d.dob}T00:00:00.000Z`), phone: d.phone, email: d.email ?? portalUser?.email ?? null,
        primarySpecialization: d.specialization, subSpecialties: d.subSpecialties ?? [], biography: d.bio,
        languages: d.languages, yearsOfExperience: d.years, licenseNumber: d.licenseNumber, licenseIssueDate, licenseExpiryDate,
        isAcceptingPatients: d.accepting ?? true, verificationStatus: d.status, statusReason: d.statusReason ?? null,
        submittedAt: createdAt, createdAt,
        identityVerifiedAt: identityOk ? addDays(createdAt, 1) : null,
        identityVerifiedById: identityOk ? admin.id : null,
        licenseVerifiedAt: licenseOk ? addDays(createdAt, 1) : null,
        licenseVerifiedById: licenseOk ? admin.id : null,
        reviewedAt: isResolved && d.status !== "EXPIRED" ? reviewedAt : null,
        reviewedById: isResolved && d.status !== "EXPIRED" ? admin.id : null,
        createdById: portalUser ? null : officer.id,
        documents: {
          create: [
            {
              type: "NATIONAL_ID", title: d.nationalIdType === "PASSPORT" ? "Passport bio page" : "National ID card",
              ...nidStored, uploadedById: portalUser?.id ?? officer.id, createdAt,
            },
            {
              type: "MEDICAL_LICENSE", title: "Medical license / registration certificate",
              ...licStored, uploadedById: portalUser?.id ?? officer.id, createdAt,
            },
          ],
        },
      },
    });
    doctorByName.set(d.fullName, { id: doctor.id, userId: portalUser?.id ?? null, name: doctor.fullName });

    // Qualifications (+ certificate PDFs)
    let qSeq = 0;
    for (const q of d.quals) {
      qSeq += 1;
      const qStatus = q.status ?? (d.status === "VERIFIED" || d.status === "SUSPENDED" || d.status === "EXPIRED" ? "VERIFIED" : "PENDING");
      const qPdf = await makePdf({
        heading: "Degree / Certification",
        title: q.title, palette: qSeq % 3, stamp: qStatus === "VERIFIED" ? "VERIFIED" : qStatus === "REJECTED" ? "NOT ACCEPTED" : "SUBMITTED",
        lines: [
          `Awarded to::${d.fullName}`,
          `Qualification::${q.title}`,
          `Institution::${q.institution}`,
          `Country::${q.country}`,
          `Year::${String(q.year)}`,
        ],
      });
      const qStored = await writePdf("doctors", `${suffix}-qualification-${qSeq}`, qPdf);
      const createdQual = await prisma.qualification.create({
        data: {
          doctorId: doctor.id, title: q.title, institution: q.institution, country: q.country, graduationYear: q.year,
          status: qStatus, reviewNote: q.note ?? null,
          verifiedAt: qStatus === "VERIFIED" ? reviewedAt : null, verifiedById: qStatus === "VERIFIED" ? admin.id : null,
          createdAt, updatedAt: createdAt,
          documents: {
            create: [{
              type: "DEGREE_CERTIFICATE", title: `${q.title} — ${q.institution}`, ...qStored,
              uploadedById: portalUser?.id ?? officer.id, createdAt,
            }],
          },
        },
      });
      if (qStatus === "VERIFIED") {
        pushAudit({
          at: reviewedAt, actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "QUALIFICATION_VERIFIED",
          entityType: "Qualification", entityId: createdQual.id, summary: `${q.title} (${q.institution}) verified for ${d.fullName}.`,
          metadata: { doctorId: doctor.id },
        });
      }
    }

    // Affiliations
    for (const a of d.affiliations ?? []) {
      const clinic = clinicByName.get(a.clinic);
      if (!clinic) continue;
      await prisma.doctorClinic.create({
        data: {
          doctorId: doctor.id, clinicId: clinic.id, role: a.role,
          schedule: a.days ? { days: a.days, start: a.start ?? "09:00", end: a.end ?? "17:00" } : undefined,
          isActive: a.active ?? true, createdAt, updatedAt: createdAt,
        },
      });
    }

    // Audit trail
    const actorId = portalUser?.id ?? officer.id;
    const actorName = portalUser ? d.fullName : officer.name;
    const actorRole = portalUser ? "DOCTOR" : officer.role;
    pushAudit({
      at: createdAt, actorId, actorName, actorRole, action: "DOCTOR_REGISTERED", entityType: "Doctor", entityId: doctor.id,
      summary: `${d.fullName} (${registrationNumber}) ${portalUser ? "self-registered" : "was registered by staff"} with ${d.quals.length} qualification(s).`,
      metadata: { registrationNumber, source: portalUser ? "doctor_portal" : "staff_desk", primarySpecialization: d.specialization },
    });
    if (d.status === "VERIFIED") {
      pushAudit({
        at: reviewedAt, actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "DOCTOR_APPROVED",
        entityType: "Doctor", entityId: doctor.id,
        summary: `${d.fullName} (${registrationNumber}) approved and published in the public directory.`, metadata: { from: "PENDING", to: "VERIFIED" },
      });
    } else if (d.status === "REJECTED") {
      pushAudit({
        at: reviewedAt, actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "DOCTOR_REJECTED",
        entityType: "Doctor", entityId: doctor.id, summary: `${d.fullName} (${registrationNumber}) rejected.`,
        metadata: { from: "PENDING", to: "REJECTED", note: d.statusReason },
      });
    } else if (d.status === "SUSPENDED") {
      pushAudit({
        at: addDays(now, -3), actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "DOCTOR_SUSPENDED",
        entityType: "Doctor", entityId: doctor.id, summary: `${d.fullName} (${registrationNumber}) suspended and hidden from the public directory.`,
        metadata: { from: "VERIFIED", to: "SUSPENDED", note: d.statusReason },
      });
    } else if (d.status === "EXPIRED") {
      pushAudit({
        at: licenseExpiryDate, actorId: null, actorName: "System (expiry monitor)", actorRole: "SYSTEM", action: "DOCTOR_LICENSE_EXPIRED",
        entityType: "Doctor", entityId: doctor.id,
        summary: `${d.fullName}'s medical license expired and the record was hidden from the public directory.`,
        metadata: { previousStatus: "VERIFIED", newStatus: "EXPIRED", licenseExpiryDate: iso(licenseExpiryDate) },
      });
    }

    // Notifications
    if (d.status === "PENDING") {
      await prisma.notification.create({
        data: {
          audience: "ADMINS", type: "APPLICATION_SUBMITTED", title: "New doctor application",
          message: `${d.fullName} · ${d.specialization} — submitted for verification (${registrationNumber}).`,
          entityType: "Doctor", entityId: doctor.id, actionUrl: `/admin/doctors/${doctor.id}`, severity: "info",
          createdAt, dedupeKey: `seed:doctor-pending:${doctor.id}`,
        },
      });
      if (portalUser) {
        await prisma.notification.create({
          data: {
            audience: "DOCTOR", recipientId: portalUser.id, type: "SYSTEM", title: "Application received",
            message: "Your registration has been submitted. The Regional Health Authority will review your documents and qualifications shortly.",
            entityType: "Doctor", entityId: doctor.id, actionUrl: "/portal", severity: "info", createdAt,
            dedupeKey: `seed:doctor-received:${doctor.id}`,
          },
        });
      }
    }
    if (portalUser && d.status === "VERIFIED") {
      await prisma.notification.create({
        data: {
          audience: "DOCTOR", recipientId: portalUser.id, type: "APPLICATION_APPROVED", title: "Your registration is verified",
          message: "Your profile is now live in the public doctor directory. Keep your license and clinic details up to date.",
          entityType: "Doctor", entityId: doctor.id, actionUrl: "/portal", severity: "success",
          createdAt: reviewedAt, readAt: addDays(reviewedAt, 1), dedupeKey: `seed:doctor-approved:${doctor.id}`,
        },
      });
      await prisma.notification.create({
        data: {
          audience: "DOCTOR", recipientId: portalUser.id, type: "DOCUMENT_VERIFIED", title: "Qualifications verified",
          message: `All ${d.quals.length} qualification(s) on your profile have been verified by the Authority.`,
          entityType: "Doctor", entityId: doctor.id, actionUrl: "/portal/qualifications", severity: "success",
          createdAt: reviewedAt, readAt: addDays(reviewedAt, 1), dedupeKey: `seed:doctor-quals:${doctor.id}`,
        },
      });
    }
  }
  console.log(`› Seeded ${DOCTORS.length} doctors with qualifications and sample PDFs`);

  // ── Doctor portal notices for the demo doctor (expiring licence + new admin alert) ──
  const demoDoctor = doctorByName.get("Dr. Ayesha Khan");
  if (demoDoctor?.userId) {
    const expiryDate = addDays(today, 9);
    const daysLeft = Math.max(0, Math.ceil((expiryDate.getTime() - now.getTime()) / DAY));
    const key = `expiry:doctor:${demoDoctor.id}:${iso(expiryDate)}:30d`;
    await prisma.notification.create({
      data: {
        audience: "DOCTOR", recipientId: demoDoctor.userId, type: "LICENSE_EXPIRING",
        title: `Your medical license expires in ${daysLeft} days`,
        message: `License PMDC-4821 expires on ${iso(expiryDate)}. Upload your renewed license before it lapses to stay in the public directory.`,
        entityType: "Doctor", entityId: demoDoctor.id, actionUrl: "/portal/profile", severity: "warning",
        dedupeKey: `${key}:doctor`, createdAt: addDays(now, -1),
      },
    });
    await prisma.notification.create({
      data: {
        audience: "ADMINS", type: "LICENSE_EXPIRING", title: `Medical license expires in ${daysLeft} days`,
        message: `Dr. Ayesha Khan (${doctorByName.get("Dr. Ayesha Khan") ? "registered" : ""}) — license PMDC-4821 expires on ${iso(expiryDate)}.`,
        entityType: "Doctor", entityId: demoDoctor.id, actionUrl: `/admin/doctors/${demoDoctor.id}`, severity: "warning",
        dedupeKey: `${key}:admins`, createdAt: addDays(now, -1),
      },
    });
  }

  // ── Remaining audit history (logins, exports, district update) ─────────────
  pushAudit({
    at: addDays(now, -1), actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "LOGIN_SUCCEEDED",
    entityType: "User", entityId: admin.id, summary: `${admin.name} signed in as SUPER_ADMIN.`, metadata: { role: "SUPER_ADMIN" },
  });
  pushAudit({
    at: addDays(now, -2), actorId: officer.id, actorName: officer.name, actorRole: officer.role, action: "LOGIN_SUCCEEDED",
    entityType: "User", entityId: officer.id, summary: `${officer.name} signed in as REGISTRATION_OFFICER.`, metadata: { role: "REGISTRATION_OFFICER" },
  });
  pushAudit({
    at: addDays(now, -4), actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "EXPORT_GENERATED",
    entityType: "Export", entityId: "doctors:csv", summary: `${admin.name} exported the doctor registry as CSV.`,
    metadata: { resource: "doctors", format: "csv", rowCount: DOCTORS.length },
  });
  pushAudit({
    at: addDays(now, -6), actorId: admin.id, actorName: admin.name, actorRole: admin.role, action: "EXPIRY_SCAN_RUN",
    entityType: "System", entityId: "expiry-scan", summary: `${admin.name} ran the licence-expiry scan.`,
    metadata: { windowDays: 30 },
  });
  auditRows.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
  await prisma.auditLog.createMany({ data: auditRows });

  // ── Counters so the next generated IDs continue after the seeded sequence ──
  await prisma.counter.createMany({
    data: [
      { key: `doctor:${YEAR}`, value: doctorSeq },
      { key: `clinic:${YEAR}`, value: clinicSeq },
    ],
  });

  const counts = await Promise.all([
    prisma.doctor.count(), prisma.clinic.count(), prisma.qualification.count(), prisma.doctorClinic.count(),
    prisma.document.count(), prisma.notification.count(), prisma.auditLog.count(),
  ]);
  console.log("› Seed complete");
  console.log(`  doctors=${counts[0]} clinics=${counts[1]} qualifications=${counts[2]} affiliations=${counts[3]} documents=${counts[4]} notifications=${counts[5]} audit=${counts[6]}`);
  console.log("");
  console.log("  Demo accounts");
  console.log("  ─────────────────────────────────────────────────────────");
  console.log("  Authority (SUPER_ADMIN)   admin@medreg.health     / Admin@12345");
  console.log("  Registration officer      officer@medreg.health   / Officer@12345");
  console.log("  Verified doctor           doctor@medreg.health    / Doctor@12345");
  console.log("  Pending doctor            dr.hassan@medreg.health / Doctor@12345");
  console.log("");
  void (null as unknown as NotificationType);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
