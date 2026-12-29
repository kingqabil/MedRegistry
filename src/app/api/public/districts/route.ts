import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getActiveDistricts } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ districts: await getActiveDistricts() });
  } catch (error) {
    return jsonError(error);
  }
}
