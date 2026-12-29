import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

type AuditDb = Prisma.TransactionClient | typeof prisma;

export interface AuditActor {
  id: string;
  name: string;
  role: string;
}

export interface AuditEntry {
  actor?: AuditActor | null;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Append an immutable audit log entry. Always call inside the same database
 * transaction as the mutation being recorded so the trail cannot drift.
 */
export async function writeAudit(db: AuditDb, entry: AuditEntry) {
  return db.auditLog.create({
    data: {
      actorId: entry.actor?.id ?? null,
      actorName: entry.actor?.name ?? entry.actorName ?? "System",
      actorRole: entry.actor?.role ?? entry.actorRole ?? "SYSTEM",
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      summary: entry.summary,
      metadata: entry.metadata ? (entry.metadata as Prisma.InputJsonValue) : undefined,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ? entry.userAgent.slice(0, 400) : null,
    },
  });
}

export function requestMeta(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  const ipAddress = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
  const userAgent = request.headers.get("user-agent") || null;
  return { ipAddress, userAgent };
}
