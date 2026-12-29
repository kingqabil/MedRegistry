import { NextRequest, NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getPublicDoctors } from "@/lib/queries/public";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const page = Number(sp.get("page") ?? "1");
    const pageSize = Number(sp.get("pageSize") ?? "9");
    const result = await getPublicDoctors({
      q: sp.get("q") ?? undefined,
      specialty: sp.get("specialty") ?? undefined,
      district: sp.get("district") ?? undefined,
      clinic: sp.get("clinic") ?? undefined,
      license: sp.get("license") ?? undefined,
      accepting: sp.get("accepting") === "1" || sp.get("accepting") === "true",
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 9,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
