import { Prisma, type NotificationType, type VerificationStatus } from "@prisma/client";
import { writeAudit, type AuditActor } from "../audit";
import { LICENSE_EXPIRY_WINDOW_DAYS, REGION_NAME } from "../constants";
import { formatDate } from "../format";
import { escapeHtml, sendEmail, sendSms, type DeliveryResult } from "../messaging";
import { prisma } from "../prisma";
import { revalidateRegistry } from "../revalidate";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExpiryScanResult {
  scannedAt: string;
  windowDays: number;
  expiringSoonDoctors: number;
  expiringSoonClinics: number;
  markedExpiredDoctors: number;
  markedExpiredClinics: number;
  notificationsCreated: number;
  alertsCreated: number;
  deliveries: DeliveryResult[];
}

interface ScanOptions {
  actor?: AuditActor | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

async function adminEmails() {
  const [envEmails, admins] = await Promise.all([
    Promise.resolve(
      (process.env.ADMIN_ALERT_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
    prisma.user.findMany({
      where: { role: "SUPER_ADMIN", isActive: true },
      select: { email: true },
    }),
  ]);
  return [...new Set([...envEmails, ...admins.map((a) => a.email.toLowerCase())])];
}

function alertEmailHtml(input: {
  heading: string;
  lines: string[];
  actionUrl?: string;
}) {
  const base = (process.env.ALERT_BASE_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  const link = input.actionUrl ? `${base}${input.actionUrl}` : "";
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f6f4ee;padding:28px;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4dfd2;border-radius:14px;padding:28px;">
      <p style="margin:0 0 6px;font-size:12px;letter-spacing:1.4px;text-transform:uppercase;color:#176B56;font-weight:700;">${escapeHtml(REGION_NAME)} · MedRegistry</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0C372E;">${escapeHtml(input.heading)}</h1>
      ${input.lines.map((line) => `<p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#334155;">${escapeHtml(line)}</p>`).join("")}
      ${link ? `<p style="margin:22px 0 4px;"><a href="${escapeHtml(link)}" style="display:inline-block;background:#125646;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600;">Open registry dashboard</a></p>` : ""}
      <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#64748b;">This is an automated licence-expiry alert from MedRegistry. Please do not reply to this email.</p>
    </div>
  </div>`;
}

/**
 * Automated licence-expiry monitor.
 *
 *  1. Marks VERIFIED doctors/clinics whose licence has lapsed as EXPIRED.
 *  2. Creates deduplicated dashboard notifications for anything expiring within
 *     the next 30 days (and sends email/SMS when providers are configured).
 *
 * Idempotent: safe to call from a scheduler as often as needed.
 */
export async function runExpiryScan(options: ScanOptions = {}): Promise<ExpiryScanResult> {
  const now = new Date();
  const cutoff = new Date(now.getTime() + LICENSE_EXPIRY_WINDOW_DAYS * DAY_MS);
  const actor = options.actor ?? null;
  const systemActorName = actor ? undefined : "System (expiry monitor)";
  const systemActorRole = actor ? undefined : "SYSTEM";
  const deliveries: DeliveryResult[] = [];
  const result: ExpiryScanResult = {
    scannedAt: now.toISOString(),
    windowDays: LICENSE_EXPIRY_WINDOW_DAYS,
    expiringSoonDoctors: 0,
    expiringSoonClinics: 0,
    markedExpiredDoctors: 0,
    markedExpiredClinics: 0,
    notificationsCreated: 0,
    alertsCreated: 0,
    deliveries,
  };

  const baseAudit = {
    actor,
    actorName: systemActorName,
    actorRole: systemActorRole,
    ipAddress: options.ipAddress ?? null,
    userAgent: options.userAgent ?? null,
  };

  const admins = await adminEmails();

  // ── 1. Mark newly expired verified doctors ─────────────────────────────────
  const lapsedDoctors = await prisma.doctor.findMany({
    where: { verificationStatus: "VERIFIED", licenseExpiryDate: { lt: now } },
    select: {
      id: true,
      fullName: true,
      registrationNumber: true,
      licenseNumber: true,
      licenseExpiryDate: true,
      userId: true,
      user: { select: { email: true } },
      phone: true,
    },
  });

  for (const doctor of lapsedDoctors) {
    const key = `expiry:doctor:${doctor.id}:${dateKey(doctor.licenseExpiryDate)}:expired`;
    const alreadyNotified = await prisma.notification.findFirst({
      where: { dedupeKey: { startsWith: `${key}:` } },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.doctor.update({
        where: { id: doctor.id },
        data: { verificationStatus: "EXPIRED", statusReason: "Medical license expired. Renewal verification required." },
      });
      await writeAudit(tx, {
        ...baseAudit,
        action: "DOCTOR_LICENSE_EXPIRED",
        entityType: "Doctor",
        entityId: doctor.id,
        summary: `${doctor.fullName}'s medical license expired and the record was hidden from the public directory.`,
        metadata: { previousStatus: "VERIFIED", newStatus: "EXPIRED", licenseExpiryDate: dateKey(doctor.licenseExpiryDate) },
      });
    });

