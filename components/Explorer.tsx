"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import CompanyCard, { type Row } from "./CompanyCard";
import NewsView from "./NewsView";
import ResumeMatch from "./ResumeMatch";
import InstallPrompt from "./InstallPrompt";
import { computeSeen, markAllSeen } from "@/lib/seen";
import { MATCH_MIN, scoreJob, type Profile } from "@/lib/resume";
import { CITIES, CITY_ORDER, COMPANIES, DOMAINS, JOBS, JOBS_UPDATED, PAY_BANDS, STAGES, fmtDate, payFor, type CityKey, type Job } from "@/lib/shared";
import { placeRows } from "@/lib/place";
import { SITE } from "@/lib/site";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="maploading">Loading map…</div> });

type View = "map" | "grid" | "match" | "news";
const VIEW_LABEL: Record<View, string> = { map: "Map", grid: "Grid", match: "For you", news: "News" };
const TAB_ICON: Record<View, string> = {
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  match: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  news: "M5 4h11v16H6a1 1 0 0 1-1-1zM16 8h3v11a1 1 0 0 1-1 1h-2M8 8h5M8 12h5M8 16h3",
};
type Sort = "match" | "roles" | "new" | "az";
type Filters = { q: string; area: string; dom: string; typ: string; stg: string; pay: string; cp: boolean; mine: boolean; fresh: boolean };
const EMPTY: Filters = { q: "", area: "all", dom: "all", typ: "all", stg: "all", pay: "all", cp: true, mine: false, fresh: false };

const ALL_ROWS: Row[] = COMPANIES.map((c) => ({ ...c, jobs: JOBS.filter((j) => j.companyId === c.id) }));
const TOTALS = {
  startups: ALL_ROWS.filter((r) => r.jobs.length || r.careersOnly).length,
  roles: JOBS.length,
  interns: JOBS.filter((j) => j.type === "internship").length,
};
// on phones, the list under the map shows this many startups until "Show all" is tapped (matches .side CSS)
const PHONE_LIST = 8;
const latest = (r: Row) => r.jobs.reduce((m, j) => (j.posted > m ? j.posted : m), "");

