import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getMapClinics } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ clinics: await getMapClinics() });
  } catch (error) {
    return jsonError(error);
  }
}
