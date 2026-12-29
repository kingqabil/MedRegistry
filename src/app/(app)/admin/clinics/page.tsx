import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { StaffClinicRegister } from "@/components/workspace/staff-registers";
import { requirePageUser } from "@/lib/auth";
import { firstParam, pageParam, type RawSearchParams } from "@/lib/search-params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clinics & facilities — Registry administration" };

export default async function AdminClinicsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const sp = await searchParams;
  const filters = {
    q: firstParam(sp, "q"),
    status: firstParam(sp, "status"),
    type: firstParam(sp, "type"),
    district: firstParam(sp, "district"),
    page: pageParam(sp),
  };

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Facility register"
        title="Clinics & facilities"
        description="Hospitals, clinics and diagnostic centres across the region. Open a facility to verify its licence, manage linked doctors and decide on publication."
        actions={
          <Link
            href="/admin/clinics/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" aria-hidden /> Register a clinic
          </Link>
        }
      />
      <StaffClinicRegister basePath="/admin" filters={filters} />
    </>
  );
}
