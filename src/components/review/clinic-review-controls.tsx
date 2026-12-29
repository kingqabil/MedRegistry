"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Ban, Check, CircleAlert, Loader2, Plus, RotateCcw, Unlink, UserPlus, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FormAlert, Select } from "@/components/ui/form";
import { apiRequest, ApiClientError } from "@/lib/client";
import { AFFILIATION_ROLES, AFFILIATION_ROLE_LABELS, type AffiliationRole, type VerificationStatus } from "@/lib/constants";
import { cn } from "@/lib/format";
import { ActionDialog } from "./action-dialog";

function messageOf(error: unknown, fallback: string) {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

// ─── Facility licence check ──────────────────────────────────────────────────

export function ClinicLicenseToggle({
  clinicId,
  licenseVerifiedAt,
  verifiedBy,
  readOnly = false,
}: {
  clinicId: string;
  licenseVerifiedAt: string | null;
  verifiedBy?: string | null;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const verified = Boolean(licenseVerifiedAt);

  async function toggle() {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/clinics/${clinicId}/verify`, { method: "POST", json: { verified: !verified } });
      toast.success(verified ? "Facility licence check cleared." : "Facility licence marked verified.");
      startTransition(() => router.refresh());
    } catch (error) {
      toast.error(messageOf(error, "Could not update the licence check."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
          verified ? "bg-brand-50 text-brand-700" : "bg-sand-100 text-slate-400",
        )}
      >
        {verified ? <BadgeCheck className="h-5 w-5" aria-hidden /> : <CircleAlert className="h-5 w-5" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-brand-950">Facility licence</p>
        <p className="text-xs leading-relaxed text-slate-500">Facility licence number, premises and expiry confirmed against the uploaded certificate.</p>
        {verified && licenseVerifiedAt ? (
          <p className="mt-0.5 text-xs font-semibold text-brand-700">
            Verified{verifiedBy ? ` by ${verifiedBy}` : ""} on {licenseVerifiedAt}
          </p>
        ) : (
          <p className="mt-0.5 text-xs font-semibold text-amber-700">Not yet verified</p>
        )}
      </div>
      {readOnly ? null : (
        <Button type="button" size="sm" variant={verified ? "outline" : "default"} disabled={busy || pending} onClick={toggle}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : verified ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
          {verified ? "Clear" : "Mark verified"}
        </Button>
      )}
    </div>
  );
}

// ─── Clinic status transitions ───────────────────────────────────────────────

type ClinicAction = "APPROVE" | "REJECT" | "SUSPEND" | "REOPEN";

export function ClinicStatusActions({
  clinicId,
  clinicName,
  status,
  blockers,
}: {
  clinicId: string;
  clinicName: string;
  status: VerificationStatus;
  blockers: string[];
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<ClinicAction | null>(null);
  const canApprove = status === "PENDING" || status === "SUSPENDED" || status === "EXPIRED";
  const canReject = status === "PENDING";
  const canSuspend = status === "VERIFIED";
  const canReopen = status === "REJECTED" || status === "SUSPENDED" || status === "EXPIRED";

  async function run(action: ClinicAction, note: string) {
    await apiRequest(`/api/admin/clinics/${clinicId}/status`, { method: "POST", json: { action, note: note || undefined } });
    toast.success(
      action === "APPROVE"
        ? "Clinic approved and published in the public directory."
        : action === "REJECT"
          ? "Clinic rejected."
          : action === "SUSPEND"
            ? "Clinic suspended and hidden from the public directory."
            : "Clinic reopened for verification.",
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
        title="Approve and publish this facility?"
        description={
          <>
            <span className="font-semibold text-brand-950">{clinicName}</span> will appear in the public directory and on the map. Doctors linked
            to it can then be found under this facility.
          </>
        }
        confirmLabel="Approve & publish"
        noteLabel="Approval note (optional)"
        notePlaceholder="e.g. Facility licence and premises confirmed"
        onConfirm={(note) => run("APPROVE", note)}
      />
      <ActionDialog
        open={dialog === "REJECT"}
        onOpenChange={(open) => setDialog(open ? "REJECT" : null)}
        title="Reject this facility application?"
        description="The facility stays hidden from the public directory. Its owner sees your reason and can resubmit after the record is reopened."
        confirmLabel="Reject facility"
        confirmVariant="destructive"
        requireNote
        noteLabel="Reason for rejection"
        noteHint="At least 5 characters."
        notePlaceholder="e.g. Facility licence expired — upload the renewed certificate"
        onConfirm={(note) => run("REJECT", note)}
      />
      <ActionDialog
        open={dialog === "SUSPEND"}
        onOpenChange={(open) => setDialog(open ? "SUSPEND" : null)}
        title="Suspend this facility?"
        description="The facility is removed from the public directory and map immediately, and its owner cannot upload documents or edit it while suspended."
        confirmLabel="Suspend facility"
        confirmVariant="destructive"
        requireNote
        noteLabel="Reason for suspension"
        noteHint="At least 5 characters. Shown to the facility owner."
        notePlaceholder="e.g. Facility licence under review by the district health office"
        onConfirm={(note) => run("SUSPEND", note)}
      />
      <ActionDialog
        open={dialog === "REOPEN"}
        onOpenChange={(open) => setDialog(open ? "REOPEN" : null)}
        title="Reopen this facility for verification?"
        description="The facility returns to Pending review and stays hidden from the public directory until it is approved again."
        confirmLabel="Reopen for review"
        confirmVariant="accent"
        noteLabel="Internal note (optional)"
        onConfirm={(note) => run("REOPEN", note)}
      />
    </div>
  );
}

// ─── Link a doctor to a clinic ───────────────────────────────────────────────

export interface DoctorChoice {
  id: string;
  fullName: string;
  registrationNumber: string;
  primarySpecialization: string;
  verificationStatus: string;
}

export function AddClinicDoctor({ clinicId, doctors }: { clinicId: string; doctors: DoctorChoice[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [doctorId, setDoctorId] = useState("");
  const [role, setRole] = useState<AffiliationRole>("FULL_TIME_PRACTITIONER");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) {
      setDoctorId("");
      setRole("FULL_TIME_PRACTITIONER");
      setError(null);
      setPending(false);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!doctorId) {
      setError("Choose a doctor to link.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await apiRequest(`/api/clinics/${clinicId}/affiliations`, { method: "POST", json: { doctorId, role } });
      toast.success("Doctor linked to this facility.");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(messageOf(err, "Could not link the doctor."));
      setPending(false);
    }
  }

  return (
    <>
      <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <UserPlus className="h-4 w-4" aria-hidden /> Link a doctor
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link a doctor to this facility</DialogTitle>
            <DialogDescription>
              Creates an association. The doctor can then set consultation days and hours from their portal, or staff can edit the schedule later.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {error ? <FormAlert tone="error">{error}</FormAlert> : null}
            <Field label="Doctor" htmlFor="add-aff-doctor" required>
              <Select id="add-aff-doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                <option value="">Select a doctor…</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} · {d.registrationNumber} · {d.primarySpecialization}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Role at this facility" htmlFor="add-aff-role" required>
              <Select id="add-aff-role" value={role} onChange={(e) => setRole(e.target.value as AffiliationRole)}>
                {AFFILIATION_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {AFFILIATION_ROLE_LABELS[r]}
                  </option>
                ))}
              </Select>
            </Field>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
                Link doctor
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Unlink a doctor from a clinic ───────────────────────────────────────────

export function UnlinkAffiliationButton({ affiliationId, doctorName }: { affiliationId: string; doctorName: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function unlink() {
    await apiRequest(`/api/affiliations/${affiliationId}`, { method: "DELETE" });
    toast.success("Doctor unlinked from this facility.");
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-sand-300 bg-white px-2.5 text-xs font-semibold text-coral-700 transition-colors hover:border-coral-300 hover:bg-coral-50"
      >
        <Unlink className="h-3.5 w-3.5" aria-hidden /> Unlink
      </button>
      <ActionDialog
        open={open}
        onOpenChange={setOpen}
        title="Unlink this doctor?"
        description={
          <>
            <span className="font-semibold text-brand-950">{doctorName}</span> will be removed from this facility. Their doctor record and other
            clinic links are not affected.
          </>
        }
        confirmLabel="Unlink doctor"
        confirmVariant="destructive"
        onConfirm={unlink}
      />
    </>
  );
}
