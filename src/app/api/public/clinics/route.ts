import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getPublicClinics } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const page = Number(sp.get("page") ?? "1");
    const pageSize = Number(sp.get("pageSize") ?? "9");
    const result = await getPublicClinics({
      q: sp.get("q") ?? undefined,
      type: sp.get("type") ?? undefined,
      district: sp.get("district") ?? undefined,
      specialty: sp.get("specialty") ?? undefined,
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 9,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
