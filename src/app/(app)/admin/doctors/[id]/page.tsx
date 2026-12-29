import { notFound } from "next/navigation";
import { DoctorDetailView } from "@/components/workspace/doctor-detail";
import { requirePageUser } from "@/lib/auth";
import { getDoctorDetailForStaff } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";

export default async function AdminDoctorDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const { id } = await params;
  const doctor = await getDoctorDetailForStaff(id);
  if (!doctor) notFound();
  return <DoctorDetailView doctor={doctor} mode="admin" />;
}
