import { NextResponse } from "next/server";
import { ApiError, jsonError } from "@/lib/api";
import { getPublicClinicById } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const clinic = await getPublicClinicById(id);
    if (!clinic) throw new ApiError(404, "This facility is not available in the public directory.", "NOT_FOUND");
    return NextResponse.json({ clinic });
  } catch (error) {
    return jsonError(error);
  }
}
