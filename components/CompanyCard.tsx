"use client";
import { useEffect, useRef, useState } from "react";
import { DOMAINS, STAGES, colorFor, fmtDate, fmtPay, initials, logoUrl, payFor, safeSite, safeUrl, type Company, type Job } from "@/lib/shared";

export type Row = Company & { jobs: Job[] };

export function Logo({ co, size = 40 }: { co: Company; size?: number }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  const url = logoUrl(co.website);
  // the image can fail before React attaches its handlers, so check once after mounting too
  useEffect(() => { const i = ref.current; if (i && i.complete && i.naturalWidth <= 16) setFailed(true); }, [url]);
  const style = { width: size, height: size };
  if (url && !failed)
    return (
      <div className="logo img" style={style}>
        {/* Google's favicon service returns a 16px globe when it has nothing; treat that as missing */}
        <img ref={ref} src={url} alt="" loading="lazy" onError={() => setFailed(true)}
          onLoad={(e) => { if ((e.target as HTMLImageElement).naturalWidth <= 16) setFailed(true); }} />
      </div>
    );
  return <div className="logo" style={{ ...style, background: colorFor(co.name) }}>{initials(co.name)}</div>;
}

const PREVIEW = 3;

export default function CompanyCard({ co, selected, onPick, compact, scores, extra, newIds }: {
  co: Row; selected?: boolean; onPick?: () => void; compact?: boolean;
  /** role id → resume match score, when the visitor has uploaded a resume */
  scores?: Record<string, number>; extra?: React.ReactNode;
  /** roles this visitor hasn't seen before */
  newIds?: Set<string>;
}) {
  const fresh = newIds ? co.jobs.filter((j) => newIds.has(j.id)).length : 0;
  const best = scores ? Math.max(0, ...co.jobs.map((j) => scores[j.id] ?? 0)) : 0;
  const [open, setOpen] = useState(false);
  const interactive = !!onPick;
  const careersOnly = co.careersOnly && !co.jobs.length;
  const internships = co.jobs.filter((j) => j.type === "internship").length;
  const ordered = fresh ? [...co.jobs].sort((a, b) => Number(newIds!.has(b.id)) - Number(newIds!.has(a.id))) : co.jobs;
  const shown = open ? ordered : ordered.slice(0, compact ? 4 : PREVIEW);
  const skip = (e: React.SyntheticEvent) => !!(e.target as HTMLElement).closest("a,button");

  return (
    <div
      className={"co" + (selected ? " on" : "") + (compact ? " compact" : "")}
      data-id={co.id}
      {...(interactive ? {
        role: "button", tabIndex: 0, "aria-pressed": !!selected,
        onClick: (e: React.MouseEvent) => { if (!skip(e)) onPick!(); },
        onKeyDown: (e: React.KeyboardEvent) => { if ((e.key === "Enter" || e.key === " ") && !skip(e)) { e.preventDefault(); onPick!(); } },
      } : {})}
    >
      <header>
        <Logo co={co} />
        <div className="who">
          <h4>{co.name}</h4>
          <small>{co.area || "Area not listed"}{co.sector ? ` · ${co.sector}` : ""}</small>
        </div>
        {co.website && !compact && (
          <a className="ext" href={safeSite(co.website)} target="_blank" rel="noopener noreferrer" aria-label={`${co.name} website`}>↗</a>
        )}
      </header>
      <div className="tags">
        <span className="st">{STAGES[co.stage]}</span>
        {careersOnly ? <span>Hiring via careers page</span> : <span>{co.jobs.length} open role{co.jobs.length === 1 ? "" : "s"}</span>}
        {internships > 0 && <span className="in">{internships} internship{internships === 1 ? "" : "s"}</span>}
        {fresh > 0 && <span className="nw">{fresh} new</span>}
        {best >= 50 && <span className="mt">{best}% match</span>}
      </div>
      {co.jobs.length > 0 && (
        <ul className="roles">
          {shown.map((j) => (
            <li key={j.id}>
              <a href={safeUrl(j.url)} target="_blank" rel="noopener noreferrer">{j.title}</a>
              {newIds?.has(j.id) && <em className="jn">New</em>}
              {scores && (scores[j.id] ?? 0) >= 50 && <em className="jm">{scores[j.id]}%</em>}
              <span>{j.type === "internship" ? "Internship" : "Full-time"} · {DOMAINS[j.domain]} · <b className={payFor(j).estimated ? "" : "real"}>{fmtPay(payFor(j))}</b> · {fmtDate(j.posted)}</span>
            </li>
          ))}
        </ul>
      )}
      {co.jobs.length > shown.length && !compact && (
        <button className="more" onClick={() => setOpen(true)}>Show all {co.jobs.length} roles</button>
      )}
      {open && co.jobs.length > PREVIEW && !compact && (
        <button className="more" onClick={() => setOpen(false)}>Show fewer</button>
      )}
      {compact && co.jobs.length > shown.length && <p className="moretxt">+{co.jobs.length - shown.length} more roles in the list</p>}
      {co.note && !compact && <p className="note">{co.note}</p>}
      {careersOnly && (co.careers || co.website) && (
        <a className="site" href={co.careers ? safeUrl(co.careers) : safeSite(co.website)} target="_blank" rel="noopener noreferrer">See open roles ↗</a>
      )}
      {extra}
    </div>
  );
}
