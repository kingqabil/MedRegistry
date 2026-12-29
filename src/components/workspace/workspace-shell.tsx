"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  Building2,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  ScrollText,
  Stethoscope,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/client";
import { APP_NAME, BRAND_NAME, REGION_NAME, ROLE_LABELS, type Role } from "@/lib/constants";
import { cn, initials } from "@/lib/format";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

function navFor(role: Role): NavGroup[] {
  if (role === "SUPER_ADMIN") {
    return [
      {
        label: "Overview",
        items: [
          { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
          { href: "/admin/verifications", label: "Verification queue", icon: ClipboardCheck },
          { href: "/admin/notifications", label: "Alerts & notices", icon: Bell },
        ],
      },
      {
        label: "Registry",
        items: [
          { href: "/admin/doctors", label: "Doctors", icon: Stethoscope, exact: true },
          { href: "/admin/clinics", label: "Clinics & facilities", icon: Building2, exact: true },
          { href: "/admin/districts", label: "Districts", icon: Map },
        ],
      },
      {
        label: "Governance",
        items: [
          { href: "/admin/users", label: "Users & access", icon: Users },
          { href: "/admin/audit", label: "Audit trail", icon: ScrollText },
        ],
      },
    ];
  }
  if (role === "REGISTRATION_OFFICER") {
    return [
      {
        label: "Desk",
        items: [{ href: "/officer", label: "Overview", icon: LayoutDashboard, exact: true }],
      },
      {
        label: "Doctors",
        items: [
          { href: "/officer/doctors", label: "Doctor register", icon: Stethoscope, exact: true },
          { href: "/officer/doctors/new", label: "Register a doctor", icon: PlusCircle, exact: true },
        ],
      },
      {
        label: "Facilities",
        items: [
          { href: "/officer/clinics", label: "Clinic register", icon: Building2, exact: true },
          { href: "/officer/clinics/new", label: "Register a clinic", icon: PlusCircle, exact: true },
        ],
      },
    ];
  }
  return [
    {
      label: "My practice",
      items: [
        { href: "/portal", label: "Overview", icon: LayoutDashboard, exact: true },
        { href: "/portal/profile", label: "Profile & documents", icon: UserRound },
        { href: "/portal/qualifications", label: "Qualifications", icon: GraduationCap },
        { href: "/portal/clinics", label: "My clinics", icon: Building2 },
      ],
    },
    {
      label: "Account",
      items: [{ href: "/portal/account", label: "Security", icon: Users }],
    },
  ];
}

const SIDEBAR_COLLAPSED_KEY = "medreg.workspace.sidebar-collapsed";

export function WorkspaceShell({
  user,
  children,
}: {
  user: { id: string; name: string; email: string; role: Role };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const groups = navFor(user.role);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Restore the desktop sidebar preference after mount (safe for SSR).
  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
    } catch {
      /* storage unavailable (private mode) — keep expanded */
    }
  }, []);

  function toggleSidebar() {
    setCollapsed((previous) => {
      const next = !previous;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        /* ignore persistence failures */
      }
      return next;
    });
  }

  async function signOut() {
    setSigningOut(true);
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      toast.success("Signed out");
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  const isActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  function renderSidebar(compact: boolean) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className={cn("flex items-center pb-4 pt-5", compact ? "justify-center px-3" : "justify-between px-5")}>
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-xl"
            aria-label={`${APP_NAME} — public site`}
            title={compact ? APP_NAME : undefined}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-700 text-white shadow-sm">
              <HeartPulse className="h-5 w-5" aria-hidden />
            </span>
            {compact ? null : (
              <span className="min-w-0 leading-tight">
                <span className="block font-display text-[19px] font-semibold text-brand-950">{BRAND_NAME}</span>
                <span className="block truncate text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500" title={REGION_NAME}>
                  {REGION_NAME}
                </span>
              </span>
            )}
          </Link>
          {compact ? null : (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-2 text-slate-500 hover:bg-sand-100 lg:hidden"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-4 overflow-y-auto px-3 pb-4">
          {groups.map((group, groupIndex) => (
            <div key={group.label}>
              <p
                className={cn(
                  "text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400",
                  compact ? "sr-only" : "px-3 pb-1.5",
                )}
              >
                {group.label}
              </p>
              {compact && groupIndex > 0 ? <div className="mx-auto mb-3 h-px w-7 bg-sand-200" aria-hidden /> : null}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(item);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        aria-label={compact ? item.label : undefined}
                        title={compact ? item.label : undefined}
                        className={cn(
                          "flex items-center rounded-xl text-sm font-semibold transition-colors",
                          compact ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2",
                          active
                            ? "bg-brand-700 text-white shadow-sm"
                            : "text-slate-700 hover:bg-brand-50 hover:text-brand-900",
                        )}
                      >
                        <item.icon
                          className={cn("h-4 w-4 shrink-0", active ? "text-brand-100" : "text-brand-600")}
                          aria-hidden
                        />
                        {compact ? null : item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-sand-200 p-3">
          <div
            className={cn("flex items-center rounded-xl bg-sand-50", compact ? "justify-center py-2" : "gap-3 px-3 py-2.5")}
            title={compact ? `${user.name} · ${ROLE_LABELS[user.role]}` : undefined}
          >
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-700 to-brand-900 text-xs font-bold text-brand-50"
              aria-hidden
            >
              {initials(user.name)}
            </span>
            {compact ? (
              <span className="sr-only">
                {user.name}, {ROLE_LABELS[user.role]}
              </span>
            ) : (
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[13px] font-bold text-brand-950">{user.name}</span>
                <span className="block truncate text-[11px] text-slate-500">{ROLE_LABELS[user.role]}</span>
              </span>
            )}
          </div>
          <div className={cn("mt-2 grid gap-2", compact ? "grid-cols-1" : "grid-cols-2")}>
            <Link
              href="/"
              aria-label={compact ? "Public site" : undefined}
              title={compact ? "Public site" : undefined}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-sand-200 bg-white text-xs font-semibold text-slate-700 transition-colors hover:border-brand-200 hover:text-brand-800"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {compact ? null : "Public site"}
            </Link>
            <button
              type="button"
              onClick={signOut}
              disabled={signingOut}
              aria-label={compact ? "Sign out" : undefined}
              title={compact ? "Sign out" : undefined}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-sand-200 bg-white text-xs font-semibold text-slate-700 transition-colors hover:border-coral-200 hover:bg-coral-50 hover:text-coral-700 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden /> {compact ? null : signingOut ? "Signing out…" : "Sign out"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f6f4ee]">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-sand-200 bg-white/90 px-4 backdrop-blur lg:hidden">
        <Link href={user.role === "SUPER_ADMIN" ? "/admin" : user.role === "REGISTRATION_OFFICER" ? "/officer" : "/portal"} className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-700 text-white">
            <HeartPulse className="h-4 w-4" aria-hidden />
          </span>
          <span className="font-display text-lg font-semibold text-brand-950">{BRAND_NAME}</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-sand-200 text-brand-900"
          aria-label="Open navigation"
          aria-expanded={open}
        >
          <Menu className="h-4 w-4" aria-hidden />
        </button>
      </header>

      {/* Desktop sidebar — collapses to an icon rail via the edge toggle */}
      <aside
        id="workspace-sidebar"
        data-collapsed={collapsed ? "true" : "false"}
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden border-r border-sand-200 bg-white transition-[width] duration-200 ease-out lg:block",
          collapsed ? "w-[76px]" : "w-[264px]",
        )}
      >
        {renderSidebar(collapsed)}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-controls="workspace-sidebar"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
          title={collapsed ? "Show sidebar" : "Hide sidebar"}
          className="absolute -right-3.5 top-6 z-40 hidden h-7 w-7 items-center justify-center rounded-full border border-sand-300 bg-white text-slate-500 shadow-sm transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 lg:inline-flex"
        >
          {collapsed ? <PanelLeftOpen className="h-3.5 w-3.5" aria-hidden /> : <PanelLeftClose className="h-3.5 w-3.5" aria-hidden />}
        </button>
      </aside>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-brand-950/45 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
            aria-label="Close navigation overlay"
          />
          <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[86vw] border-r border-sand-200 bg-white shadow-lift">{renderSidebar(false)}</aside>
        </div>
      ) : null}

      <div className={cn("transition-[padding] duration-200 ease-out", collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]")}>
        <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 animate-fade-up">
      {back ? (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-brand-800">
          ← {back.label}
        </Link>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h1 className="display-title mt-1.5 text-[28px] leading-tight sm:text-[34px]">{title}</h1>
          {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">{description}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
