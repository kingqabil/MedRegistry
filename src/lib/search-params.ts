/** Helpers for Next.js page `searchParams` (which may be a promise in Next 15). */

export type RawSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(sp: RawSearchParams | undefined, key: string): string | undefined {
  const value = sp?.[key];
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export function pageParam(sp: RawSearchParams | undefined): number {
  const value = Number(firstParam(sp, "page") ?? "1");
  return Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}
