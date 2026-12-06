import citiesJson from "@/data/cities.json";
import companiesJson from "@/data/companies.json";
import jobsJson from "@/data/jobs.json";

export type CityKey = "bengaluru" | "gurugram" | "delhi" | "mumbai" | "chennai" | "hyderabad";
export type City = { name: string; color: string; geo: string[]; areas: Record<string, [number, number]> };
export type Stage = "pre" | "ab" | "late" | "pub" | "boot" | "acq" | "und";
export type Company = {
  id: string; city: CityKey; name: string; area: string; stage: Stage;
  sector: string; website: string; careersOnly: boolean;
  careers?: string; note?: string;
};
export type Job = {
  id: string; city: CityKey; companyId: string; company: string; title: string; area: string;
  type: "internship" | "fulltime"; domain: Domain; posted: string; url: string; source: string;
  salary: { min: number; max: number; period: "month" | "year" } | null;
  lat: number | null; lng: number | null;
};
export type Domain = "eng" | "ai" | "data" | "prod" | "des" | "mkt" | "sales" | "ops" | "fin" | "hw";

// Soft, muted city colours (sage, clay, ochre, teal-green, mauve, olive). These override the colours in data/cities.json.
const CITY_COLORS: Record<CityKey, string> = {
  bengaluru: "#4f7a5c", gurugram: "#b06d42", delhi: "#9a7522", mumbai: "#3e7f73", chennai: "#85607a", hyderabad: "#6e7139",
};
export const CITIES = Object.fromEntries(
  Object.entries(citiesJson as unknown as Record<CityKey, City>).map(([k, c]) => [k, { ...c, color: CITY_COLORS[k as CityKey] ?? c.color }]),
) as Record<CityKey, City>;
export const CITY_ORDER: CityKey[] = ["bengaluru", "gurugram", "delhi", "mumbai", "chennai", "hyderabad"];
export const COMPANIES = companiesJson as Company[];
export const JOBS = (jobsJson as { updated: string; jobs: Job[] }).jobs;
export const JOBS_UPDATED = (jobsJson as { updated: string }).updated;

export const DOMAINS: Record<Domain, string> = {
  eng: "Software engineering", ai: "AI and ML", data: "Data and analytics", prod: "Product",
  des: "Design", mkt: "Marketing and content", sales: "Sales and BD",
  ops: "Operations and founder's office", fin: "Finance and research", hw: "Hardware and robotics",
};
export const STAGES: Record<Stage, string> = {
  pre: "Pre-seed / Seed", ab: "Series A–B", late: "Series C+ / late stage",
  pub: "Public (listed)", boot: "Bootstrapped", acq: "Acquired", und: "Undisclosed",
};

/** Pay shown for a job: the posted salary when there is one, otherwise an estimate by role and seniority. */
export type Pay = { min: number; max: number; unit: "k/mo" | "LPA"; estimated: boolean };
const SENIOR = /senior|lead|head|architect|manager|principal/i;
export function payFor(j: Job): Pay {
  if (j.salary) {
    const yearly = j.salary.period === "year" ? j.salary : { min: j.salary.min * 12, max: j.salary.max * 12 };
    if (j.type === "internship") return { min: Math.round(yearly.min / 12000), max: Math.round(yearly.max / 12000), unit: "k/mo", estimated: false };
    return { min: +(yearly.min / 1e5).toFixed(1), max: +(yearly.max / 1e5).toFixed(1), unit: "LPA", estimated: false };
  }
  const d = j.domain, t = j.title;
  let r: [number, number];
  if (j.type === "internship") r = ["eng", "ai", "data", "prod", "hw", "fin"].includes(d) ? [15, 35] : [8, 18];
  else if (d === "fin") r = /quant/i.test(t) ? [25, 60] : [8, 18];
  else if (SENIOR.test(t)) r = d === "sales" || d === "ops" ? [6, 12] : d === "prod" ? [15, 28] : [25, 50];
  else if (d === "prod") r = [8, 16];
  else if (["eng", "ai", "data", "hw"].includes(d)) r = [5, 14];
  else r = [3.5, 7];
  return { min: r[0], max: r[1], unit: j.type === "internship" ? "k/mo" : "LPA", estimated: true };
}
export const fmtPay = (p: Pay) =>
  `${p.estimated ? "Est. " : ""}₹${p.min}${p.unit === "k/mo" ? "k" : ""}–${p.max}${p.unit === "k/mo" ? "k/mo" : " LPA"}`;

export const PAY_BANDS = [
  { v: "i1", type: "internship", label: "Stipend up to ₹15k/mo", r: [0, 15] },
  { v: "i2", type: "internship", label: "Stipend ₹15k–30k/mo", r: [15, 30] },
  { v: "i3", type: "internship", label: "Stipend ₹30k+/mo", r: [30, 999] },
  { v: "f1", type: "fulltime", label: "Up to ₹6 LPA", r: [0, 6] },
  { v: "f2", type: "fulltime", label: "₹6–12 LPA", r: [6, 12] },
  { v: "f3", type: "fulltime", label: "₹12–25 LPA", r: [12, 25] },
  { v: "f4", type: "fulltime", label: "₹25 LPA+", r: [25, 999] },
] as const;

export const initials = (n: string) => {
  const w = n.replace(/\(.*?\)/g, "").replace(/[^A-Za-z0-9 .]/g, "").split(/[\s.]+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] || "?").slice(0, 2)).toUpperCase();
};
const PAL = ["#6f9a7a", "#c9845a", "#b8963e", "#4f9a8c", "#a07895", "#8c8f4e", "#a47e5b", "#7e8f6a", "#9b8a6e", "#6e8c8a", "#b58c74", "#8a7a9a"];
export const colorFor = (s: string) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
export const logoUrl = (site: string) => (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(site || "") ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=128` : "");

export const fmtDate = (p: string) => {
  const [y, m, d] = p.split("-").map(Number);
  if (!m) return String(y);
  return new Date(y, m - 1, d || 1).toLocaleDateString("en-IN", d ? { day: "numeric", month: "short", year: "numeric" } : { month: "short", year: "numeric" });
};

/** Only allow normal web links. Blocks javascript: and data: links that could arrive in scraped job data. */
export const safeUrl = (u?: string | null) => {
  try { const x = new URL(String(u || "")); return x.protocol === "https:" || x.protocol === "http:" ? x.href : "#"; } catch { return "#"; }
};
/** A bare domain like "razorpay.com", cleaned so it can only ever become an https link. */
export const safeSite = (d?: string | null) => (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(String(d || "")) ? `https://${d}` : "#");
