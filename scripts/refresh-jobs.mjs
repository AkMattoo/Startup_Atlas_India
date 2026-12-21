// Pulls fresh startup roles and rewrites data/jobs.json (new companies are added to data/companies.json).
//
// Sources, each used only when it is set up:
//   1. Startup career pages (Greenhouse, Lever, Ashby): free, no key. Edit data/ats-boards.json.
//   2. JSearch on RapidAPI (Google for Jobs: LinkedIn, Naukri, Indeed and more): free plan, set RAPIDAPI_KEY.
//   3. Adzuna: free plan, set ADZUNA_APP_ID and ADZUNA_APP_KEY.
//   4. Y Combinator startups marked as hiring (public yc-oss list): free, no key. Added as careers-page startups.
//
// Career boards found inside JSearch or Adzuna apply links are added to data/ats-boards.json automatically,
// so the list of startups grows a little with every run.
//
// Usage:  node scripts/refresh-jobs.mjs
import fs from "node:fs/promises";
import { MAX_CAREER_DAYS, capPerCompany, isTooSenior, tidyTitle, wrongCity } from "./job-rules.mjs";

const ENV = process.env;
const MAX_DAYS = 30;          // drop roles older than this from API sources
const KEEP_SNAPSHOT_DAYS = 60; // hand-added roles are kept this long

const CITY = {
  bengaluru: { q: "Bangalore", re: /bengaluru|bangalore/i },
  gurugram: { q: "Gurgaon", re: /gurugram|gurgaon/i },
  delhi: { q: "Delhi", re: /new delhi|\bdelhi\b|noida|ncr/i },
  mumbai: { q: "Mumbai", re: /mumbai|bombay|navi mumbai|thane/i },
  chennai: { q: "Chennai", re: /chennai|madras/i },
  hyderabad: { q: "Hyderabad", re: /hyderabad|secunderabad/i },
};
// Big companies, IT services and staffing agencies to leave out. Add names as you spot them.
const BLOCK = /\b(google|amazon|microsoft|wipro|infosys|tcs|tata consultancy|accenture|cognizant|capgemini|deloitte|ey\b|ernst|kpmg|pwc|ibm|oracle|hcl|tech mahindra|genpact|cisco|intel|samsung|jpmorgan|goldman|hsbc|barclays|ntt data|teamlease|randstad|adecco|quess|naukri|indeed|recruit|staffing|manpower|placement|consultan(cy|ts))\b/i;
const DOMAIN_RULES = [
  ["hw", /robot|embedded|hardware|uav|drone|vlsi|firmware|mechanical|electronics/i],
  ["ai", /\bai\b|machine learning|\bml\b|llm|genai|nlp|computer vision|deep learning|data scien/i],
  ["data", /data|analyst|analytics|\bbi\b|power bi|sql/i],
  ["prod", /product (manager|management|owner|intern|analyst)|\bapm\b|\bpm\b/i],
  ["des", /design|\bui\b|\bux\b|figma|graphic/i],
  ["fin", /financ|m&a|strategy|legal|compliance|quant|investment|risk|account|equity|credit/i],
  ["mkt", /market|seo|content|social media|brand|growth|writer|copy|\bpr\b|community/i],
  ["sales", /sales|business development|\bbd\b|bde|gtm|partnership|account executive|pre ?sales/i],
  ["ops", /operation|founder|chief of staff|project|program|\bhr\b|recruit|people|supply chain|logistics|customer success|support|executive assistant/i],
  ["eng", /engineer|developer|sde|backend|frontend|full ?stack|devops|qa\b|test|software|mobile|android|ios|cloud|sre/i],
];
const domainOf = (t) => (DOMAIN_RULES.find(([, re]) => re.test(t)) || ["ops"])[0];
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isIntern = (t, extra = "") => /intern|apprentice|trainee/i.test(t + " " + extra);
const daysAgo = (d) => new Date(Date.now() - d * 864e5).toISOString().slice(0, 10);

