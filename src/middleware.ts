import { NextRequest, NextResponse } from "next/server";
import type { Role } from "@/lib/constants";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const HOME_BY_ROLE: Record<Role, string> = {
  SUPER_ADMIN: "/admin",
  REGISTRATION_OFFICER: "/officer",
  DOCTOR: "/portal",
};

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function apiError(status: number, error: string, code: string) {
  return NextResponse.json({ error, code }, { status });
}

/**
 * Edge middleware:
 *  1. Same-origin (CSRF) enforcement for browser-originated API mutations.
 *  2. Fast JWT-cookie gating for role workspaces (/admin, /officer, /portal) and
 *     authenticated API namespaces. Database-backed checks in every page and
 *     route handler remain the source of truth (tokenVersion, isActive, RBAC).
 */
export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const method = request.method.toUpperCase();

  // ── 1. CSRF: block cross-site state-changing API calls (cron is server-to-server) ──
  if (pathname.startsWith("/api/") && !SAFE_METHODS.has(method) && !pathname.startsWith("/api/cron/")) {
    const origin = request.headers.get("origin");
    if (origin) {
      let originHost = "";
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = "";
      }
      const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
      if (!originHost || originHost !== host) {
        return apiError(403, "Cross-origin request blocked.", "CSRF_BLOCKED");
      }
    }
  }

  // ── 2. Decode the session cookie (signature + expiry only; DB check happens later) ──
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifySessionToken(token) : null;

  // ── 3. Workspace pages ───────────────────────────────────────────────────────
  const workspace: Role | null = pathname.startsWith("/admin")
    ? "SUPER_ADMIN"
    : pathname.startsWith("/officer")
      ? "REGISTRATION_OFFICER"
      : pathname.startsWith("/portal")
        ? "DOCTOR"
        : null;

  if (workspace) {
    if (!claims) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      return NextResponse.redirect(url);
    }
    if (claims.role !== workspace) {
      const url = request.nextUrl.clone();
      url.pathname = HOME_BY_ROLE[claims.role] ?? "/";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  // Signed-in users never need the login or registration screens.
  if ((pathname === "/login" || pathname === "/register") && claims) {
    const url = request.nextUrl.clone();
    url.pathname = HOME_BY_ROLE[claims.role] ?? "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // ── 4. API namespaces ────────────────────────────────────────────────────────
  if (pathname.startsWith("/api/")) {
    const isPublicPhoto = /^\/api\/doctors\/[^/]+\/photo$/.test(pathname);
    const protectedPrefixes = [
      "/api/doctors",
      "/api/clinics",
      "/api/affiliations",
      "/api/documents",
      "/api/notifications",
      "/api/admin",
      "/api/export",
    ];
    const requiresAuth = !isPublicPhoto && protectedPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    if (requiresAuth && !claims) {
      return apiError(401, "You need to sign in to continue.", "UNAUTHENTICATED");
    }
    if (pathname.startsWith("/api/admin") && claims && claims.role !== "SUPER_ADMIN") {
      return apiError(403, "Only the Regional Health Authority can perform this action.", "FORBIDDEN");
    }
    if (pathname.startsWith("/api/export") && claims && claims.role === "DOCTOR") {
      return apiError(403, "You do not have permission to perform this action.", "FORBIDDEN");
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Run on everything except Next internals, the favicon and static asset files.
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff2?)$).*)",
  ],
};