export default function Explorer() {
  const [city, setCity] = useState<CityKey>("bengaluru");
  const [view, setView] = useState<View>("map");
  const [sort, setSort] = useState<Sort>("new"); // newest roles first, so fresh openings from real startups lead
  const [f, setF] = useState<Filters>(EMPTY);
  const [sel, setSel] = useState<string | null>(null);
  // phone only: the filter panel starts folded, and the startup list starts short
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [listAll, setListAll] = useState(false);
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const [lastVisit, setLastVisit] = useState<string | null>(null);
  useEffect(() => {
    const s = computeSeen(JOBS.map((j) => j.id));
    setNewIds(s.newIds); setLastVisit(s.lastVisit);
    try { const n = s.newIds.size; const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void> }; if (n && nav.setAppBadge) nav.setAppBadge(n).catch(() => {}); } catch {}
  }, []);
  const clearNew = () => {
    markAllSeen(); setNewIds(new Set()); setF((o) => ({ ...o, fresh: false }));
    try { (navigator as Navigator & { clearAppBadge?: () => Promise<void> }).clearAppBadge?.().catch(() => {}); } catch {}
  };
  const [scope, setScope] = useState<"all" | CityKey>("all");
  const setProfile = (p: Profile | null) => {
    setProfileState(p);
    try { if (p) localStorage.setItem("sjm-profile", JSON.stringify(p)); else localStorage.removeItem("sjm-profile"); } catch {}
    if (p) setSort("match"); else { setSort((o) => (o === "match" ? "roles" : o)); setF((o) => ({ ...o, mine: false })); }
  };
  const scores = useMemo(() => (profile ? Object.fromEntries(JOBS.map((j) => [j.id, scoreJob(profile, j)])) : {}) as Record<string, number>, [profile]);
  const set = (p: Partial<Filters>) => { setF((o) => ({ ...o, ...p })); setSel(null); };

  useEffect(() => {
    const read = () => { const h = location.hash.slice(1) as CityKey; if (CITIES[h]) setCity(h); };
    read(); addEventListener("hashchange", read);
    const v = new URLSearchParams(location.search).get("view");
    try {
      const s = JSON.parse(localStorage.getItem("sjm-filters") || "null");
      if (s) { setF({ ...EMPTY, ...s.f, q: "", area: "all" }); if (s.view) setView(s.view); if (s.sort) setSort(s.sort); }
      const p = JSON.parse(localStorage.getItem("sjm-profile") || "null");
      if (p?.skills) setProfileState(p); else setSort((o) => (o === "match" ? "roles" : o));
    } catch {}
    if (v === "map" || v === "grid" || v === "match" || v === "news") setView(v);
    return () => removeEventListener("hashchange", read);
  }, []);
  useEffect(() => { try { localStorage.setItem("sjm-filters", JSON.stringify({ f, view, sort })); } catch {} }, [f, view, sort]);
  useEffect(() => { document.querySelector(`.cb[data-k="${city}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [city]);
  const pickCity = (c: CityKey) => { setCity(c); setSel(null); setListAll(false); setF((o) => ({ ...o, area: "all" })); history.replaceState(null, "", "#" + c); };
  const showUnlisted = () => { setListAll(true); setTimeout(() => document.getElementById("offhead")?.scrollIntoView({ behavior: "smooth" }), 50); };

  const jobOk = useCallback((j: Job) => {
    if (f.dom !== "all" && j.domain !== f.dom) return false;
    if (f.typ !== "all" && j.type !== f.typ) return false;
    if (f.pay !== "all") {
      const b = PAY_BANDS.find((x) => x.v === f.pay)!; const p = payFor(j);
      if (j.type !== b.type || !(p.min < b.r[1] && p.max > b.r[0])) return false;
    }
    if (f.mine && profile && (scores[j.id] ?? 0) < MATCH_MIN) return false;
    if (f.fresh && !newIds.has(j.id)) return false;
    return true;
  }, [f.dom, f.typ, f.pay, f.mine, f.fresh, profile, scores, newIds]);

  const rows = useMemo(() => {
    const q = f.q.toLowerCase().trim(); const jobFilters = f.dom !== "all" || f.typ !== "all" || f.pay !== "all" || (f.mine && !!profile) || f.fresh;
    const list = ALL_ROWS.filter((c) => c.city === city).map((c) => {
      if (f.stg !== "all" && c.stage !== f.stg) return null;
      if (f.area !== "all" && (c.area || "") !== (f.area === "none" ? "" : f.area)) return null;
      let jobs = c.jobs.filter(jobOk);
      if (c.careersOnly && !c.jobs.length) { if (!f.cp || jobFilters) return null; }
      else if (!jobs.length) return null;
      if (q) {
        const hit = c.name.toLowerCase().includes(q) || c.sector.toLowerCase().includes(q);
        const jj = jobs.filter((j) => j.title.toLowerCase().includes(q));
        if (!hit && !jj.length) return null;
        if (!hit) jobs = jj;
      }
      return { ...c, jobs: [...jobs].sort((a, b) => b.posted.localeCompare(a.posted)) };
    }).filter((x): x is Row => x !== null);
    const best = (r: Row) => Math.max(0, ...r.jobs.map((j) => scores[j.id] ?? 0));
    const cmp: Record<Sort, (a: Row, b: Row) => number> = {
      match: (a, b) => best(b) - best(a) || b.jobs.length - a.jobs.length,
      roles: (a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name),
      new: (a, b) => latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name),
      az: (a, b) => a.name.localeCompare(b.name),
    };
    if (sort === "match") list.forEach((r) => r.jobs.sort((a, b) => (scores[b.id] ?? 0) - (scores[a.id] ?? 0)));
    return list.sort(cmp[sort === "match" && !profile ? "roles" : sort]);
  }, [city, f, jobOk, sort, scores, profile]);

  const matches = useMemo(() => {
    if (!profile) return [];
    return ALL_ROWS.filter((r) => scope === "all" || r.city === scope).map((r) => {
      const jobs = r.jobs.filter((j) => (scores[j.id] ?? 0) >= MATCH_MIN).sort((a, b) => scores[b.id] - scores[a.id]);
      return { ...r, jobs, best: jobs.length ? scores[jobs[0].id] : 0 };
    }).filter((r) => r.jobs.length).sort((a, b) => b.best - a.best || b.jobs.length - a.jobs.length);
  }, [profile, scores, scope]);
  const showOnMap = (co: Row) => {
    setF((o) => ({ ...EMPTY, cp: o.cp, mine: o.mine }));
    setCity(co.city); history.replaceState(null, "", "#" + co.city);
    setView("map"); setSel(co.id);
    setTimeout(() => {
      setFocus((o) => ({ id: co.id, n: (o?.n ?? 0) + 1 }));
      document.querySelector(".mapv")?.scrollIntoView({ behavior: "smooth" });
      document.querySelector(`.side [data-id="${CSS.escape(co.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 400);
  };

  const C = CITIES[city];
  const areas = useMemo(() => [...new Set(COMPANIES.filter((c) => c.city === city && c.area).map((c) => c.area))].sort(), [city]);
  const placedIds = useMemo(() => new Set(placeRows(city, rows).map((p) => p.co.id)), [city, rows]);
  const onMap = rows.filter((r) => placedIds.has(r.id)), offMap = rows.filter((r) => !placedIds.has(r.id));
  const roleCount = rows.reduce((s, r) => s + r.jobs.length, 0);
  const internCount = rows.reduce((s, r) => s + r.jobs.filter((j) => j.type === "internship").length, 0);
  const onSelect = useCallback((id: string) => setSel(id), []);
  const pick = (id: string) => {
    setSel(id);
    if (placedIds.has(id)) {
      setFocus((o) => ({ id, n: (o?.n ?? 0) + 1 }));
      if (innerWidth < 980) document.querySelector(".mapbox")?.scrollIntoView({ behavior: "smooth" });
    }
  };
  const active = Object.entries(f).filter(([k, v]) => (k === "cp" ? !v : v !== EMPTY[k as keyof Filters])).length;
  const wrapTop = view === "match" || view === "news";
  const payOpts = PAY_BANDS.filter((b) => f.typ === "all" || b.type === f.typ);
  const newInCity = (k: CityKey) => JOBS.reduce((n, j) => n + (j.city === k && newIds.has(j.id) ? 1 : 0), 0);
  const cityCount = (k: CityKey) => ALL_ROWS.filter((r) => r.city === k && (r.jobs.length || r.careersOnly)).length;

  return (
    <div style={{ ["--c" as string]: C.color }}>
      <nav className="nav">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); }}>
          <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#3b2f2a" /><path d="M32 12c-8.3 0-15 6.5-15 14.6C17 37.5 32 52 32 52s15-14.5 15-25.4C47 18.5 40.3 12 32 12z" fill="#e9a27a" /><circle cx="32" cy="27" r="6" fill="#fbf3ea" /></svg>
          <span>{SITE.name}</span>
        </a>
        <span className="upd">Jobs updated {fmtDate(JOBS_UPDATED)}</span>
      </nav>

      <header className="hero">
        <div className="herotext">
          <h1>{SITE.tagline}</h1>
          <p>Browse early and growth-stage startups across six cities on one map. Filter by domain, stage and pay, then apply straight from the original post.</p>
          <button className="cta" onClick={() => { setView("match"); document.querySelector(".wrap")?.scrollIntoView({ behavior: "smooth" }); }}>
            {profile ? `See your ${matches.length} matches` : "Upload your resume to see matches"} →
          </button>
        </div>
        <dl className="stats">
          <div><dt>Startups hiring</dt><dd>{TOTALS.startups}</dd></div>
          <div><dt>Open roles</dt><dd>{TOTALS.roles}</dd></div>
          <div><dt>Internships</dt><dd>{TOTALS.interns}</dd></div>
          <div><dt>Cities</dt><dd>{CITY_ORDER.length}</dd></div>
        </dl>
        <div className="cities" role="tablist" aria-label="City">
          {CITY_ORDER.map((k) => (
            <button key={k} role="tab" data-k={k} className="cb" style={{ ["--k" as string]: CITIES[k].color }} aria-selected={k === city} onClick={() => pickCity(k)}>
              <i />{CITIES[k].name}<b>{cityCount(k)}</b>{newInCity(k) > 0 && <em className="cnew">{newInCity(k)} new</em>}
            </button>
          ))}
        </div>
      </header>

      {(view === "map" || view === "grid") && <div className={"bar" + (filtersOpen ? " open" : "")}><div>
        <div className="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input type="search" placeholder="Search startup, sector or role" aria-label="Search" value={f.q} onChange={(e) => set({ q: e.target.value })} />
        </div>
        <button className="ftog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
          Filters{active > (f.q ? 1 : 0) ? ` (${active - (f.q ? 1 : 0)})` : ""} <span aria-hidden="true">{filtersOpen ? "▴" : "▾"}</span>
        </button>
        <select aria-label="Area" value={f.area} onChange={(e) => set({ area: e.target.value })}>
          <option value="all">All areas</option>
          {areas.map((a) => <option key={a}>{a}</option>)}
          <option value="none">Area not listed</option>
        </select>
        <select aria-label="Domain" value={f.dom} onChange={(e) => set({ dom: e.target.value })}>
          <option value="all">All domains</option>
          {Object.entries(DOMAINS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Job type" value={f.typ} onChange={(e) => set({ typ: e.target.value, pay: "all" })}>
          <option value="all">Internship and full-time</option><option value="internship">Internship</option><option value="fulltime">Full-time</option>
        </select>
        <select aria-label="Stage" value={f.stg} onChange={(e) => set({ stg: e.target.value })}>
          <option value="all">All stages</option>
          {Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Pay" value={f.pay} onChange={(e) => set({ pay: e.target.value })}>
          <option value="all">Any pay</option>
          {payOpts.map((b) => <option key={b.v} value={b.v}>{b.label}</option>)}
        </select>
        <label className="tog"><input type="checkbox" checked={f.cp} onChange={(e) => set({ cp: e.target.checked })} />Careers-page startups</label>
        {newIds.size > 0 && <label className="tog fresh"><input type="checkbox" checked={f.fresh} onChange={(e) => set({ fresh: e.target.checked })} />Only new roles</label>}
        {profile && <label className="tog mine"><input type="checkbox" checked={f.mine} onChange={(e) => set({ mine: e.target.checked })} />Only roles that match my resume</label>}
        {active > 0 && <button className="clr" onClick={() => { setF(EMPTY); setSel(null); }}>Clear {active} filter{active > 1 ? "s" : ""}</button>}
      </div></div>}

      <main className={"wrap" + (wrapTop ? " gap" : "")}>
        {newIds.size > 0 && (view === "map" || view === "grid") && (
          <div className="newbar" role="status">
            <span className="spark" aria-hidden="true">✦</span>
            <p><b>{newIds.size} new role{newIds.size === 1 ? "" : "s"}</b> since your last visit{lastVisit ? ` on ${new Date(lastVisit).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}{newInCity(city) ? `, ${newInCity(city)} in ${C.name}` : ""}.</p>
            {!f.fresh && <button className="pri sm" onClick={() => set({ fresh: true })}>Show only new</button>}
            <button className="more" onClick={clearNew}>Mark all as seen</button>
          </div>
        )}
        <div className="sum">
          <div>
            <h2>{view === "match" ? "Matched to your resume" : C.name}</h2>
            <span>{view === "news" ? "Recent startup funding news" : view === "match" ? (profile ? "Ranked by how well each role fits your skills and level" : "See which startups are hiring for your skills") : `${rows.length} startups · ${roleCount} roles · ${internCount} internships`}</span>
          </div>
          <div className="sumr">
            {(view === "map" || view === "grid") && (
              <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {profile && <option value="match">Best match first</option>}
                <option value="new">Newest first</option><option value="roles">Most roles first</option><option value="az">A to Z</option>
              </select>
            )}
            <div className="views" role="group" aria-label="View">
              {(["map", "grid", "match", "news"] as View[]).map((v) => (
                <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{VIEW_LABEL[v]}</button>
              ))}
            </div>
          </div>
        </div>

        {view === "map" && (
          <section className="mapv">
            <div className="mapbox"><MapView city={city} rows={rows} selected={sel} onSelect={onSelect} focus={focus} newIds={newIds} onShowUnlisted={showUnlisted} /></div>
            <aside className={"side" + (listAll ? " all" : "")} aria-label="Startups">
              {!rows.length && <Empty city={C.name} onClear={() => setF(EMPTY)} />}
              {onMap.length > 0 && <h3>On the map <span>{onMap.length}</span></h3>}
              {onMap.map((r) => <CompanyCard key={r.id} co={r} scores={profile ? scores : undefined} newIds={newIds} selected={sel === r.id} onPick={() => pick(r.id)} />)}
              {offMap.length > 0 && <h3 id="offhead">Area not listed <span>{offMap.length}</span></h3>}
              {offMap.map((r) => <CompanyCard key={r.id} co={r} scores={profile ? scores : undefined} newIds={newIds} selected={sel === r.id} onPick={() => pick(r.id)} />)}
              {!listAll && rows.length > PHONE_LIST && (
                <button className="more showall" onClick={() => setListAll(true)}>Show all {rows.length} startups</button>
              )}
            </aside>
          </section>
        )}
        {view === "grid" && (
          <section className="grid" aria-label="Startups">
            {rows.length ? rows.map((r) => <CompanyCard key={r.id} co={r} scores={profile ? scores : undefined} newIds={newIds} />) : <Empty city={C.name} onClear={() => setF(EMPTY)} />}
          </section>
        )}
        {view === "match" && <ResumeMatch profile={profile} setProfile={setProfile} results={matches} scores={scores} scope={scope} setScope={setScope} onShow={showOnMap} />}
        {view === "news" && <NewsView city={city} />}
      </main>

      <nav className="tabbar" aria-label="Sections">
        {(["map", "grid", "match", "news"] as View[]).map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => { setView(v); document.querySelector(".wrap")?.scrollIntoView({ behavior: "smooth" }); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={TAB_ICON[v]} /></svg>
            <span>{VIEW_LABEL[v]}</span>
          </button>
        ))}
      </nav>
      <InstallPrompt />

      <footer className="foot">
        <div className="footin">
          <div>
            <b className="fbrand">{SITE.name}</b>
            <p>{SITE.description}</p>
            {SITE.builtBy && <p>Built by {SITE.builtByUrl ? <a href={SITE.builtByUrl} target="_blank" rel="noopener noreferrer">{SITE.builtBy}</a> : SITE.builtBy}.</p>}
          </div>
          <div>
            <b>How to read the map</b>
            <p><span className="lg" /> Solid pin: open roles found (the number is how many). <span className="lg d" /> Dashed pin: well-known startup, apply on its careers page. Numbered circles group nearby startups; zoom in to split them. A pulsing yellow dot means new roles since your last visit.</p>
          </div>
          <div>
            <b>About the data</b>
            <p>Roles come from startup career pages and job boards and link to the original post. Pay marked &quot;Est.&quot; is an estimate for the role and seniority, not the employer&apos;s offer. Stages are as last publicly reported.</p>
            <p className="credits">Map © OpenStreetMap contributors. Ward boundaries: DataMeet (ODbL). Logos via Google&apos;s favicon service; trademarks belong to their owners.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function Empty({ city, onClear }: { city: string; onClear: () => void }) {
  return (
    <div className="empty">
      <b>No startups match these filters in {city}.</b>
      <p>Try another domain or stage, or start over.</p>
      <button className="more" onClick={onClear}>Clear filters</button>
    </div>
  );
}
