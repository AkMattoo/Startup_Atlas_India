"use client";
import { useRef, useState } from "react";
import CompanyCard, { type Row } from "./CompanyCard";
import { CITIES, CITY_ORDER, DOMAINS, type CityKey, type Domain } from "@/lib/shared";
import { MATCH_MIN, buildProfile, readResume, type Profile } from "@/lib/resume";

const LEVEL = { student: "Student", fresher: "Fresher", experienced: "Experienced" } as const;

export default function ResumeMatch({ profile, setProfile, results, scores, scope, setScope, onShow }: {
  profile: Profile | null; setProfile: (p: Profile | null) => void;
  results: (Row & { best: number })[]; scores: Record<string, number>;
  scope: "all" | CityKey; setScope: (s: "all" | CityKey) => void;
  onShow: (co: Row) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState(false);

  async function handle(file?: File | null) {
    if (!file) return;
    setErr("");
    if (file.size > 8 * 1024 * 1024) { setErr("That file is over 8 MB. Please use a smaller PDF."); return; }
    setBusy(true);
    try {
      const text = await readResume(file);
      if (text.trim().length < 80) throw new Error("short");
      const p = buildProfile(text, file.name);
      if (!p.skills.length) setErr("We read your resume but couldn't spot any skills we know. Add a skills section and try again.");
      setProfile(p);
    } catch {
      setErr("We couldn't read that file. Try a PDF exported from Word or Google Docs (scanned images can't be read), a .docx or a .txt file.");
    } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }

  const removeSkill = (s: string) => {
    if (!profile) return;
    const skills = profile.skills.filter((x) => x !== s);
    setProfile({ ...profile, skills });
  };

  const upload = (
    <div className={"drop" + (drag ? " over" : "")}
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
      onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}>
      <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h14l10 10v26H14z" /><path d="M28 6v10h10" /><path d="M26 34V22m-5 5 5-5 5 5" /></svg>
      <h3>{profile ? "Upload a different resume" : "Upload your resume"}</h3>
      <p>PDF, Word (.docx) or text. It&apos;s read inside your browser and never sent anywhere.</p>
      <button className="pri" onClick={() => input.current?.click()} disabled={busy}>{busy ? "Reading your resume…" : "Choose file"}</button>
      <input ref={input} type="file" accept=".pdf,.docx,.txt,application/pdf" hidden onChange={(e) => handle(e.target.files?.[0])} />
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );

  if (!profile) return <section className="match">{upload}</section>;

  const doms = (Object.entries(profile.domains) as [Domain, number][]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  return (
    <section className="match">
      <div className="mside">
        <div className="prof">
          <div className="profhead">
            <div><h3>Your profile</h3><small>{profile.fileName}</small></div>
            <button className="more" onClick={() => setProfile(null)}>Remove</button>
          </div>
          <p className="lvl">{LEVEL[profile.level]}{profile.years ? ` · ${profile.years}+ years experience` : ""}{profile.level !== "experienced" ? " · internships and entry-level roles ranked first" : ""}</p>
          {doms.length > 0 && <>
            <b className="lab">Strongest areas</b>
            {doms.map(([d, v]) => (
              <div className="dbar" key={d}><span>{DOMAINS[d]}</span><i style={{ width: `${Math.round(v * 100)}%` }} /></div>
            ))}
          </>}
          <b className="lab">Skills found ({profile.skills.length})</b>
          <div className="chips">
            {profile.skills.map((s) => <button key={s} onClick={() => removeSkill(s)} title="Remove this skill">{s} <span aria-hidden="true">×</span></button>)}
          </div>
          <p className="hint">Remove a skill if it&apos;s wrong; the matches update straight away.</p>
        </div>
        {upload}
      </div>
      <div className="mres">
        <div className="mreshead">
          <h3>{results.length} startup{results.length === 1 ? "" : "s"} with roles that fit you</h3>
          <select aria-label="Where" value={scope} onChange={(e) => setScope(e.target.value as "all" | CityKey)}>
            <option value="all">All cities</option>
            {CITY_ORDER.map((c) => <option key={c} value={c}>{CITIES[c].name}</option>)}
          </select>
        </div>
        {!results.length && <div className="empty"><b>No strong matches yet.</b><p>Try all cities, or check that your resume lists your skills.</p></div>}
        <div className="mlist">
          {results.slice(0, 60).map((r) => (
            <CompanyCard key={r.id} co={{ ...r, jobs: r.jobs.filter((j) => (scores[j.id] ?? 0) >= MATCH_MIN) }} scores={scores}
              extra={<button className="more" onClick={() => onShow(r)}>Show on {CITIES[r.city].name} map</button>} />
          ))}
        </div>
      </div>
    </section>
  );
}
