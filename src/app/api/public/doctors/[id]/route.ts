import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { getPublicDoctorById } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const doctor = await getPublicDoctorById(id);
    if (!doctor) throw new ApiError(404, "This doctor profile is not available in the public directory.", "NOT_FOUND");
    return NextResponse.json({ doctor });
  } catch (error) {
    return jsonError(error);
  }
}
