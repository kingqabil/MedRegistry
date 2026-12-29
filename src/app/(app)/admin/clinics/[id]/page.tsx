import { notFound } from "next/navigation";
import { ClinicDetailView } from "@/components/workspace/clinic-detail";
import { requirePageUser } from "@/lib/auth";
import { getClinicDetailForStaff, getDoctorChoices } from "@/lib/queries/admin";

export const dynamic = "force-dynamic";

export default async function AdminClinicDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const { id } = await params;
  const [clinic, doctorChoices] = await Promise.all([getClinicDetailForStaff(id), getDoctorChoices()]);
  if (!clinic) notFound();
  return <ClinicDetailView clinic={clinic} mode="admin" doctorChoices={doctorChoices} />;
}
