import { MapPinned } from "lucide-react";
import { PageHeader } from "@/components/workspace/workspace-shell";
import { DistrictManager, type DistrictRow } from "@/components/workspace/district-manager";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Districts — Registry administration" };

export default async function AdminDistrictsPage() {
  await requirePageUser(["SUPER_ADMIN"]);
  const rows = await prisma.district.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { clinics: true } } },
  });
  const districts: DistrictRow[] = rows.map((d) => ({
    id: d.id,
    name: d.name,
    slug: d.slug,
    city: d.city,
    region: d.region,
    description: d.description,
    latitude: d.latitude,
    longitude: d.longitude,
    isActive: d.isActive,
    _count: { clinics: d._count.clinics },
  }));
  const activeCount = districts.filter((d) => d.isActive).length;

  return (
    <>
      <PageHeader
        eyebrow="Super admin · Registry configuration"
        title="Districts"
        description="Administrative areas used to group clinics, filter the public directory, centre the map and break down analytics. Deactivate a district to remove it from new registrations and filters; existing linked clinics keep their reference and the database blocks deletion while clinics still point to it."
        actions={
          <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-sand-300 bg-white px-3.5 text-xs font-semibold text-slate-600">
            <MapPinned className="h-4 w-4 text-brand-600" aria-hidden /> {activeCount} active · {districts.length} total
          </span>
        }
      />
      {districts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-sand-300 bg-white px-6 py-12 text-center">
          <MapPinned className="mx-auto h-7 w-7 text-brand-500" aria-hidden />
          <p className="mt-2 font-display text-xl text-brand-950">No districts yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Add the first district so clinics and registrations can be assigned to an area.</p>
        </div>
      ) : (
        <DistrictManager districts={districts} />
      )}
    </>
  );
}
