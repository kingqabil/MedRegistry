import Link from "next/link";
import { HeartPulse, LockKeyhole, ShieldCheck } from "lucide-react";
import { APP_NAME, BRAND_NAME, REGION_NAME } from "@/lib/constants";

const COLUMNS = [
  {
    title: "Public directory",
    links: [
      { href: "/doctors", label: "Find a doctor" },
      { href: "/clinics", label: "Clinics & facilities" },
      { href: "/map", label: "Registry map" },
    ],
  },
  {
    title: "For doctors",
    links: [
      { href: "/register", label: "Register your practice" },
      { href: "/login", label: "Doctor portal sign in" },
      { href: "/doctors", label: "How verification works" },
    ],
  },
  {
    title: "For the authority",
    links: [
      { href: "/login", label: "Authority sign in" },
      { href: "/login", label: "Registration officer sign in" },
      { href: "/api/public/stats", label: "Public registry statistics" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-sand-200 bg-sand-50">
      <div className="shell grid gap-10 py-14 lg:grid-cols-[1.4fr_2fr]">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-800 text-white">
              <HeartPulse className="h-5 w-5" aria-hidden />
            </span>
            <div className="leading-none">
              <span className="block font-display text-[22px] font-semibold tracking-[-0.02em] text-brand-950">{BRAND_NAME}</span>
              <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">{REGION_NAME}</span>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            The official register of licensed physicians and healthcare facilities. Every profile marked Verified has had its identity, medical licence and qualifications reviewed by the Regional Health Authority.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-[11px] font-semibold text-brand-800">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white px-2.5 py-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Authority-verified records
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sand-300 bg-white px-2.5 py-1 text-slate-600">
              <LockKeyhole className="h-3.5 w-3.5" aria-hidden /> Encrypted identity data
            </span>
          </div>
        </div>

        <div className="grid gap-8 sm:grid-cols-3">
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">{column.title}</h3>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={`${column.title}-${link.label}`}>
                    <Link href={link.href} className="text-sm font-medium text-brand-950/80 transition-colors hover:text-brand-700">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-sand-200">
        <div className="shell flex flex-col gap-2 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {APP_NAME}. Demonstration registry for licensed healthcare professionals.</p>
          <p>Licence expiry alerts run automatically · Records update in real time</p>
        </div>
      </div>
    </footer>
  );
}
