"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Ban,
  Check,
  CheckCheck,
  CircleAlert,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  ShieldCheck,
  ShieldX,
  Undo2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/format";
import { apiRequest, ApiClientError } from "@/lib/client";
import type { QualificationStatus, VerificationStatus } from "@/lib/constants";
import { ActionDialog } from "./action-dialog";

function messageOf(error: unknown, fallback: string) {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

// ─── Verification check toggles ──────────────────────────────────────────────

export function DoctorCheckToggles({
  doctorId,
  identityVerifiedAt,
  licenseVerifiedAt,
  identityVerifiedBy,
  licenseVerifiedBy,
  readOnly = false,
}: {
  doctorId: string;
  identityVerifiedAt: string | null;
  licenseVerifiedAt: string | null;
  identityVerifiedBy?: string | null;
  licenseVerifiedBy?: string | null;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<"IDENTITY" | "LICENSE" | null>(null);

  async function toggle(check: "IDENTITY" | "LICENSE", currentlyVerified: boolean) {
    setBusy(check);
    try {
      await apiRequest(`/api/admin/doctors/${doctorId}/verify`, {
        method: "POST",
        json: { check, verified: !currentlyVerified },
      });
      toast.success(
        check === "IDENTITY"
          ? currentlyVerified
            ? "Identity verification cleared."
            : "Identity documents marked verified."
          : currentlyVerified
            ? "Licence verification cleared."
            : "Medical licence marked verified.",
      );
      startTransition(() => router.refresh());
    } catch (error) {
      toast.error(messageOf(error, "Could not update the verification check."));
    } finally {
      setBusy(null);
    }
  }

  const rows: Array<{
    check: "IDENTITY" | "LICENSE";
    label: string;
    description: string;
    verifiedAt: string | null;
    verifiedBy?: string | null;
  }> = [
    {
      check: "IDENTITY",
      label: "Identity documents",
      description: "National ID / passport matches the applicant's name and photo.",
      verifiedAt: identityVerifiedAt,
      verifiedBy: identityVerifiedBy,
    },
    {
      check: "LICENSE",
      label: "Medical licence",
      description: "Licence number, issue date and expiry confirmed with the issuing council.",
      verifiedAt: licenseVerifiedAt,
      verifiedBy: licenseVerifiedBy,
    },
  ];

  return (
    <ul className="divide-y divide-sand-200">
      {rows.map((row) => {
        const verified = Boolean(row.verifiedAt);
        const working = busy === row.check || pending;
        return (
          <li key={row.check} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span
              className={cn(
                "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                verified ? "bg-brand-50 text-brand-700" : "bg-sand-100 text-slate-400",
              )}
            >
              {verified ? <BadgeCheck className="h-5 w-5" aria-hidden /> : <CircleAlert className="h-5 w-5" aria-hidden />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-brand-950">{row.label}</p>
              <p className="text-xs leading-relaxed text-slate-500">{row.description}</p>
              {verified && row.verifiedAt ? (
                <p className="mt-0.5 text-xs font-semibold text-brand-700">
                  Verified{row.verifiedBy ? ` by ${row.verifiedBy}` : ""} on {row.verifiedAt}
                </p>
              ) : (
                <p className="mt-0.5 text-xs font-semibold text-amber-700">Not yet verified</p>
              )}
            </div>
            {readOnly ? null : (
              <Button
                type="button"
                size="sm"
                variant={verified ? "outline" : "default"}
                disabled={working}
                onClick={() => toggle(row.check, verified)}
              >
                {working ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : verified ? (
                  <Undo2 className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                )}
                {verified ? "Clear" : "Mark verified"}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// ─── National ID reveal ──────────────────────────────────────────────────────

export function NationalIdReveal({ doctorId, masked, last4 }: { doctorId: string; masked: string; last4: string | null }) {
  const [value, setValue] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);

  async function load() {
    if (value) {
      setRevealed(true);
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{ nationalId: string }>(`/api/admin/doctors/${doctorId}/national-id`);
      setValue(data.nationalId);
      setRevealed(true);
    } catch (error) {
      toast.error(messageOf(error, "Could not reveal the identity number."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="font-mono text-sm font-semibold tracking-wide text-brand-950">
        {revealed && value ? value : (last4 ? masked : "•••• •••• ••••")}
      </span>
      <button
        type="button"
        onClick={() => (revealed ? setRevealed(false) : load())}
        disabled={loading}
        className="inline-flex h-7 items-center gap-1 rounded-lg border border-sand-300 bg-white px-2 text-[11px] font-bold text-brand-800 transition-colors hover:border-brand-300 hover:bg-brand-50 disabled:opacity-60"
        aria-label={revealed ? "Hide identity number" : "Reveal identity number"}
      >
        {loading ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
        ) : revealed ? (
          <EyeOff className="h-3 w-3" aria-hidden />
        ) : (
          <Eye className="h-3 w-3" aria-hidden />
        )}
        {revealed ? "Hide" : "Reveal"}
      </button>
    </span>
  );
}

// ─── Doctor status transitions ───────────────────────────────────────────────

type DoctorAction = "APPROVE" | "REJECT" | "SUSPEND" | "REOPEN";

export function DoctorStatusActions({
  doctorId,
  doctorName,
  status,
  blockers,
}: {
  doctorId: string;
  doctorName: string;
  status: VerificationStatus;
  blockers: string[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DoctorAction | null>(null);
  const canApprove = status === "PENDING" || status === "SUSPENDED" || status === "EXPIRED";
  const canReject = status === "PENDING";
  const canSuspend = status === "VERIFIED";
  const canReopen = status === "REJECTED" || status === "SUSPENDED" || status === "EXPIRED";

  async function run(action: DoctorAction, note: string) {
    await apiRequest(`/api/admin/doctors/${doctorId}/status`, { method: "POST", json: { action, note: note || undefined } });
    toast.success(
      action === "APPROVE"
        ? "Doctor approved and published in the public directory."
        : action === "REJECT"
          ? "Application rejected. The applicant can see the reason in their portal."
          : action === "SUSPEND"
            ? "Doctor suspended and hidden from the public directory."
            : "Record reopened for verification.",
    );
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canApprove ? (
        <div className="flex flex-col items-start gap-1">
          <Button type="button" onClick={() => setDialog("APPROVE")} disabled={blockers.length > 0} title={blockers.length > 0 ? `Complete first: ${blockers.join("; ")}` : undefined}>
            <BadgeCheck className="h-4 w-4" aria-hidden /> Approve &amp; publish
          </Button>
          {blockers.length > 0 ? (
            <p className="max-w-[19rem] text-[11px] font-semibold leading-snug text-amber-700">Still required: {blockers.join("; ")}.</p>
          ) : null}
        </div>
      ) : null}
      {canReject ? (
        <Button type="button" variant="destructive-outline" onClick={() => setDialog("REJECT")}>
          <XCircle className="h-4 w-4" aria-hidden /> Reject
        </Button>
      ) : null}
      {canSuspend ? (
        <Button type="button" variant="destructive-outline" onClick={() => setDialog("SUSPEND")}>
          <Ban className="h-4 w-4" aria-hidden /> Suspend
        </Button>
      ) : null}
      {canReopen ? (
        <Button type="button" variant="secondary" onClick={() => setDialog("REOPEN")}>
          <RotateCcw className="h-4 w-4" aria-hidden /> Reopen for review
        </Button>
      ) : null}

      <ActionDialog
        open={dialog === "APPROVE"}
        onOpenChange={(open) => setDialog(open ? "APPROVE" : null)}
        title="Approve and publish this doctor?"
        description={
          <>
            <span className="font-semibold text-brand-950">{doctorName}</span> will become visible in the public directory and map,
            marked as <span className="font-semibold text-brand-800">Verified</span>. An optional internal note can be added to the audit trail.
          </>
        }
        confirmLabel="Approve & publish"
        noteLabel="Approval note (optional)"
        notePlaceholder="e.g. Licence confirmed with the regional council"
        onConfirm={(note) => run("APPROVE", note)}
      />
      <ActionDialog
        open={dialog === "REJECT"}
        onOpenChange={(open) => setDialog(open ? "REJECT" : null)}
        title="Reject this application?"
        description="The applicant will see your reason in their portal and can correct and resubmit after the record is reopened."
        confirmLabel="Reject application"
        confirmVariant="destructive"
        requireNote
        noteLabel="Reason for rejection"
        noteHint="At least 5 characters. Shown to the applicant."
        notePlaceholder="e.g. Uploaded degree certificate does not match the recorded qualification"
        onConfirm={(note) => run("REJECT", note)}
      />
      <ActionDialog
        open={dialog === "SUSPEND"}
        onOpenChange={(open) => setDialog(open ? "SUSPEND" : null)}
        title="Suspend this doctor's registration?"
        description="The profile is removed from the public directory immediately and the doctor loses editing access until the record is reopened. Existing clinic links are preserved."
        confirmLabel="Suspend registration"
        confirmVariant="destructive"
        requireNote
        noteLabel="Reason for suspension"
        noteHint="At least 5 characters. Shown to the doctor."
        notePlaceholder="e.g. Licence under investigation by the regional council"
        onConfirm={(note) => run("SUSPEND", note)}
      />
      <ActionDialog
        open={dialog === "REOPEN"}
        onOpenChange={(open) => setDialog(open ? "REOPEN" : null)}
        title="Reopen this record for verification?"
        description="The record returns to Pending review. It stays hidden from the public directory until it is approved again; the doctor regains access to update their details."
        confirmLabel="Reopen for review"
        confirmVariant="accent"
        noteLabel="Internal note (optional)"
        onConfirm={(note) => run("REOPEN", note)}
      />
    </div>
  );
}

// ─── Qualification review ────────────────────────────────────────────────────

export function QualificationReviewActions({
  qualificationId,
  qualificationTitle,
  status,
  doctorName,
}: {
  qualificationId: string;
  qualificationTitle: string;
  status: QualificationStatus;
  doctorName: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"VERIFIED" | "REJECTED" | null>(null);
  const [busy, setBusy] = useState(false);

  async function review(next: "VERIFIED" | "REJECTED", note: string) {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/qualifications/${qualificationId}/verify`, {
        method: "POST",
        json: { status: next, note: note || undefined },
      });
      toast.success(next === "VERIFIED" ? "Qualification verified." : "Qualification rejected.");
      setDialog(null);
      router.refresh();
    } catch (error) {
      toast.error(messageOf(error, "Could not update the qualification."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {status !== "VERIFIED" ? (
        <Button type="button" size="sm" disabled={busy} onClick={() => review("VERIFIED", "")}>
          {busy && dialog === null ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCheck className="h-3.5 w-3.5" aria-hidden />}
          Verify
        </Button>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDialog("REJECTED")}>
          <ShieldX className="h-3.5 w-3.5" aria-hidden /> Withdraw verification
        </Button>
      )}
      {status === "PENDING" ? (
        <Button type="button" size="sm" variant="destructive-outline" disabled={busy} onClick={() => setDialog("REJECTED")}>
          <XCircle className="h-3.5 w-3.5" aria-hidden /> Reject
        </Button>
      ) : null}

      <ActionDialog
        open={dialog === "REJECTED"}
        onOpenChange={(open) => setDialog(open ? "REJECTED" : null)}
        title="Reject this qualification?"
        description={
          <>
            <span className="font-semibold text-brand-950">{qualificationTitle}</span> for {doctorName} will be marked as rejected. The
            reason is shown to the doctor so they can upload a corrected certificate.
          </>
        }
        confirmLabel="Reject qualification"
        confirmVariant="destructive"
        requireNote
        minNote={3}
        noteLabel="Reason for rejection"
        noteHint="At least 3 characters. Shown to the doctor."
        notePlaceholder="e.g. Certificate is illegible — please upload a clearer scan"
        onConfirm={(note) => review("REJECTED", note)}
      />
      <ActionDialog
        open={dialog === "VERIFIED"}
        onOpenChange={(open) => setDialog(open ? "VERIFIED" : null)}
        title="Verify this qualification?"
        description={`${qualificationTitle} will count towards the doctor's verification checklist.`}
        confirmLabel="Verify"
        onConfirm={(note) => review("VERIFIED", note)}
      />
    </div>
  );
}
