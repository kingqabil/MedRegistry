import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { ApiError, jsonError, parseJson } from "@/lib/api";
import { requestMeta, writeAudit } from "@/lib/audit";
import { createSessionToken, homePathForRole, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getClientIp, rateLimit, resetRateLimit } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validations";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipLimit = await rateLimit(`login:ip:${ip}`, 40, 15 * 60 * 1000);
    if (!ipLimit.success) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } },
      );
    }

    const { email, password } = await parseJson(request, loginSchema);
    const attemptKey = `login:${ip}:${email}`;
    const attemptLimit = await rateLimit(attemptKey, 8, 15 * 60 * 1000);
    if (!attemptLimit.success) {
      return NextResponse.json(
        { error: "Too many sign-in attempts for this account. Please wait a few minutes or reset your access with your administrator." },
        { status: 429, headers: { "Retry-After": String(attemptLimit.retryAfterSeconds) } },
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !valid) {
      throw new ApiError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
    }
    if (!user.isActive) {
      throw new ApiError(403, "This account has been deactivated. Contact the Regional Health Authority.", "ACCOUNT_DISABLED");
    }

    await resetRateLimit(attemptKey);
    const meta = requestMeta(request);
    const [, audit] = await Promise.all([
      prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      writeAudit(prisma, {
        actor: { id: user.id, name: user.name, role: user.role },
        action: "LOGIN_SUCCEEDED",
        entityType: "User",
        entityId: user.id,
        summary: `${user.name} signed in as ${user.role}.`,
        metadata: { role: user.role },
        ...meta,
      }),
    ]);
    void audit;

    const token = await createSessionToken({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      tokenVersion: user.tokenVersion,
    });

    const response = NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
      redirectTo: homePathForRole(user.role),
    });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
