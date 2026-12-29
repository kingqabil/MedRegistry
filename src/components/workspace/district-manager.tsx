"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPin, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox, Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { ApiClientError, apiRequest, errorFor } from "@/lib/client";

export interface DistrictRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  region: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  _count: { clinics: number };
}

interface Draft {
  name: string;
  slug: string;
  city: string;
  region: string;
  description: string;
  latitude: string;
  longitude: string;
  isActive: boolean;
}

const EMPTY: Draft = {
  name: "",
  slug: "",
  city: "",
  region: "",
  description: "",
  latitude: "",
  longitude: "",
  isActive: true,
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function toDraft(row: DistrictRow): Draft {
  return {
    name: row.name,
    slug: row.slug,
    city: row.city,
    region: row.region,
    description: row.description ?? "",
    latitude: row.latitude != null ? String(row.latitude) : "",
    longitude: row.longitude != null ? String(row.longitude) : "",
    isActive: row.isActive,
  };
}

export function DistrictManager({ districts }: { districts: DistrictRow[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DistrictRow | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<ApiClientError | Error | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setPending(false);
      setSlugTouched(Boolean(editing));
    }
  }, [open, editing]);

  function startCreate() {
    setEditing(null);
    setDraft(EMPTY);
    setOpen(true);
  }

  function startEdit(row: DistrictRow) {
    setEditing(row);
    setDraft(toDraft(row));
    setOpen(true);
  }

  function patch(next: Partial<Draft>) {
    setDraft((prev) => ({ ...prev, ...next }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);

    const payload = {
      name: draft.name.trim(),
      slug: draft.slug.trim().toLowerCase(),
      city: draft.city.trim(),
      region: draft.region.trim(),
      description: draft.description.trim() || undefined,
      latitude: draft.latitude === "" ? undefined : Number(draft.latitude),
      longitude: draft.longitude === "" ? undefined : Number(draft.longitude),
      isActive: draft.isActive,
    };

    try {
      if (editing) {
        await apiRequest(`/api/admin/districts/${editing.id}`, { method: "PATCH", json: payload });
        toast.success("District updated.");
      } else {
        await apiRequest("/api/admin/districts", { method: "POST", json: payload });
        toast.success("District created.");
      }
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Could not save the district."));
      setPending(false);
    }
  }

  const fieldErrors = (field: string) => (error instanceof ApiClientError ? errorFor(error, field) : undefined);
  const formMessage = error ? (error instanceof ApiClientError ? error.formErrors[0] ?? (Object.keys(error.fieldErrors).length === 0 ? error.message : undefined) : error.message) : null;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button type="button" onClick={startCreate}>
          <Plus className="h-4 w-4" aria-hidden /> Add district
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {districts.map((d) => (
          <article key={d.id} className="flex flex-col rounded-2xl border border-sand-200 bg-white p-5 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-xl leading-snug text-brand-950">{d.name}</h2>
                <p className="mt-0.5 text-xs font-semibold text-slate-500">
                  {d.city} · {d.region}
                </p>
              </div>
              <span
                className={
                  d.isActive
                    ? "shrink-0 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-brand-800"
                    : "shrink-0 rounded-full border border-sand-300 bg-sand-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-500"
                }
              >
                {d.isActive ? "Active" : "Inactive"}
              </span>
            </div>

            {d.description ? <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{d.description}</p> : null}

            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-sand-200 pt-3 text-xs">
              <div>
                <dt className="font-bold uppercase tracking-wide text-slate-400">Slug</dt>
                <dd className="mt-0.5 truncate font-mono text-slate-700">{d.slug}</dd>
              </div>
              <div>
                <dt className="font-bold uppercase tracking-wide text-slate-400">Facilities</dt>
                <dd className="mt-0.5 font-bold text-brand-950">
                  {d._count.clinics} {d._count.clinics === 1 ? "clinic" : "clinics"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="font-bold uppercase tracking-wide text-slate-400">Map centre</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-brand-600" aria-hidden />
                  {d.latitude != null && d.longitude != null ? `${d.latitude.toFixed(4)}, ${d.longitude.toFixed(4)}` : "Not set"}
                </dd>
              </div>
            </dl>

            <div className="mt-4 flex justify-end border-t border-sand-200 pt-3">
              <Button type="button" size="sm" variant="outline" onClick={() => startEdit(d)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit district
              </Button>
            </div>
          </article>
        ))}
      </div>

      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.name}` : "Add a district"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update the district details. Deactivating a district hides it from registration and public filters without removing existing clinics."
                : "Districts group clinics and doctors for search, filters, maps and analytics."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {formMessage ? <FormAlert tone="error">{formMessage}</FormAlert> : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name" htmlFor="district-name" error={fieldErrors("name")} required>
                <Input
                  id="district-name"
                  value={draft.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    patch({ name, slug: slugTouched ? draft.slug : slugify(name) });
                  }}
                  placeholder="e.g. Northgate"
                  maxLength={80}
                  required
                />
              </Field>
              <Field label="Slug" htmlFor="district-slug" hint="Used in public filter URLs" error={fieldErrors("slug")} required>
                <Input
                  id="district-slug"
                  value={draft.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    patch({ slug: e.target.value.toLowerCase() });
                  }}
                  placeholder="northgate"
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  maxLength={60}
                  required
                />
              </Field>
              <Field label="City" htmlFor="district-city" error={fieldErrors("city")} required>
                <Input id="district-city" value={draft.city} onChange={(e) => patch({ city: e.target.value })} placeholder="e.g. Meridian City" maxLength={80} required />
              </Field>
              <Field label="Region" htmlFor="district-region" error={fieldErrors("region")} required>
                <Input id="district-region" value={draft.region} onChange={(e) => patch({ region: e.target.value })} placeholder="e.g. Meridian Health Region" maxLength={120} required />
              </Field>
            </div>

            <Field label="Description" htmlFor="district-description" hint="Optional — shown in public district cards" error={fieldErrors("description")}>
              <Textarea
                id="district-description"
                rows={2}
                value={draft.description}
                onChange={(e) => patch({ description: e.target.value })}
                placeholder="A short note about the area covered by this district"
                maxLength={400}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Map latitude" htmlFor="district-lat" hint="Optional, −90 to 90" error={fieldErrors("latitude")}>
                <Input id="district-lat" type="number" step="0.0001" min={-90} max={90} value={draft.latitude} onChange={(e) => patch({ latitude: e.target.value })} placeholder="33.6844" />
              </Field>
              <Field label="Map longitude" htmlFor="district-lng" hint="Optional, −180 to 180" error={fieldErrors("longitude")}>
                <Input id="district-lng" type="number" step="0.0001" min={-180} max={180} value={draft.longitude} onChange={(e) => patch({ longitude: e.target.value })} placeholder="73.0479" />
              </Field>
            </div>

            <Checkbox
              checked={draft.isActive}
              onChange={(e) => patch({ isActive: e.target.checked })}
              className="rounded-xl border border-sand-200 bg-sand-50/60 px-3.5 py-3"
              label={
                <span>
                  <span className="block font-semibold text-brand-950">Active district</span>
                  <span className="block text-xs text-slate-500">Inactive districts cannot be selected for new clinics or registrations.</span>
                </span>
              }
            />

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                {editing ? "Save changes" : "Create district"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
