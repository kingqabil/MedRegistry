import {
  BadgeCheck,
  Ban,
  CalendarClock,
  CircleDashed,
  ShieldAlert,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import {
  QUALIFICATION_STATUS_LABELS,
  VERIFICATION_STATUS_LABELS,
  type QualificationStatus,
  type VerificationStatus,
} from "@/lib/constants";
import { cn } from "@/lib/format";

const VERIFICATION_STYLES: Record<VerificationStatus, { className: string; icon: LucideIcon; dot: string }> = {
  VERIFIED: { className: "border-brand-200 bg-brand-50 text-brand-800", icon: BadgeCheck, dot: "bg-brand-600" },
  PENDING: { className: "border-amber-200 bg-amber-50 text-amber-700", icon: CircleDashed, dot: "bg-amber-500" },
  REJECTED: { className: "border-coral-200 bg-coral-50 text-coral-700", icon: XCircle, dot: "bg-coral-600" },
  SUSPENDED: { className: "border-orange-200 bg-orange-50 text-orange-700", icon: Ban, dot: "bg-orange-500" },
  EXPIRED: { className: "border-slate-200 bg-slate-100 text-slate-700", icon: CalendarClock, dot: "bg-slate-500" },
};

export function StatusBadge({
  status,
  size = "default",
  className,
}: {
  status: VerificationStatus;
  size?: "default" | "sm";
  className?: string;
}) {
  const style = VERIFICATION_STYLES[status];
  const Icon = style.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold leading-none",
        size === "sm" ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs",
        style.className,
        className,
      )}
    >
      <Icon className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      {VERIFICATION_STATUS_LABELS[status]}
    </span>
  );
}

const QUALIFICATION_STYLES: Record<QualificationStatus, string> = {
  VERIFIED: "border-brand-200 bg-brand-50 text-brand-800",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  REJECTED: "border-coral-200 bg-coral-50 text-coral-700",
};

const QUALIFICATION_ICONS: Record<QualificationStatus, LucideIcon> = {
  VERIFIED: BadgeCheck,
  PENDING: CircleDashed,
  REJECTED: XCircle,
};

export function QualificationBadge({ status, className }: { status: QualificationStatus; className?: string }) {
  const Icon = QUALIFICATION_ICONS[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-none",
        QUALIFICATION_STYLES[status],
        className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {QUALIFICATION_STATUS_LABELS[status]}
    </span>
  );
}

export function VerifiedPill({ className, label = "Verified" }: { className?: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800", className)}>
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  );
}

export function ExpiryWarning({
  days,
  expired = false,
  className,
}: {
  days: number;
  expired?: boolean;
  className?: string;
}) {
  if (expired || days < 0) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 rounded-full border border-coral-200 bg-coral-50 px-2.5 py-1 text-xs font-semibold text-coral-700", className)}>
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
        Licence expired
      </span>
    );
  }
  const urgent = days <= 7;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold",
        urgent ? "border-coral-200 bg-coral-50 text-coral-700" : "border-amber-200 bg-amber-50 text-amber-700",
        className,
      )}
    >
      <CalendarClock className="h-3.5 w-3.5" aria-hidden />
      {days === 0 ? "Expires today" : `Expires in ${days} day${days === 1 ? "" : "s"}`}
    </span>
  );
}
