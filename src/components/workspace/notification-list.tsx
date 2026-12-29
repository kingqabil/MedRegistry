"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bell, CalendarClock, Check, CheckCheck, Info, ShieldAlert, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/client";
import { cn, formatDateTime } from "@/lib/format";

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  severity: string;
  actionUrl: string | null;
  readAt: string | Date | null;
  createdAt: string | Date;
}

function iconFor(n: NotificationItem) {
  if (n.type === "LICENSE_EXPIRED") return ShieldAlert;
  if (n.type === "LICENSE_EXPIRING") return CalendarClock;
  if (n.type === "RECORD_SUSPENDED" || n.type === "APPLICATION_REJECTED" || n.type === "DOCUMENT_REJECTED") return AlertTriangle;
  if (n.type === "APPLICATION_APPROVED" || n.type === "RECORD_REINSTATED" || n.type === "DOCUMENT_VERIFIED") return ShieldCheck;
  return Info;
}

function toneFor(n: NotificationItem) {
  if (n.severity === "critical" || n.type === "LICENSE_EXPIRED" || n.type === "RECORD_SUSPENDED" || n.type === "APPLICATION_REJECTED" || n.type === "DOCUMENT_REJECTED") {
    return "bg-coral-50 text-coral-700 ring-coral-100";
  }
  if (n.severity === "warning" || n.type === "LICENSE_EXPIRING") return "bg-amber-50 text-amber-700 ring-amber-100";
  if (n.type === "APPLICATION_APPROVED" || n.type === "DOCUMENT_VERIFIED" || n.type === "RECORD_REINSTATED") {
    return "bg-brand-50 text-brand-700 ring-brand-100";
  }
  return "bg-sky-50 text-sky-700 ring-sky-100";
}

/**
 * Notification inbox with optimistic-feeling refresh after marking read.
 * `linkMode="admin"` stays inside the workspace; doctor notifications use the same actionUrl.
 */
export function NotificationList({
  notifications,
  unreadCount,
  compact = false,
}: {
  notifications: NotificationItem[];
  unreadCount: number;
  compact?: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  async function markRead(id: string) {
    setBusyId(id);
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: "POST" });
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the notification");
    } finally {
      setBusyId(null);
    }
  }

  async function markAll() {
    setMarkingAll(true);
    try {
      const res = await apiRequest<{ updated: number }>("/api/notifications/read-all", { method: "POST" });
      toast.success(res.updated > 0 ? `${res.updated} notification${res.updated === 1 ? "" : "s"} marked as read` : "Everything is already read");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update notifications");
    } finally {
      setMarkingAll(false);
    }
  }

  if (notifications.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sand-300 bg-sand-50/60 px-6 py-10 text-center">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white text-brand-700 shadow-soft ring-1 ring-sand-200">
          <Bell className="h-5 w-5" aria-hidden />
        </span>
        <p className="mt-3 font-display text-lg text-brand-950">No notifications yet</p>
        <p className="mt-1 max-w-sm text-sm text-slate-600">Alerts about licences, reviews and renewals will appear here.</p>
      </div>
    );
  }

  return (
    <div>
      {unreadCount > 0 ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-600">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-coral-500" aria-hidden />
            {unreadCount} unread
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={markAll} disabled={markingAll}>
            <CheckCheck className="h-4 w-4" aria-hidden /> {markingAll ? "Marking…" : "Mark all as read"}
          </Button>
        </div>
      ) : null}
      <ul className={cn("space-y-2.5", compact && "space-y-2")}>
        {notifications.map((n) => {
          const Icon = iconFor(n);
          const unread = !n.readAt;
          return (
            <li
              key={n.id}
              className={cn(
                "rounded-2xl border p-4 transition-colors",
                unread ? "border-brand-200 bg-white shadow-soft" : "border-sand-200 bg-sand-50/40",
              )}
            >
              <div className="flex items-start gap-3">
                <span className={cn("mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1", toneFor(n))}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <p className={cn("text-sm leading-snug text-brand-950", unread ? "font-bold" : "font-semibold")}>
                      {n.title}
                      {unread ? <span className="sr-only"> (unread)</span> : null}
                    </p>
                    <span className="shrink-0 text-[11px] text-slate-500">{formatDateTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-slate-600">{n.message}</p>
                  {n.actionUrl || unread ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-3">
                      {n.actionUrl ? (
                        <Link href={n.actionUrl} className="text-xs font-bold text-brand-700 underline-offset-2 hover:underline">
                          Open record →
                        </Link>
                      ) : null}
                      {unread ? (
                        <button
                          type="button"
                          onClick={() => markRead(n.id)}
                          disabled={busyId === n.id}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-brand-800 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden /> {busyId === n.id ? "Marking…" : "Mark as read"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
