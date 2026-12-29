"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox, Field, FormAlert, Input, Select, inputClass } from "@/components/ui/form";
import { ApiClientError, apiRequest, errorFor } from "@/lib/client";
import { ROLE_LABELS, type Role } from "@/lib/constants";
import { formatDate, formatDateTime, initials } from "@/lib/format";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  linkedDoctor: {
    id: string;
    registrationNumber: string;
    verificationStatus: string;
  } | null;
}

type StaffRole = "SUPER_ADMIN" | "REGISTRATION_OFFICER";

const STAFF_ROLE_OPTIONS: Array<{ value: StaffRole; label: string; hint: string }> = [
  {
    value: "REGISTRATION_OFFICER",
    label: "Registration Officer",
    hint: "Registers doctors and clinics; edits reset records to pending review.",
  },
  {
    value: "SUPER_ADMIN",
    label: "Regional Health Authority (Super admin)",
    hint: "Approves records, manages districts, users, alerts and audit trail.",
  },
];

const ROLE_BADGE: Record<Role, string> = {
  SUPER_ADMIN: "border-brand-200 bg-brand-50 text-brand-800",
  REGISTRATION_OFFICER: "border-sky-200 bg-sky-50 text-sky-800",
  DOCTOR: "border-sand-300 bg-sand-50 text-slate-700",
};

function roleLabel(role: Role) {
  return role === "SUPER_ADMIN" ? "Regional Health Authority" : ROLE_LABELS[role];
}

/** Generate a 16-character password that satisfies the server password policy. */
function generatePassword() {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%&*?";
  const all = upper + lower + digits + symbols;
  const rnd = new Uint32Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(rnd);
  else for (let i = 0; i < rnd.length; i += 1) rnd[i] = Math.floor(Math.random() * 0xffffffff);
  const chars = [
    upper[rnd[0] % upper.length],
    lower[rnd[1] % lower.length],
    digits[rnd[2] % digits.length],
    symbols[rnd[3] % symbols.length],
  ];
  for (let i = 4; i < 16; i += 1) chars.push(all[rnd[i] % all.length]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = rnd[i] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete = "new-password",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: React.ReactNode;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(true);
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success("Password copied to clipboard");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy. Select the password and copy it manually.");
    }
  }

  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Input
            id={id}
            type={visible ? "text" : "password"}
            autoComplete={autoComplete}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="pr-11 font-mono text-[13px]"
            aria-invalid={Boolean(error) || undefined}
            spellCheck={false}
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-xl text-slate-500 transition-colors hover:text-brand-800"
            aria-label={visible ? "Hide password" : "Show password"}
            title={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" size="sm" className="h-11" onClick={() => onChange(generatePassword())}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Generate
          </Button>
          <Button type="button" variant="secondary" size="sm" className="h-11" onClick={copy} disabled={!value}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} Copy
          </Button>
        </div>
      </div>
    </Field>
  );
}

function formMessage(error: Error | null) {
  if (!error) return null;
  if (error instanceof ApiClientError) {
    return (
      error.formErrors[0] ??
      (Object.keys(error.fieldErrors).length === 0 ? error.message : undefined) ??
      null
    );
  }
  return error.message;
}

