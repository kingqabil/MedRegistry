"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MapPin, Search, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";

export function HeroSearch({
  specialties,
  districts,
}: {
  specialties: Array<{ name: string; count: number }>;
  districts: Array<{ id: string; name: string; slug: string; city: string }>;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [district, setDistrict] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (specialty) params.set("specialty", specialty);
    if (district) params.set("district", district);
    router.push(`/doctors${params.size ? `?${params.toString()}` : ""}`);
  }

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Search the doctor directory"
      className="rounded-2xl border border-sand-200 bg-white p-2.5 shadow-lift sm:rounded-3xl"
    >
      <div className="grid gap-2 lg:grid-cols-[1.3fr_1fr_1fr_auto]">
        <label className="flex h-12 items-center gap-2.5 rounded-xl bg-sand-50 px-3.5 ring-1 ring-inset ring-transparent focus-within:bg-white focus-within:ring-brand-500/40">
          <Search className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <span className="sr-only">Doctor name, specialty or clinic</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Name, specialty or clinic"
            className="w-full bg-transparent text-sm font-medium text-brand-950 placeholder:font-normal placeholder:text-slate-500 focus:outline-none"
          />
        </label>
        <label className="flex h-12 items-center gap-2.5 rounded-xl bg-sand-50 px-3.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/30">
          <Stethoscope className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <span className="sr-only">Specialty</span>
          <select
            value={specialty}
            onChange={(e) => setSpecialty(e.target.value)}
            className="w-full cursor-pointer bg-transparent text-sm font-medium text-brand-950 focus:outline-none"
          >
            <option value="">All specialties</option>
            {specialties.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name} ({s.count})
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-12 items-center gap-2.5 rounded-xl bg-sand-50 px-3.5 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand-500/30">
          <MapPin className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <span className="sr-only">District</span>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full cursor-pointer bg-transparent text-sm font-medium text-brand-950 focus:outline-none"
          >
            <option value="">All districts</option>
            {districts.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" size="lg" className="h-12 px-6">
          <Search className="h-4 w-4" aria-hidden /> Search
        </Button>
      </div>
    </form>
  );
}
