import { CITIES, type CityKey } from "./shared";
import type { Row } from "@/components/CompanyCard";

/** Where a company's pin goes: exact coordinates from a posting when we have them, else its neighbourhood, spread so pins don't stack. */
export function placeRows(city: CityKey, rows: Row[]) {
  const C = CITIES[city];
  const perArea: Record<string, number> = {};
  const out: { co: Row; ll: [number, number] }[] = [];
  for (const co of rows) {
    const exact = co.jobs.find((j) => j.lat != null && j.lng != null);
    if (exact) { out.push({ co, ll: [exact.lat!, exact.lng!] }); continue; }
    const base = co.area && C.areas[co.area];
    if (!base) continue;
    const i = (perArea[co.area] = (perArea[co.area] ?? -1) + 1);
    const r = i === 0 ? 0 : 0.0025 * Math.sqrt(i), a = i * 2.399;
    out.push({ co, ll: [base[0] + r * Math.sin(a), base[1] + r * Math.cos(a) * 1.05] });
  }
  return out;
}