export function UserManager({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | Role>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.isActive) return false;
      if (statusFilter === "INACTIVE" && u.isActive) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? "").toLowerCase().includes(q) ||
        (u.linkedDoctor?.registrationNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [users, query, roleFilter, statusFilter]);

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4 shadow-soft lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="user-search" className="sr-only">
            Search users
          </label>
          <input
            id="user-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, email, phone or registration number"
            className={`${inputClass} pl-9`}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <label htmlFor="user-role-filter" className="sr-only">
            Filter by role
          </label>
          <Select
            id="user-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as "ALL" | Role)}
            className="sm:w-[220px]"
          >
            <option value="ALL">All roles</option>
            <option value="SUPER_ADMIN">Regional Health Authority</option>
            <option value="REGISTRATION_OFFICER">Registration Officer</option>
            <option value="DOCTOR">Doctor</option>
          </Select>
          <label htmlFor="user-status-filter" className="sr-only">
            Filter by status
          </label>
          <Select
            id="user-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")}
            className="sm:w-[150px]"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
          <Button type="button" onClick={() => setCreateOpen(true)} className="col-span-2 sm:ml-auto">
            <UserPlus className="h-4 w-4" aria-hidden /> Add staff user
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white px-6 py-12 text-center">
          <Users className="mx-auto h-7 w-7 text-brand-500" aria-hidden />
          <p className="mt-2 font-display text-xl text-brand-950">No matching accounts</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            {users.length === 0
              ? "Create the first staff account to give someone access to the workspace."
              : "Try a different search term or clear the role and status filters."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-sand-200 bg-white shadow-soft">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <caption className="sr-only">
                User accounts, roles, login status and last sign-in times
              </caption>
              <thead>
                <tr className="border-b border-sand-200 bg-sand-50/70 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  <th scope="col" className="px-4 py-3 font-bold">User</th>
                  <th scope="col" className="px-4 py-3 font-bold">Role</th>
                  <th scope="col" className="px-4 py-3 font-bold">Phone</th>
                  <th scope="col" className="px-4 py-3 font-bold">Status</th>
                  <th scope="col" className="px-4 py-3 font-bold">Last sign-in</th>
                  <th scope="col" className="px-4 py-3 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id} className="border-b border-sand-100 align-top last:border-0 hover:bg-sand-50/40">
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-3">
                          <span
                            className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-700 to-brand-900 text-[11px] font-bold text-brand-50"
                            aria-hidden
                          >
                            {initials(u.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-1.5 font-semibold text-brand-950">
                              <span className="break-words">{u.name}</span>
                              {isSelf ? (
                                <span className="rounded-full border border-coral-200 bg-coral-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-coral-700">
                                  You
                                </span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 break-all text-xs text-slate-500">{u.email}</p>
                            {u.linkedDoctor ? (
                              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                                <Stethoscope className="h-3 w-3 text-brand-600" aria-hidden />
                                Linked to {u.linkedDoctor.registrationNumber}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold leading-tight ${ROLE_BADGE[u.role]}`}
                        >
                          {roleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600">
                        {u.phone ? <span className="font-mono">{u.phone}</span> : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={
                            u.isActive
                              ? "inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800"
                              : "inline-flex items-center gap-1.5 rounded-full border border-sand-300 bg-sand-100 px-2.5 py-1 text-[11px] font-bold text-slate-500"
                          }
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${u.isActive ? "bg-brand-600" : "bg-slate-400"}`}
                            aria-hidden
                          />
                          {u.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        {u.lastLoginAt ? (
                          <span className="font-medium text-brand-950">{formatDateTime(u.lastLoginAt)}</span>
                        ) : (
                          <span className="text-slate-500">Never signed in</span>
                        )}
                        <span className="mt-0.5 block text-[11px] text-slate-500">Added {formatDate(u.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button type="button" size="sm" variant="secondary" onClick={() => setEditTarget(u)}>
                            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                          </Button>
                          <Button type="button" size="sm" variant="outline" onClick={() => setResetTarget(u)}>
                            <KeyRound className="h-3.5 w-3.5" aria-hidden /> Reset password
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sand-200 bg-sand-50/50 px-4 py-2.5 text-xs text-slate-500">
            <span>
              Showing {filtered.length} of {users.length} account{users.length === 1 ? "" : "s"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" aria-hidden />
              Passwords are stored as one-way hashes and are never displayed
            </span>
          </div>
        </div>
      )}

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      <EditUserDialog
        target={editTarget}
        currentUserId={currentUserId}
        onClose={() => setEditTarget(null)}
      />
      <ResetPasswordDialog target={resetTarget} onClose={() => setResetTarget(null)} />
    </>
  );
}

function CreateUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("REGISTRATION_OFFICER");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiClientError | Error | null>(null);
  const [pending, setPending] = useState(false);

  function reset() {
    setName("");
    setEmail("");
    setPhone("");
    setRole("REGISTRATION_OFFICER");
    setPassword("");
    setError(null);
    setPending(false);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await apiRequest("/api/admin/users", {
        method: "POST",
        json: {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim() || undefined,
          role,
          password,
          isActive: true,
        },
      });
      toast.success("Staff account created.");
      reset();
      onOpenChange(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not create the account."));
      setPending(false);
    }
  }

  const fieldErrors = (field: string) => (error instanceof ApiClientError ? errorFor(error, field) : undefined);
  const message = formMessage(error);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Add a staff user</DialogTitle>
          <DialogDescription>
            Create a Regional Health Authority or Registration Officer login. Doctor logins are created automatically
            when a doctor registers or when a doctor account is added to a practitioner record.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          {message ? <FormAlert tone="error">{message}</FormAlert> : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" htmlFor="cu-name" error={fieldErrors("name")} required>
              <Input
                id="cu-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Hodan Ismail"
                autoComplete="off"
                maxLength={120}
                aria-invalid={Boolean(fieldErrors("name")) || undefined}
                required
              />
            </Field>
            <Field label="Phone" htmlFor="cu-phone" hint="Optional" error={fieldErrors("phone")}>
              <Input
                id="cu-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+252 63 555 0000"
                autoComplete="off"
                maxLength={22}
                aria-invalid={Boolean(fieldErrors("phone")) || undefined}
              />
            </Field>
          </div>

          <Field label="Email (sign-in name)" htmlFor="cu-email" error={fieldErrors("email")} required>
            <Input
              id="cu-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@medreg.health"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={160}
              aria-invalid={Boolean(fieldErrors("email")) || undefined}
              required
            />
          </Field>

          <Field label="Role" htmlFor="cu-role" error={fieldErrors("role")} required>
            <Select
              id="cu-role"
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              aria-invalid={Boolean(fieldErrors("role")) || undefined}
            >
              {STAFF_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
          <p className="-mt-2 text-xs leading-relaxed text-slate-500">
            {STAFF_ROLE_OPTIONS.find((option) => option.value === role)?.hint}
          </p>

          <PasswordInput
            id="cu-password"
            label="Temporary password"
            value={password}
            onChange={setPassword}
            error={fieldErrors("password")}
            hint="At least 8 characters with uppercase, lowercase and a number. Share it securely; the user can change it later."
          />

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                reset();
                onOpenChange(false);
              }}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UserPlus className="h-4 w-4" aria-hidden />}
              {pending ? "Creating…" : "Create account"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({
  target,
  currentUserId,
  onClose,
}: {
  target: UserRow | null;
  currentUserId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  return (
    <Dialog open={Boolean(target)} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-w-xl">
        {target ? (
          <EditUserForm
            key={target.id}
            target={target}
            isSelf={target.id === currentUserId}
            onDone={() => {
              onClose();
              router.refresh();
            }}
            onCancel={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EditUserForm({
  target,
  isSelf,
  onDone,
  onCancel,
}: {
  target: UserRow;
  isSelf: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(target.name);
  const [email, setEmail] = useState(target.email);
  const [phone, setPhone] = useState(target.phone ?? "");
  const [role, setRole] = useState<Role>(target.role);
  const [isActive, setIsActive] = useState(target.isActive);
  const [error, setError] = useState<ApiClientError | Error | null>(null);
  const [pending, setPending] = useState(false);

  const isDoctorAccount = target.role === "DOCTOR";
  const roleLocked = isSelf || isDoctorAccount;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const payload: Record<string, unknown> = {};
    if (name.trim() !== target.name) payload.name = name.trim();
    if (email.trim().toLowerCase() !== target.email) payload.email = email.trim().toLowerCase();
    const nextPhone = phone.trim();
    if (nextPhone !== (target.phone ?? "")) payload.phone = nextPhone || null;
    if (!roleLocked && role !== target.role) payload.role = role;
    if (!isSelf && isActive !== target.isActive) payload.isActive = isActive;

    if (Object.keys(payload).length === 0) {
      toast("No changes to save.");
      onDone();
      return;
    }

    setPending(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${target.id}`, { method: "PATCH", json: payload });
      toast.success("User updated.");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not update the user."));
      setPending(false);
    }
  }

  const fieldErrors = (field: string) => (error instanceof ApiClientError ? errorFor(error, field) : undefined);
  const message = formMessage(error);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit {target.name}</DialogTitle>
        <DialogDescription>
          Update the account&apos;s profile, role or access. Changing the email, role or status immediately signs the
          user out of all sessions.
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {message ? <FormAlert tone="error">{message}</FormAlert> : null}
        {isSelf ? (
          <FormAlert tone="info">
            This is your own account. For safety you cannot change your own role or deactivate yourself, and at least
            one active Regional Health Authority account must always remain.
          </FormAlert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="eu-name" error={fieldErrors("name")} required>
            <Input
              id="eu-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              maxLength={120}
              aria-invalid={Boolean(fieldErrors("name")) || undefined}
              required
            />
          </Field>
          <Field label="Phone" htmlFor="eu-phone" hint="Leave blank to remove" error={fieldErrors("phone")}>
            <Input
              id="eu-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+252 63 555 0000"
              autoComplete="off"
              maxLength={22}
              aria-invalid={Boolean(fieldErrors("phone")) || undefined}
            />
          </Field>
        </div>

        <Field label="Email (sign-in name)" htmlFor="eu-email" error={fieldErrors("email")} required>
          <Input
            id="eu-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={160}
            aria-invalid={Boolean(fieldErrors("email")) || undefined}
            required
          />
        </Field>

        <Field
          label="Role"
          htmlFor="eu-role"
          error={fieldErrors("role")}
          hint={
            isDoctorAccount
              ? "Doctor accounts are linked to practitioner records and cannot be converted to staff roles here."
              : isSelf
                ? "You cannot change your own role."
                : undefined
          }
          required
        >
          {isDoctorAccount ? (
            <Input id="eu-role" value={roleLabel(target.role)} disabled readOnly />
          ) : (
            <Select
              id="eu-role"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              disabled={roleLocked}
              aria-invalid={Boolean(fieldErrors("role")) || undefined}
            >
              {STAFF_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Checkbox
          checked={isActive}
          disabled={isSelf || pending}
          onChange={(e) => setIsActive(e.target.checked)}
          className={
            isSelf
              ? "rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3 opacity-70"
              : "rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3"
          }
          label={
            <span>
              <span className="block font-semibold text-brand-950">Account active</span>
              <span className="block text-xs text-slate-500">
                {isSelf
                  ? "You cannot deactivate your own account."
                  : "Inactive users cannot sign in; their existing sessions are revoked immediately."}
              </span>
            </span>
          }
        />

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

function ResetPasswordDialog({ target, onClose }: { target: UserRow | null; onClose: () => void }) {
  const router = useRouter();
  return (
    <Dialog open={Boolean(target)} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent className="max-w-lg">
        {target ? (
          <ResetPasswordForm
            key={target.id}
            target={target}
            onDone={() => {
              onClose();
              router.refresh();
            }}
            onCancel={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordForm({
  target,
  onDone,
  onCancel,
}: {
  target: UserRow;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiClientError | Error | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${target.id}/password`, {
        method: "POST",
        json: { newPassword: password },
      });
      toast.success(`Password reset for ${target.name}. Existing sessions were signed out.`);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not reset the password."));
      setPending(false);
    }
  }

  const fieldErrors = (field: string) => (error instanceof ApiClientError ? errorFor(error, field) : undefined);
  const message = formMessage(error);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Reset password</DialogTitle>
        <DialogDescription>
          Set a new password for <span className="font-semibold text-brand-950">{target.name}</span> ({target.email}).
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <FormAlert tone="info">
          Existing passwords are stored as one-way bcrypt hashes and cannot be viewed or recovered. Setting a new
          password here replaces the old one and signs this user out of every session immediately.
        </FormAlert>
        {message ? <FormAlert tone="error">{message}</FormAlert> : null}

        <PasswordInput
          id="rp-password"
          label="New password"
          value={password}
          onChange={setPassword}
          error={fieldErrors("newPassword")}
          hint="At least 8 characters with uppercase, lowercase and a number. Generate one and share it securely."
        />

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <KeyRound className="h-4 w-4" aria-hidden />}
            {pending ? "Resetting…" : "Set new password"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
