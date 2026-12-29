import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, FileLock2, ShieldCheck, Stethoscope } from "lucide-react";
import { DoctorRegistrationWizard } from "@/components/registration/doctor-registration-wizard";
import { REGION_NAME } from "@/lib/constants";
import { getActiveDistricts, getVerifiedClinicOptions } from "@/lib/queries/public";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Register as a doctor",
  description:
    `Apply to join the ${REGION_NAME} doctor register. Submit your licence, qualifications and practice details for verification.`,
};

const ASSURANCES = [
  { icon: ShieldCheck, title: "Reviewed before publication", body: "Your profile is private until the Authority verifies your identity, licence and qualifications." },
  { icon: FileLock2, title: "Sensitive data protected", body: "Your national ID number is encrypted at rest and documents are stored outside the public web root." },
  { icon: ClipboardCheck, title: "Track progress in your portal", body: "Sign in any time to see what has been checked and what still needs attention." },
];

export default async function RegisterPage() {
  const [districts, clinics] = await Promise.all([getActiveDistricts(), getVerifiedClinicOptions()]);

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-brand-50/90 to-transparent" />
      <div className="shell relative py-8 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-5 text-xs font-medium text-slate-500">
          <Link href="/" className="hover:text-brand-700">Home</Link>
          <span className="mx-1.5 text-sand-300">/</span>
          <span className="text-slate-700">Register as a doctor</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-end">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <Stethoscope className="h-3.5 w-3.5" aria-hidden /> Join the register
            </p>
            <h1 className="display-title mt-2.5 text-4xl leading-[1.06] sm:text-[50px]">
              Register your practice
            </h1>
            <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-slate-600">
              Complete the form below to apply for inclusion in the public doctor directory. You will need your national ID or passport, your
              medical licence, and a certificate for each qualification you list.
            </p>
          </div>
          <ul className="space-y-3">
            {ASSURANCES.map((a) => (
              <li key={a.title} className="flex items-start gap-3 text-sm">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white text-brand-700 shadow-soft ring-1 ring-sand-200">
                  <a.icon className="h-4 w-4" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold text-brand-950">{a.title}</span>
                  <span className="block text-xs leading-relaxed text-slate-600">{a.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8">
          <DoctorRegistrationWizard
            mode="self"
            districts={districts.map((d) => ({ id: d.id, name: d.name, city: d.city, latitude: d.latitude, longitude: d.longitude }))}
            verifiedClinics={clinics.map((c) => ({ id: c.id, name: c.name, facilityType: c.facilityType, address: c.address, district: { name: c.district.name } }))}
          />
        </div>

        <p className="mt-8 text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
            Sign in to your portal
          </Link>
        </p>
      </div>
    </div>
  );
}
