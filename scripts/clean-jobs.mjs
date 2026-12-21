// One-off cleanup of the current data/jobs.json with the same rules the daily refresh uses.
// Usage:  npm run clean-jobs
import fs from "node:fs/promises";
import { MAX_CAREER_DAYS, capPerCompany, isTooSenior, tidyTitle, wrongCity } from "./job-rules.mjs";

const data = JSON.parse(await fs.readFile("data/jobs.json", "utf8"));
const cutoff = new Date(Date.parse(data.updated) - MAX_CAREER_DAYS * 864e5).toISOString().slice(0, 10);
const why = { senior: 0, city: 0, old: 0, cap: 0 };
let jobs = data.jobs
  .map((j) => ({ ...j, title: tidyTitle(j.title) }))
  .filter((j) => {
    if (isTooSenior(j.title)) return !++why.senior;
    if (wrongCity(j.title, j.city)) return !++why.city;
    if (j.posted < cutoff) return !++why.old;
    return true;
  })
  .sort((a, b) => b.posted.localeCompare(a.posted));
const before = jobs.length;
jobs = capPerCompany(jobs);
why.cap = before - jobs.length;
await fs.writeFile("data/jobs.json", JSON.stringify({ ...data, jobs }, null, 1));
console.log(`Kept ${jobs.length} of ${data.jobs.length} roles. Removed: ${why.senior} too senior, ${why.city} in another city, ${why.old} older than ${MAX_CAREER_DAYS} days, ${why.cap} over the per-company limit.`);
