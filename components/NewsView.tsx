"use client";
import { useEffect, useState } from "react";
import { safeUrl, type CityKey } from "@/lib/shared";

type Item = { title: string; summary?: string; source: string; url: string; date: string };

export default function NewsView({ city }: { city: CityKey }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [live, setLive] = useState(true);
  useEffect(() => {
    let on = true; setItems(null);
    fetch(`/api/news?city=${city}`).then((r) => r.json())
      .then((d) => { if (on) { setItems(d.items); setLive(d.live); } })
      .catch(() => { if (on) setItems([]); });
    return () => { on = false; };
  }, [city]);

  if (!items) return <div className="empty">Loading news…</div>;
  if (!items.length) return <div className="empty">No recent news found.</div>;
  return (
    <>
      {!live && <p style={{ color: "var(--mut)", marginTop: 0 }}>Live news is unavailable right now, showing saved stories.</p>}
      <section className="news" aria-label="Startup news">
        {items.map((n) => (
          <article className="nw" key={n.url}>
            <time>{n.date ? new Date(n.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}</time>
            <h4>{n.title}</h4>
            {n.summary && <p>{n.summary}</p>}
            <a href={safeUrl(n.url)} target="_blank" rel="noopener noreferrer">Read on {n.source}</a>
          </article>
        ))}
      </section>
    </>
  );
}
