"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { ApiClientError, apiRequest } from "@/lib/client";

/** Signed-in password change. Other sessions are revoked; this session is refreshed. */
export function ChangePasswordForm() {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setFormError(null);
    const local: Record<string, string[]> = {};
    if (!currentPassword) local.currentPassword = ["Enter your current password"];
    if (newPassword.length < 8) local.newPassword = ["Use at least 8 characters"];
    else if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      local.newPassword = ["Include uppercase, lowercase and a number"];
    }
    if (confirm !== newPassword) local.confirm = ["Passwords do not match"];
    if (Object.keys(local).length > 0) {
      setErrors(local);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await apiRequest("/api/auth/change-password", {
        method: "POST",
        json: { currentPassword, newPassword },
      });
      toast.success("Password changed. Other sessions were signed out.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrors(error.fieldErrors);
        setFormError(error.message);
      } else {
        setFormError("Could not change your password. Please try again.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? <FormAlert tone="error">{formError}</FormAlert> : null}
      <Field label="Current password" htmlFor="cp-current" error={errors.currentPassword?.[0]} required>
        <Input
          id="cp-current"
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          aria-invalid={Boolean(errors.currentPassword) || undefined}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="New password"
          htmlFor="cp-new"
          error={errors.newPassword?.[0]}
          hint="At least 8 characters with uppercase, lowercase and a number"
          required
        >
          <Input
            id="cp-new"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            aria-invalid={Boolean(errors.newPassword) || undefined}
          />
        </Field>
        <Field label="Confirm new password" htmlFor="cp-confirm" error={errors.confirm?.[0]} required>
          <Input
            id="cp-confirm"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={Boolean(errors.confirm) || undefined}
          />
        </Field>
      </div>
      <p className="text-xs leading-relaxed text-slate-500">
        Changing your password signs out every other session. You will stay signed in here.
      </p>
      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <KeyRound className="h-4 w-4" aria-hidden />}
          {pending ? "Updating…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