const cities = JSON.parse(await fs.readFile("data/cities.json", "utf8"));
const companies = JSON.parse(await fs.readFile("data/companies.json", "utf8"));
const old = JSON.parse(await fs.readFile("data/jobs.json", "utf8"));
const boards = JSON.parse(await fs.readFile("data/ats-boards.json", "utf8").catch(() => "[]"));
const byId = new Map(companies.map((c) => [c.id, c]));

const cityOf = (text) => Object.keys(CITY).find((k) => CITY[k].re.test(text || "")) || null;
function areaOf(city, text) {
  const t = (text || "").toLowerCase();
  return Object.keys(cities[city].areas).find((a) => t.includes(a.toLowerCase().split(" (")[0])) || "";
}

const fresh = new Map();
const counts = {};
function add(src, { city, company, title, where = "", url, posted, type, salary = null, lat = null, lng = null, website = "", stage, live = false }) {
  if (!city || !company || !title || !url || BLOCK.test(company)) return;
  if (!/^https?:\/\//i.test(String(url))) return; // never store javascript: or other odd links
  company = String(company).slice(0, 120); title = tidyTitle(String(title).replace(/<[^>]*>/g, "").slice(0, 200));
  // leave out leadership roles and roles whose title names another city (rules in job-rules.mjs)
  if (isTooSenior(title) || wrongCity(title, city)) return;
  // search APIs can return stale posts; career pages only list open roles, but some keep them "open" for years
  if (posted && posted < daysAgo(live ? MAX_CAREER_DAYS : MAX_DAYS)) return;
  const key = slug(company) + "|" + slug(title) + "|" + city;
  if (fresh.has(key)) return;
  const area = areaOf(city, where);
  const cid = `${city}:${slug(company)}`;
  let co = byId.get(cid);
  if (!co) { co = { id: cid, city, name: company, area, stage: stage || "und", sector: "", website: "", careersOnly: false }; byId.set(cid, co); companies.push(co); }
  if (!co.area && area) co.area = area;
  if (!co.website && website) co.website = website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
  if (stage && co.stage === "und") co.stage = stage;
  fresh.set(key, {
    id: `${src}-${slug(company)}-${slug(title)}-${city}`.slice(0, 120), city, companyId: cid, company, title, area,
    type, domain: domainOf(title), posted: posted || new Date().toISOString().slice(0, 10), url, source: src,
    salary, lat: area ? lat : null, lng: area ? lng : null,
  });
  counts[src] = (counts[src] || 0) + 1;
}

async function getJson(url, init) {
  const r = await fetch(url, init);
  if (!r.ok) throw new Error(`${r.status} ${url.split("?")[0]}`);
  return r.json();
}

// 1. Career pages on Greenhouse, Lever and Ashby. Each board lists every opening the company has, so we keep the ones in our six cities.
async function fromBoards() {
  for (const b of boards) {
    const tries = [
      ["greenhouse", `https://boards-api.greenhouse.io/v1/boards/${b.slug}/jobs`, (d) => d.jobs.map((j) => ({ title: j.title, where: j.location?.name, url: j.absolute_url, posted: j.updated_at }))],
      ["greenhouse-eu", `https://boards-api.eu.greenhouse.io/v1/boards/${b.slug}/jobs`, (d) => d.jobs.map((j) => ({ title: j.title, where: j.location?.name, url: j.absolute_url, posted: j.updated_at }))],
      ["lever", `https://api.lever.co/v0/postings/${b.slug}?mode=json`, (d) => d.map((j) => ({ title: j.text, where: [j.categories?.location, ...(j.categories?.allLocations || [])].join(" "), url: j.hostedUrl, posted: new Date(j.createdAt).toISOString(), extra: j.categories?.commitment }))],
      ["ashby", `https://api.ashbyhq.com/posting-api/job-board/${b.slug}`, (d) => d.jobs.map((j) => ({ title: j.title, where: [j.location, ...(j.secondaryLocations || []).map((s) => s.location)].join(" "), url: j.jobUrl, posted: j.publishedAt, extra: j.employmentType }))],
    ].filter(([ats]) => !b.ats || b.ats === ats);
    let done = false;
    for (const [ats, url, map] of tries) {
      try {
        const list = map(await getJson(url));
        for (const j of list) {
          const city = cityOf(j.where);
          add("Careers page", { city, company: b.name, title: j.title, where: j.where, url: j.url, posted: String(j.posted || "").slice(0, 10),
            type: isIntern(j.title, j.extra) ? "internship" : "fulltime", website: b.website, stage: b.stage, live: true });
        }
        done = true; break;
      } catch { /* not on this ATS, try the next one */ }
    }
    if (!done) console.warn(`No public job board found for "${b.name}" (slug "${b.slug}"). Check the slug in data/ats-boards.json.`);
    await sleep(250);
  }
}

// 2. JSearch on RapidAPI. The free plan allows about 200 requests a month, so by default this makes one request per city per run.
const JSEARCH_PAGES = Math.max(1, Math.min(5, Number(ENV.JSEARCH_PAGES) || 1)); // each extra page costs one more request
const JSEARCH_QUERIES = (ENV.JSEARCH_QUERIES || "startup jobs").split(";").map((s) => s.trim()).filter(Boolean);
async function fromJSearch() {
  for (const [city, { q }] of Object.entries(CITY)) {
    for (const what of JSEARCH_QUERIES) {
      const u = new URL("https://jsearch.p.rapidapi.com/search");
      Object.entries({ query: `${what} in ${q}, India`, page: 1, num_pages: JSEARCH_PAGES, country: "in", date_posted: "month" }).forEach(([k, v]) => u.searchParams.set(k, String(v)));
      try {
        const d = await getJson(u, { headers: { "X-RapidAPI-Key": ENV.RAPIDAPI_KEY, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } });
        for (const j of d.data || []) {
          const where = [j.job_city, j.job_state, j.job_location].filter(Boolean).join(" ");
          const per = String(j.job_salary_period || "").toUpperCase();
          const salary = j.job_min_salary && (per === "YEAR" || per === "MONTH")
            ? { min: Math.round(j.job_min_salary), max: Math.round(j.job_max_salary || j.job_min_salary), period: per === "YEAR" ? "year" : "month" } : null;
          add("JSearch", { city: cityOf(where) || city, company: j.employer_name, title: j.job_title, where, url: j.job_apply_link,
            posted: String(j.job_posted_at_datetime_utc || "").slice(0, 10), type: isIntern(j.job_title, j.job_employment_type) ? "internship" : "fulltime",
            salary, lat: j.job_latitude ?? null, lng: j.job_longitude ?? null, website: j.employer_website || "" });
        }
      } catch (e) { console.warn("JSearch:", String(e)); }
      await sleep(1100);
    }
  }
}

// 3. Adzuna.
async function fromAdzuna() {
  for (const [city, { q }] of Object.entries(CITY)) {
    for (const what of ["startup", "startup intern", "founding engineer"]) {
      const u = new URL("https://api.adzuna.com/v1/api/jobs/in/search/1");
      Object.entries({ app_id: ENV.ADZUNA_APP_ID, app_key: ENV.ADZUNA_APP_KEY, results_per_page: 50, what, where: q, max_days_old: MAX_DAYS, sort_by: "date" })
        .forEach(([k, v]) => u.searchParams.set(k, String(v)));
      try {
        const d = await getJson(u, { headers: { accept: "application/json" } });
        for (const r of d.results || []) {
          const where = (r.location?.area || []).join(" ");
          add("Adzuna", { city, company: (r.company?.display_name || "").trim(), title: String(r.title || "").replace(/<[^>]+>/g, "").trim(), where,
            url: r.redirect_url, posted: String(r.created || "").slice(0, 10), type: isIntern(r.title) ? "internship" : "fulltime",
            salary: r.salary_min && String(r.salary_is_predicted) === "0" ? { min: Math.round(r.salary_min), max: Math.round(r.salary_max || r.salary_min), period: "year" } : null,
            lat: r.latitude ?? null, lng: r.longitude ?? null });
        }
      } catch (e) { console.warn("Adzuna:", String(e)); }
      await sleep(400);
    }
  }
}

// 4. Y Combinator startups in our cities that say they're hiring. These link to their YC jobs page.
const YC_STAGE = (c) => c.status === "Public" ? "pub" : c.status === "Acquired" ? "acq" : c.stage === "Growth" ? "late" : (c.team_size || 0) >= 50 ? "ab" : "pre";
async function fromYC() {
  let list = [];
  try { list = await getJson("https://yc-oss.github.io/api/companies/hiring.json"); }
  catch (e) { console.warn("YC list:", String(e)); return 0; }
  let n = 0;
  for (const c of list) {
    if (c.status === "Inactive" || BLOCK.test(c.name || "")) continue;
    const loc = String(c.all_locations || "");
    const city = cityOf(loc);
    if (!city || !/india/i.test(loc)) continue;
    const id = `${city}:${slug(c.name)}`;
    const website = String(c.website || "").replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    const careers = `https://www.ycombinator.com/companies/${c.slug}/jobs`;
    const co = byId.get(id);
    if (co) { if (!co.careers) co.careers = careers; if (!co.website) co.website = website; if (!co.sector) co.sector = c.industry || ""; if (co.stage === "und") co.stage = YC_STAGE(c); continue; }
    const added = { id, city, name: c.name, area: areaOf(city, loc), stage: YC_STAGE(c), sector: c.industry || "", website, careersOnly: true, careers, note: c.one_liner || "" };
    byId.set(id, added); companies.push(added); n++;
  }
  console.log(`YC: added ${n} hiring startups.`);
  return n;
}

// Finds Greenhouse, Lever and Ashby boards inside apply links from the search APIs, so they get read in full next time.
function discoverBoards() {
  const known = new Set(boards.map((b) => b.slug.toLowerCase()));
  const found = [];
  for (const j of fresh.values()) {
    const m = String(j.url).match(/(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/([\w-]+)|jobs\.lever\.co\/([\w-]+)|jobs\.ashbyhq\.com\/([\w-]+)/i);
    if (!m) continue;
    const slugFound = (m[1] || m[2] || m[3]).toLowerCase();
    if (known.has(slugFound) || slugFound === "embed") continue;
    known.add(slugFound);
    const ats = m[1] ? "greenhouse" : m[2] ? "lever" : "ashby";
    const co = byId.get(j.companyId);
    found.push({ name: j.company, slug: slugFound, ats, website: co?.website || "", stage: co?.stage !== "und" ? co?.stage : undefined });
  }
  return found;
}

if (boards.length) await fromBoards();
if (ENV.RAPIDAPI_KEY) await fromJSearch(); else console.log("RAPIDAPI_KEY not set, skipping JSearch.");
if (ENV.ADZUNA_APP_ID && ENV.ADZUNA_APP_KEY) await fromAdzuna(); else console.log("Adzuna keys not set, skipping Adzuna.");

const ycAdded = await fromYC();
const newBoards = discoverBoards();
if (newBoards.length) {
  await fs.writeFile("data/ats-boards.json", JSON.stringify([...boards, ...newBoards], null, 1));
  console.log(`Found ${newBoards.length} new career boards: ${newBoards.map((b) => b.name).join(", ")}. They'll be read in full on the next run.`);
}

if (!fresh.size && !ycAdded) { console.error("No roles fetched from any source, leaving data unchanged."); process.exit(1); }

const API_SOURCES = new Set(["Careers page", "JSearch", "Adzuna"]);
const kept = old.jobs.filter((j) => !API_SOURCES.has(j.source) && j.posted >= daysAgo(KEEP_SNAPSHOT_DAYS))
  .filter((j) => !fresh.has(slug(j.company) + "|" + slug(j.title) + "|" + j.city))
  .filter((j) => !isTooSenior(j.title) && !wrongCity(j.title, j.city));
const jobs = capPerCompany([...fresh.values(), ...kept].sort((a, b) => b.posted.localeCompare(a.posted)));
await fs.writeFile("data/jobs.json", JSON.stringify({ updated: new Date().toISOString().slice(0, 10), jobs }, null, 1));
await fs.writeFile("data/companies.json", JSON.stringify(companies, null, 1));
console.log(`Saved ${jobs.length} roles: ${Object.entries(counts).map(([k, v]) => `${v} from ${k}`).join(", ")}, ${kept.length} kept from before.`);
