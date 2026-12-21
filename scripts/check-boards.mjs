// Finds new startups to add to the site.
//
// For each company it guesses the career-board name (from the company name and website),
// tries every supported board system (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee),
// counts the openings in our six cities, and adds the ones that are hiring there to data/ats-boards.json.
// The next daily refresh then reads their jobs automatically.
//
// Usage:
//   npm run check-boards                         checks everyone in data/board-candidates.json
//   npm run check-boards -- "Pine Labs" Zepto    checks just these names
//   npm run check-boards -- --dry                shows what it finds without changing any file
//
// To suggest a company, add a line to data/board-candidates.json. If you know its board address,
// put the last part in "slugs" (for jobs.lever.co/100ms that's "100ms").
import fs from "node:fs/promises";
import { readBoard } from "./ats.mjs";
import { cityOfText, isTooSenior } from "./job-rules.mjs";

const args = process.argv.slice(2);
const DRY = args.includes("--dry");
const names = args.filter((a) => !a.startsWith("--"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const boards = JSON.parse(await fs.readFile("data/ats-boards.json", "utf8").catch(() => "[]"));
const candidates = names.length
  ? names.map((name) => ({ name }))
  : JSON.parse(await fs.readFile("data/board-candidates.json", "utf8").catch(() => "[]"));
const known = new Set(boards.map((b) => String(b.slug).toLowerCase()));
const knownNames = new Set(boards.map((b) => String(b.name).toLowerCase()));

/** Likely board names for a company: the ones given, then from its name and website. */
function guesses(c) {
  const base = String(c.name).toLowerCase().replace(/&/g, "and").replace(/\b(technologies|technology|labs|private|limited|pvt|ltd|inc|india)\b/g, " ").trim();
  const site = String(c.website || "").replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[./]/)[0];
  const out = [...(c.slugs || []), base.replace(/[^a-z0-9]/g, ""), base.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), site,
    String(c.name).toLowerCase().replace(/[^a-z0-9]/g, "")];
  return [...new Set(out.filter((s) => s && s.length > 1))];
}

async function check(c) {
  if (knownNames.has(String(c.name).toLowerCase())) return { c, skip: "already on the site" };
  for (const slug of guesses(c)) {
    if (known.has(slug)) return { c, skip: `board "${slug}" already on the site` };
    const got = await readBoard({ slug, ats: c.ats });
    if (!got) continue;
    const per = {};
    let junior = 0;
    for (const j of got.jobs) {
      const city = cityOfText(j.where);
      if (!city) continue;
      per[city] = (per[city] || 0) + 1;
      if (!isTooSenior(j.title)) junior++;
    }
    return { c, slug, ats: got.ats, total: got.jobs.length, per, inCities: Object.values(per).reduce((a, b) => a + b, 0), junior };
  }
  return { c, missing: true };
}

// a few at a time, so the board systems aren't flooded
const results = [];
const queue = [...candidates];
await Promise.all(Array.from({ length: 4 }, async () => {
  while (queue.length) {
    const c = queue.shift();
    const r = await check(c);
    results.push(r);
    const label = String(c.name).padEnd(28);
    if (r.skip) console.log(`  ${label} skipped (${r.skip})`);
    else if (r.missing) console.log(`  ${label} no public board found`);
    else console.log(`${r.inCities ? "+" : " "} ${label} ${r.ats}/${r.slug}: ${r.total} jobs, ${r.inCities} in our cities ${JSON.stringify(r.per)}`);
    await sleep(300);
  }
}));

const add = results.filter((r) => r.inCities > 0 && r.junior > 0 && !known.has(r.slug));
const none = results.filter((r) => r.missing).map((r) => r.c.name);
const elsewhere = results.filter((r) => r.total != null && !r.inCities).map((r) => r.c.name);

console.log(`\nChecked ${results.length} companies.`);
console.log(`Hiring in our cities: ${add.length}${add.length ? ` (${add.map((r) => r.c.name).join(", ")})` : ""}`);
if (elsewhere.length) console.log(`Board found but no roles in our six cities right now: ${elsewhere.join(", ")}`);
if (none.length) console.log(`No public board found (they may use another system, or a different board name; add "slugs" to try): ${none.join(", ")}`);

if (!add.length || DRY) {
  if (DRY && add.length) console.log("\n--dry: nothing was saved.");
  process.exit(0);
}
for (const r of add) {
  const entry = { name: r.c.name, slug: r.slug, ats: r.ats, website: r.c.website || "", stage: r.c.stage || "und" };
  if (r.c.areas) entry.areas = r.c.areas;
  boards.push(entry);
}
await fs.writeFile("data/ats-boards.json", JSON.stringify(boards, null, 1) + "\n");
console.log(`\nAdded ${add.length} boards to data/ats-boards.json. Run \`node scripts/refresh-jobs.mjs\` (or wait for tomorrow's refresh) to pull their jobs.`);
