"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { ApiClientError, apiRequest } from "@/lib/client";

const DEMO_ACCOUNTS = [
  { role: "Regional Health Authority", email: "admin@medreg.health", password: "Admin@12345", hint: "Verification, analytics, audit" },
  { role: "Registration Officer", email: "officer@medreg.health", password: "Officer@12345", hint: "Register doctors & clinics" },
  { role: "Verified Doctor", email: "doctor@medreg.health", password: "Doctor@12345", hint: "Self-service doctor portal" },
] as const;

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    if (!email.trim() || !password) {
      setError("Enter your email address and password.");
      return;
    }
    setSubmitting(true);
    try {
      const data = await apiRequest<{ redirectTo: string }>("/api/auth/login", {
        method: "POST",
        json: { email: email.trim(), password },
      });
      toast.success("Signed in successfully");
      router.replace(safeNext ?? data.redirectTo);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError("Something went wrong. Please try again.");
      }
      setSubmitting(false);
    }
  }

  function fillDemo(account: (typeof DEMO_ACCOUNTS)[number]) {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
    setFieldErrors({});
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmit} noValidate className="card-surface p-6 sm:p-8">
        <div className="mb-6">
          <p className="eyebrow">Secure sign in</p>
          <h2 className="mt-1.5 font-display text-[26px] leading-tight text-brand-950">Access your workspace</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Use the email address linked to your registry account. Sessions expire automatically after 8 hours.
          </p>
        </div>

        {error ? (
          <FormAlert tone="error" className="mb-5">
            {error}
          </FormAlert>
        ) : null}

        <div className="space-y-4">
          <Field label="Email address" htmlFor="login-email" error={fieldErrors.email?.[0]} required>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input
                id="login-email"
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.org"
                className="pl-10"
                aria-invalid={Boolean(fieldErrors.email) || undefined}
              />
            </div>
          </Field>

          <Field label="Password" htmlFor="login-password" error={fieldErrors.password?.[0]} required>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="pl-10 pr-11"
                aria-invalid={Boolean(fieldErrors.password) || undefined}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 hover:bg-sand-100 hover:text-brand-950"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
              </button>
            </div>
          </Field>
        </div>

        <Button type="submit" size="lg" className="mt-6 w-full" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Signing in…
            </>
          ) : (
            <>
              Sign in to MedRegistry <ArrowRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </Button>

        <p className="mt-5 text-center text-sm text-slate-600">
          New doctor?{" "}
          <Link href="/register" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Create an account and register your practice
          </Link>
        </p>
      </form>

      <div className="rounded-2xl border border-sand-200 bg-sand-50/80 p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-bold text-brand-950">Demo accounts</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-brand-600" aria-hidden /> Seeded for evaluation
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Select an account to fill the form automatically, then press sign in.
        </p>
        <ul className="mt-3 grid gap-2">
          {DEMO_ACCOUNTS.map((account) => (
            <li key={account.email}>
              <button
                type="button"
                onClick={() => fillDemo(account)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-sand-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-brand-300 hover:bg-brand-50/60"
              >
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-brand-950">{account.role}</span>
                  <span className="block truncate font-mono text-[11px] text-slate-500">{account.email}</span>
                </span>
                <span className="shrink-0 rounded-lg bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700">Use</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
