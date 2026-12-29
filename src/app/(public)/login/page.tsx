import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, BellRing, FileLock2, HeartPulse, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser, homePathForRole } from "@/lib/auth";
import { APP_NAME, BRAND_NAME } from "@/lib/constants";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: `Sign in to the ${APP_NAME} authority workspace, registration desk or doctor portal.`,
};

const POINTS = [
  { icon: ShieldCheck, title: "Role-based workspaces", body: "Authority, registration officers and doctors each get only the tools and records their role allows." },
  { icon: FileLock2, title: "Private by default", body: "Identity documents are stored outside the public web root and streamed only through audited, access-checked endpoints." },
  { icon: BellRing, title: "Nothing lapses quietly", body: "Licence expiry is monitored daily with alerts at 30 days so verified listings stay current." },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await getCurrentUser();
  if (user) redirect(homePathForRole(user.role));
  const { next } = await searchParams;

  return (
    <div className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute inset-0 paper-grid opacity-60" />
      <div aria-hidden className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand-200/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -right-24 bottom-0 h-[380px] w-[380px] rounded-full bg-coral-100/70 blur-3xl" />

      <div className="shell relative grid gap-10 py-12 lg:grid-cols-[1fr_480px] lg:items-center lg:py-20">
        <div className="animate-fade-up">
          <p className="eyebrow">{BRAND_NAME} accounts</p>
          <h1 className="display-title mt-3 text-4xl leading-[1.06] sm:text-[52px]">
            The region&apos;s register,<br />
            <span className="italic text-brand-700">in your hands.</span>
          </h1>
          <p className="mt-5 max-w-lg text-[16px] leading-relaxed text-slate-600">
            Sign in to review applications, keep practitioner records accurate, or manage your own professional
            profile — depending on your role in the registry.
          </p>

          <ul className="mt-8 space-y-4">
            {POINTS.map((point) => (
              <li key={point.title} className="flex items-start gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-sand-200 bg-white text-brand-700 shadow-soft">
                  <point.icon className="h-5 w-5" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-brand-950">{point.title}</p>
                  <p className="mt-0.5 max-w-md text-sm leading-relaxed text-slate-600">{point.body}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border border-sand-200 bg-white/70 px-5 py-4 text-sm">
            <span className="flex items-center gap-2 font-semibold text-brand-950"><HeartPulse className="h-4 w-4 text-brand-600" aria-hidden /> {APP_NAME}</span>
            <span className="flex items-center gap-1.5 text-slate-600"><BadgeCheck className="h-4 w-4 text-brand-600" aria-hidden /> Verified by the Regional Health Authority</span>
            <Link href="/" className="ml-auto font-semibold text-brand-700 underline-offset-2 hover:underline">Back to directory</Link>
          </div>
        </div>

        <div className="animate-fade-up [animation-delay:100ms]">
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
