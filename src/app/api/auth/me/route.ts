import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
    }
    let doctorId: string | null = null;
    if (user.role === "DOCTOR") {
      const doctor = await prisma.doctor.findUnique({ where: { userId: user.id }, select: { id: true } });
      doctorId = doctor?.id ?? null;
    }
    return NextResponse.json({
      user: { id: user.id, email: user.email, name: user.name, role: user.role, phone: user.phone },
      doctorId,
    });
  } catch (error) {
    return jsonError(error);
  }
}
