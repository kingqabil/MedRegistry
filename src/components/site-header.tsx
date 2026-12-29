"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, HeartPulse, Menu, Stethoscope, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME, BRAND_NAME, REGION_NAME } from "@/lib/constants";
import { cn } from "@/lib/format";

const NAV = [
  { href: "/doctors", label: "Find a doctor" },
  { href: "/clinics", label: "Clinics & facilities" },
  { href: "/map", label: "Explore the map" },
];

export function SiteHeader({ user }: { user: { name: string; role: string; home: string } | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-sand-200/80 transition-shadow",
        scrolled ? "glass-nav shadow-[0_10px_30px_-24px_rgba(6,32,26,0.4)]" : "bg-paper/95 backdrop-blur",
      )}
    >
      <div className="shell flex h-[72px] items-center justify-between gap-4">
        <Link href="/" className="group flex items-center gap-2.5" aria-label={`${APP_NAME} home`}>
          <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-brand-800 text-white shadow-soft transition-transform group-hover:-rotate-3">
            <HeartPulse className="h-5 w-5" aria-hidden />
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-paper bg-coral-400" aria-hidden />
          </span>
          <span className="leading-none">
            <span className="block font-display text-[22px] font-semibold tracking-[-0.02em] text-brand-950">{BRAND_NAME}</span>
            <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">{REGION_NAME}</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors",
                  active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-brand-50/70 hover:text-brand-900",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <Button asChild variant="default">
              <Link href={user.home}>
                Open workspace <ArrowUpRight className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost">
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild>
                <Link href="/register">
                  <Stethoscope className="h-4 w-4" aria-hidden /> Register as a doctor
                </Link>
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-sand-300 bg-white text-brand-950 lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
        </button>
      </div>

      {open ? (
        <div id="mobile-nav" className="border-t border-sand-200 bg-paper px-5 pb-5 pt-3 lg:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center justify-between rounded-xl px-3 py-3 text-[15px] font-semibold text-brand-950 hover:bg-brand-50"
              >
                {item.label}
                <ArrowUpRight className="h-4 w-4 text-brand-600" aria-hidden />
              </Link>
            ))}
          </nav>
          <div className="mt-3 grid gap-2 border-t border-sand-200 pt-4">
            {user ? (
              <Button asChild size="lg">
                <Link href={user.home}>Open workspace</Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg">
                  <Link href="/register">Register as a doctor</Link>
                </Button>
                <Button asChild variant="secondary" size="lg">
                  <Link href="/login">Sign in</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
