import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { StaffDoctorRegister } from "@/components/workspace/staff-registers";
import { requirePageUser } from "@/lib/auth";
import { firstParam, pageParam, type RawSearchParams } from "@/lib/search-params";

export const dynamic = "force-dynamic";
export const metadata = { title: "Doctors — Registry administration" };

export default async function AdminDoctorsPage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  await requirePageUser(["SUPER_ADMIN"]);
  const sp = await searchParams;
  const filters = {
    q: firstParam(sp, "q"),
    status: firstParam(sp, "status"),
    specialty: firstParam(sp, "specialty"),
    district: firstParam(sp, "district"),
    clinic: firstParam(sp, "clinic"),
    page: pageParam(sp),
  };

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Doctor register"
        title="Doctors"
        description="Search, filter and review every doctor record in the region. Open a record to verify documents, review qualifications, reveal the protected national ID or decide on publication."
        actions={
          <Link
            href="/admin/doctors/new"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" aria-hidden /> Register a doctor
          </Link>
        }
      />
      <StaffDoctorRegister basePath="/admin" filters={filters} />
    </>
  );
}
