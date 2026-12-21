// Readers for public career boards (no keys needed). Used by refresh-jobs.mjs (daily refresh)
// and check-boards.mjs (finding new companies to add).
//
// Each reader turns a company's board into a list of { title, where, url, posted, extra }.
// "where" is the job's location text, which is matched to our six cities elsewhere.

const UA = { "user-agent": "StartupAtlasIndia/1.0 (+https://startupatlasindia.vercel.app)", accept: "application/json" };

async function getJson(url, init = {}) {
  const r = await fetch(url, { ...init, headers: { ...UA, ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${r.status} ${String(url).split("?")[0]}`);
  return r.json();
}
const list = (x) => (Array.isArray(x) ? x : []);
const join = (...parts) => parts.flat().filter(Boolean).join(" ");

// Order matters: when a board has no "ats" set, these are tried top to bottom and the first that answers wins.
export const ATS = {
  greenhouse: {
    url: (s) => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`,
    read: (d) => list(d.jobs).map((j) => ({ title: j.title, where: j.location?.name, url: j.absolute_url, posted: j.first_published || j.updated_at })),
  },
  lever: {
    url: (s) => `https://api.lever.co/v0/postings/${s}?mode=json`,
    read: (d) => list(d).map((j) => ({ title: j.text, where: join(j.categories?.location, j.categories?.allLocations || []), url: j.hostedUrl,
      posted: j.createdAt ? new Date(j.createdAt).toISOString() : "", extra: j.categories?.commitment })),
  },
  ashby: {
    url: (s) => `https://api.ashbyhq.com/posting-api/job-board/${s}`,
    read: (d) => list(d.jobs).map((j) => ({ title: j.title, where: join(j.location, list(j.secondaryLocations).map((x) => x.location)), url: j.jobUrl,
      posted: j.publishedAt, extra: j.employmentType })),
  },
  workable: {
    url: (s) => `https://apply.workable.com/api/v1/widget/accounts/${s}`,
    read: (d) => list(d.jobs).map((j) => ({ title: j.title, where: join(j.city, j.state, j.country, list(j.locations).map((l) => join(l.city, l.region, l.country))),
      url: j.url || j.shortlink || j.application_url, posted: j.published_on || j.created_at, extra: j.employment_type })),
  },
  smartrecruiters: {
    url: (s) => `https://api.smartrecruiters.com/v1/companies/${s}/postings?limit=100`,
    read: (d, s) => list(d.content).map((j) => ({ title: j.name, where: join(j.location?.city, j.location?.region, j.location?.country, j.location?.fullLocation),
      url: `https://jobs.smartrecruiters.com/${s}/${j.id}`, posted: j.releasedDate, extra: j.typeOfEmployment?.label })),
  },
  recruitee: {
    url: (s) => `https://${s}.recruitee.com/api/offers/`,
    read: (d) => list(d.offers).map((j) => ({ title: j.title, where: join(j.city, j.country, j.location, list(j.locations).map((l) => join(l.city, l.country))),
      url: j.careers_url, posted: j.published_at || j.created_at, extra: j.employment_type_code })),
  },
  "greenhouse-eu": {
    url: (s) => `https://boards-api.eu.greenhouse.io/v1/boards/${s}/jobs`,
    read: (d) => list(d.jobs).map((j) => ({ title: j.title, where: j.location?.name, url: j.absolute_url, posted: j.first_published || j.updated_at })),
  },
};

/**
 * Reads one board. Returns { ats, jobs } from the first system that answers with at least one job
 * (or the named system, if the board says which), or null when none do.
 */
export async function readBoard(board) {
  const names = board.ats ? [board.ats] : Object.keys(ATS);
  for (const name of names) {
    const sys = ATS[name];
    if (!sys) continue;
    try {
      const jobs = sys.read(await getJson(sys.url(board.slug)), board.slug).filter((j) => j.title && j.url);
      // an empty board on a guessed system is treated as "not here", so a wrong guess doesn't hide the real one
      if (jobs.length || board.ats) return { ats: name, jobs };
    } catch { /* not on this system */ }
  }
  return null;
}

/** Finds a career board address inside a job link, so the whole board can be read next time. */
export function boardFromUrl(url) {
  const u = String(url || "");
  const tests = [
    ["greenhouse", /(?:boards|job-boards)\.greenhouse\.io\/(?!embed\b)([\w-]+)/i],
    ["greenhouse-eu", /(?:boards|job-boards)\.eu\.greenhouse\.io\/(?!embed\b)([\w-]+)/i],
    ["lever", /jobs\.lever\.co\/([\w-]+)/i],
    ["ashby", /jobs\.ashbyhq\.com\/([\w.-]+)/i],
    ["workable", /apply\.workable\.com\/([\w-]+)/i],
    ["smartrecruiters", /jobs\.smartrecruiters\.com\/([\w-]+)/i],
    ["recruitee", /([\w-]+)\.recruitee\.com/i],
  ];
  for (const [ats, re] of tests) {
    const m = u.match(re);
    if (m && !/^(j|api|www|careers|jobs)$/i.test(m[1])) return { ats, slug: m[1].toLowerCase() };
  }
  return null;
}
