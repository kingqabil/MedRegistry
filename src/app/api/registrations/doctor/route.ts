import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { requestMeta } from "@/lib/audit";
import { createSessionToken, setSessionCookie } from "@/lib/auth";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { createDoctorRegistration } from "@/lib/services/registration";
import { parseRegistrationRequest } from "@/lib/services/registration-http";

export const runtime = "nodejs";

/** Public doctor self-registration. Creates a DOCTOR account + pending application. */
export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const limit = await rateLimit(`register:${ip}`, 8, 60 * 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many registration attempts from this network. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }

    const { data, files } = await parseRegistrationRequest(request, "self");
    if (!data.account) throw new ApiError(422, "An account email and password are required.");

    const result = await createDoctorRegistration({
      data,
      files,
      mode: "self",
      actor: null,
      meta: requestMeta(request),
    });

    if (!result.userId || !result.userEmail) {
      throw new ApiError(500, "The doctor account could not be created.", "ACCOUNT_CREATION_FAILED");
    }

    const token = await createSessionToken({
      id: result.userId,
      email: result.userEmail,
      name: result.fullName,
      role: "DOCTOR",
      tokenVersion: 0,
    });

    const response = NextResponse.json(
      {
        doctor: {
          id: result.id,
          registrationNumber: result.registrationNumber,
          fullName: result.fullName,
          verificationStatus: result.verificationStatus,
        },
        redirectTo: "/portal?welcome=1",
      },
      { status: 201 },
    );
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