    result.markedExpiredDoctors += 1;

    if (!alreadyNotified) {
      const title = "Medical license expired";
      const message = `${doctor.fullName} (${doctor.registrationNumber}) — license ${doctor.licenseNumber} expired on ${formatDate(doctor.licenseExpiryDate)}. The record is now hidden from the public directory until renewed.`;
      const adminKey = `${key}:admins`;
      const adminNotif = await createNotificationIfAbsent({
        audience: "ADMINS",
        type: "LICENSE_EXPIRED",
        title,
        message,
        entityType: "Doctor",
        entityId: doctor.id,
        actionUrl: `/admin/doctors/${doctor.id}`,
        severity: "critical",
        dedupeKey: adminKey,
      });
      if (adminNotif) result.notificationsCreated += 1;

      if (doctor.userId) {
        const doctorNotif = await createNotificationIfAbsent({
          audience: "DOCTOR",
          recipientId: doctor.userId,
          type: "LICENSE_EXPIRED",
          title: "Your medical license has expired",
          message: `Your license ${doctor.licenseNumber} expired on ${formatDate(doctor.licenseExpiryDate)}. Your public listing is hidden until the authority verifies your renewed license.`,
          entityType: "Doctor",
          entityId: doctor.id,
          actionUrl: "/portal/profile",
          severity: "critical",
          dedupeKey: `${key}:doctor`,
        });
        if (doctorNotif) result.notificationsCreated += 1;
      }

      const emailResult = await sendEmail({
        to: [...(doctor.user?.email ? [doctor.user.email] : []), ...admins],
        subject: `License expired: ${doctor.fullName} (${doctor.registrationNumber})`,
        html: alertEmailHtml({
          heading: "Medical license expired",
          lines: [message, "Renew the license and upload the renewed certificate so the authority can reinstate the record."],
          actionUrl: `/admin/doctors/${doctor.id}`,
        }),
      });
      if (emailResult.status !== "skipped" || emailResult.recipients > 0) deliveries.push(emailResult);
      const smsResult = await sendSms({
        to: [doctor.phone],
        body: `MedRegistry: Dr. ${doctor.fullName}'s medical license expired on ${formatDate(doctor.licenseExpiryDate)}. Renew and upload it in the portal.`,
      });
      if (smsResult.status !== "skipped" || smsResult.recipients > 0) deliveries.push(smsResult);
    }
  }

  // ── 2. Mark newly expired verified clinics ─────────────────────────────────
  const lapsedClinics = await prisma.clinic.findMany({
    where: { verificationStatus: "VERIFIED", licenseExpiryDate: { lt: now } },
    select: {
      id: true,
      name: true,
      registrationNumber: true,
      licenseNumber: true,
      licenseExpiryDate: true,
      email: true,
      phone: true,
      district: { select: { name: true } },
    },
  });

  for (const clinic of lapsedClinics) {
    const key = `expiry:clinic:${clinic.id}:${dateKey(clinic.licenseExpiryDate)}:expired`;
    const alreadyNotified = await prisma.notification.findUnique({ where: { dedupeKey: `${key}:admins` } });

    await prisma.$transaction(async (tx) => {
      await tx.clinic.update({
        where: { id: clinic.id },
        data: { verificationStatus: "EXPIRED", statusReason: "Facility license expired. Renewal verification required." },
      });
      await writeAudit(tx, {
        ...baseAudit,
        action: "CLINIC_LICENSE_EXPIRED",
        entityType: "Clinic",
        entityId: clinic.id,
        summary: `${clinic.name}'s facility license expired and the clinic was hidden from the public directory.`,
        metadata: { previousStatus: "VERIFIED", newStatus: "EXPIRED", licenseExpiryDate: dateKey(clinic.licenseExpiryDate) },
      });
    });

    result.markedExpiredClinics += 1;

    if (!alreadyNotified) {
      const title = "Facility license expired";
      const message = `${clinic.name} (${clinic.registrationNumber}, ${clinic.district.name}) — license ${clinic.licenseNumber} expired on ${formatDate(clinic.licenseExpiryDate)}. The clinic is hidden from the public directory.`;
      const created = await createNotificationIfAbsent({
        audience: "ADMINS",
        type: "LICENSE_EXPIRED",
        title,
        message,
        entityType: "Clinic",
        entityId: clinic.id,
        actionUrl: `/admin/clinics/${clinic.id}`,
        severity: "critical",
        dedupeKey: `${key}:admins`,
      });
      if (created) result.notificationsCreated += 1;

      const emailResult = await sendEmail({
        to: [...(clinic.email ? [clinic.email] : []), ...admins],
        subject: `Facility license expired: ${clinic.name} (${clinic.registrationNumber})`,
        html: alertEmailHtml({
          heading: "Facility license expired",
          lines: [message, "Upload the renewed facility license and contact the Regional Health Authority for re-verification."],
          actionUrl: `/admin/clinics/${clinic.id}`,
        }),
      });
      if (emailResult.status !== "skipped" || emailResult.recipients > 0) deliveries.push(emailResult);
    }
  }

  // ── 3. Alerts for licenses expiring within the next 30 days ────────────────
  const expiringDoctors = await prisma.doctor.findMany({
    where: {
      verificationStatus: { in: ["VERIFIED", "PENDING"] },
      licenseExpiryDate: { gte: now, lte: cutoff },
    },
    select: {
      id: true,
      fullName: true,
      registrationNumber: true,
      licenseNumber: true,
      licenseExpiryDate: true,
      phone: true,
      verificationStatus: true,
      userId: true,
      user: { select: { email: true } },
    },
    orderBy: { licenseExpiryDate: "asc" },
  });

  result.expiringSoonDoctors = expiringDoctors.length;

  for (const doctor of expiringDoctors) {
    const key = `expiry:doctor:${doctor.id}:${dateKey(doctor.licenseExpiryDate)}:30d`;
    const daysLeft = Math.max(0, Math.ceil((doctor.licenseExpiryDate.getTime() - now.getTime()) / DAY_MS));
    const title = `Medical license expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
    const message = `${doctor.fullName} (${doctor.registrationNumber}) — license ${doctor.licenseNumber} expires on ${formatDate(doctor.licenseExpiryDate)}.`;
    const adminKey = `${key}:admins`;
    const existing = await prisma.notification.findUnique({ where: { dedupeKey: adminKey } });
    if (existing) continue;

    const adminNotif = await createNotificationIfAbsent({
      audience: "ADMINS",
      type: "LICENSE_EXPIRING",
      title,
      message,
      entityType: "Doctor",
      entityId: doctor.id,
      actionUrl: `/admin/doctors/${doctor.id}`,
      severity: daysLeft <= 7 ? "critical" : "warning",
      dedupeKey: adminKey,
    });
    if (!adminNotif) continue;

    result.notificationsCreated += 1;
    result.alertsCreated += 1;

    if (doctor.userId) {
      const doctorNotif = await createNotificationIfAbsent({
        audience: "DOCTOR",
        recipientId: doctor.userId,
        type: "LICENSE_EXPIRING",
        title: `Your medical license expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`,
        message: `License ${doctor.licenseNumber} expires on ${formatDate(doctor.licenseExpiryDate)}. Upload your renewed license before it lapses to stay in the public directory.`,
        entityType: "Doctor",
        entityId: doctor.id,
        actionUrl: "/portal/profile",
        severity: daysLeft <= 7 ? "critical" : "warning",
        dedupeKey: `${key}:doctor`,
      });
      if (doctorNotif) result.notificationsCreated += 1;
    }

    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? systemActorName ?? "System",
        actorRole: actor?.role ?? systemActorRole ?? "SYSTEM",
        action: "LICENSE_EXPIRY_ALERTED",
        entityType: "Doctor",
        entityId: doctor.id,
        summary: `30-day expiry alert raised for ${doctor.fullName} (${doctor.registrationNumber}).`,
        metadata: { licenseExpiryDate: dateKey(doctor.licenseExpiryDate), daysLeft },
      },
    });

    const emailResult = await sendEmail({
      to: [...(doctor.user?.email ? [doctor.user.email] : []), ...admins],
      subject: `License expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}: ${doctor.fullName}`,
      html: alertEmailHtml({
        heading: title,
        lines: [message, "Please renew the license and upload the renewed certificate before the expiry date so patients can continue to find you."],
        actionUrl: `/admin/doctors/${doctor.id}`,
      }),
    });
    if (emailResult.status !== "skipped" || emailResult.recipients > 0) deliveries.push(emailResult);

    const smsResult = await sendSms({
      to: [doctor.phone],
      body: `MedRegistry: your medical license expires on ${formatDate(doctor.licenseExpiryDate)}. Upload the renewed license in the doctor portal.`,
    });
    if (smsResult.status !== "skipped" || smsResult.recipients > 0) deliveries.push(smsResult);
  }

  const expiringClinics = await prisma.clinic.findMany({
    where: {
      verificationStatus: { in: ["VERIFIED", "PENDING"] },
      licenseExpiryDate: { gte: now, lte: cutoff },
    },
    select: {
      id: true,
      name: true,
      registrationNumber: true,
      licenseNumber: true,
      licenseExpiryDate: true,
      phone: true,
      email: true,
      district: { select: { name: true } },
    },
    orderBy: { licenseExpiryDate: "asc" },
  });

  result.expiringSoonClinics = expiringClinics.length;

  for (const clinic of expiringClinics) {
    const key = `expiry:clinic:${clinic.id}:${dateKey(clinic.licenseExpiryDate)}:30d`;
    const daysLeft = Math.max(0, Math.ceil((clinic.licenseExpiryDate.getTime() - now.getTime()) / DAY_MS));
    const adminKey = `${key}:admins`;
    const existing = await prisma.notification.findUnique({ where: { dedupeKey: adminKey } });
    if (existing) continue;

    const title = `Facility license expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`;
    const message = `${clinic.name} (${clinic.registrationNumber}, ${clinic.district.name}) — license ${clinic.licenseNumber} expires on ${formatDate(clinic.licenseExpiryDate)}.`;

    const adminNotif = await createNotificationIfAbsent({
      audience: "ADMINS",
      type: "LICENSE_EXPIRING",
      title,
      message,
      entityType: "Clinic",
      entityId: clinic.id,
      actionUrl: `/admin/clinics/${clinic.id}`,
      severity: daysLeft <= 7 ? "critical" : "warning",
      dedupeKey: adminKey,
    });
    if (!adminNotif) continue;

    result.notificationsCreated += 1;
    result.alertsCreated += 1;

    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? systemActorName ?? "System",
        actorRole: actor?.role ?? systemActorRole ?? "SYSTEM",
        action: "LICENSE_EXPIRY_ALERTED",
        entityType: "Clinic",
        entityId: clinic.id,
        summary: `30-day expiry alert raised for ${clinic.name} (${clinic.registrationNumber}).`,
        metadata: { licenseExpiryDate: dateKey(clinic.licenseExpiryDate), daysLeft },
      },
    });

    const emailResult = await sendEmail({
      to: [...(clinic.email ? [clinic.email] : []), ...admins],
      subject: `Facility license expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}: ${clinic.name}`,
      html: alertEmailHtml({
        heading: title,
        lines: [message, "Please upload the renewed facility license before the expiry date so the clinic remains visible in the public directory."],
        actionUrl: `/admin/clinics/${clinic.id}`,
      }),
    });
    if (emailResult.status !== "skipped" || emailResult.recipients > 0) deliveries.push(emailResult);

    const smsResult = await sendSms({
      to: [clinic.phone],
      body: `MedRegistry: facility license for ${clinic.name} expires on ${formatDate(clinic.licenseExpiryDate)}. Please upload the renewed license.`,
    });
    if (smsResult.status !== "skipped" || smsResult.recipients > 0) deliveries.push(smsResult);
  }

  const changedSomething =
    result.markedExpiredDoctors > 0 ||
    result.markedExpiredClinics > 0 ||
    result.alertsCreated > 0;

  if (changedSomething || actor) {
    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? systemActorName ?? "System",
        actorRole: actor?.role ?? systemActorRole ?? "SYSTEM",
        action: "EXPIRY_SCAN_RUN",
        entityType: "System",
        entityId: "expiry-monitor",
        summary: `Expiry scan: ${result.expiringSoonDoctors} doctor(s) and ${result.expiringSoonClinics} clinic(s) expiring within ${LICENSE_EXPIRY_WINDOW_DAYS} days; ${result.markedExpiredDoctors} doctor(s) and ${result.markedExpiredClinics} clinic(s) marked expired; ${result.alertsCreated} new alert(s).`,
        metadata: {
          notificationsCreated: result.notificationsCreated,
          deliveries: deliveries.map((d) => ({ channel: d.channel, status: d.status, recipients: d.recipients, detail: d.detail })),
          trigger: actor ? "manual" : "scheduled",
        } as Prisma.InputJsonValue,
        ipAddress: options.ipAddress ?? null,
        userAgent: options.userAgent ? options.userAgent.slice(0, 400) : null,
      },
    });
  }

  if (changedSomething) revalidateRegistry();

  return result;
}

async function createNotificationIfAbsent(input: {
  audience: "ADMINS" | "DOCTOR";
  recipientId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  actionUrl: string;
  severity: string;
  dedupeKey: string;
}) {
  try {
    return await prisma.notification.create({
      data: {
        audience: input.audience,
        recipientId: input.recipientId ?? null,
        type: input.type,
        title: input.title,
        message: input.message,
        entityType: input.entityType,
        entityId: input.entityId,
        actionUrl: input.actionUrl,
        severity: input.severity,
        dedupeKey: input.dedupeKey,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return null;
    throw error;
  }
}
