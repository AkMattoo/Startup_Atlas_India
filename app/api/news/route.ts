import { NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import fallback from "@/data/news-fallback.json";

// Re-fetch news at most every 3 hours per city; Vercel caches the response in between.
export const revalidate = 10800;

const QUERY: Record<string, string> = {
  bengaluru: "Bengaluru OR Bangalore startup raises funding",
  gurugram: "Gurugram OR Gurgaon startup raises funding",
  delhi: "Delhi OR Noida startup raises funding",
  mumbai: "Mumbai startup raises funding",
  chennai: "Chennai startup raises funding",
  hyderabad: "Hyderabad startup raises funding",
};

type Saved = { city: string; date: string; title: string; summary: string; source: string; url: string };

export async function GET(req: Request) {
  const asked = new URL(req.url).searchParams.get("city") || "";
  // only the six known cities are accepted, anything else falls back to Bengaluru
  const city = Object.hasOwn(QUERY, asked) ? asked : "bengaluru";
  const q = QUERY[city];
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:30d")}&hl=en-IN&gl=IN&ceid=IN:en`;
    const res = await fetch(url, { next: { revalidate }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const xml = await res.text();
    const doc = new XMLParser({ ignoreAttributes: false }).parse(xml);
    const raw = doc?.rss?.channel?.item ?? [];
    // Google returns stories by relevance, so sort them newest first before keeping 18
    const when = (it: Record<string, unknown>) => Date.parse(String(it.pubDate ?? "")) || 0;
    const sorted = (Array.isArray(raw) ? raw : [raw]).sort((a: Record<string, unknown>, b: Record<string, unknown>) => when(b) - when(a));
    const list = sorted.slice(0, 18).map((it: Record<string, unknown>) => {
      const src = it.source as { "#text"?: string } | string | undefined;
      const source = typeof src === "string" ? src : src?.["#text"] ?? "Google News";
      const title = String(it.title ?? "").replace(new RegExp(`\\s+-\\s+${source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
      const url = String(it.link ?? "");
      return { title: title.slice(0, 300), source: source.slice(0, 80), url: /^https?:\/\//i.test(url) ? url : "", date: String(it.pubDate ?? "").slice(0, 40) };
    }).filter((x) => x.url && x.title);
    if (!list.length) throw new Error("empty");
    return NextResponse.json({ live: true, items: list }, { headers: { "Cache-Control": "s-maxage=10800, stale-while-revalidate=86400" } });
  } catch {
    const items = (fallback as Saved[]).filter((n) => n.city === city)
      .map((n) => ({ title: n.title, summary: n.summary, source: n.source, url: n.url, date: n.date.length > 4 ? n.date + "-01" : "" }));
    return NextResponse.json({ live: false, items });
  }
}
