# India Startup Jobs Map

A map of startups hiring interns and full-time people in Bengaluru, Gurugram, Delhi NCR, Mumbai, Chennai and Hyderabad. Each startup shows up as a logo pin on a real street map, with filters for area, domain, job type, stage and pay, a grid view, and a news tab with live funding news.

Built with Next.js 15, React 19 and Leaflet. There's no database: the data lives in JSON files in `data/`, a GitHub Action refreshes it every day, and Vercel redeploys on each commit.

## Security built in

- **Security headers on every page** (`next.config.mjs`): a Content Security Policy so only this site's own scripts run, plus protection against being framed inside other sites (clickjacking), MIME sniffing and downgrades to plain http.
- **Links are cleaned:** job, careers and news links that aren't normal web links (such as `javascript:` links) are dropped by the refresh script and blocked again when the page draws them.
- **Little to attack:** there are no accounts, database or uploads. Resumes never leave the visitor's browser. The only server route, `/api/news`, accepts nothing but one of six city names.
- **Keys stay secret:** API keys live only in GitHub Actions secrets and are never sent to the browser.
- **Dependabot** (`.github/dependabot.yml`) opens pull requests when a package needs a security fix.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. To open a specific city, add its name after a hash, like `/#mumbai`.

## Launch on Vercel (free)

1. Create a new GitHub repo and push this folder to it:
   ```bash
   git init && git add . && git commit -m "First version"
   git branch -M main
   git remote add origin https://github.com/<you>/india-startup-jobs-map.git
   git push -u origin main
   ```
2. Go to vercel.com, click **Add New → Project**, import the repo and click **Deploy**. You don't need to change any settings.
3. Optional: in Vercel, under **Settings → Domains**, add your own domain.

## Turn on the daily job refresh

The roles in `data/jobs.json` start as a snapshot from Indeed, taken on 6 Dec 2026. `scripts/refresh-jobs.mjs` replaces them with fresh roles from whichever sources you set up:

| Source | Key needed | What it gives |
|---|---|---|
| **Startup career pages** (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee) | None | Every open role on the boards listed in `data/ats-boards.json`, kept only for the six cities |
| **JSearch** on RapidAPI | `RAPIDAPI_KEY` (free plan, about 200 requests a month) | Google for Jobs results, which covers LinkedIn, Naukri, Indeed and more, often with the company website (for its logo) and pay |
| **Adzuna** | `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` | Optional extra source |
| **Y Combinator startups that are hiring** | None | YC companies based in the six cities that say they're hiring, linked to their YC jobs page (from the public yc-oss list) |

### Getting more companies
- **Run the board checker (easiest).** `npm run check-boards` goes through `data/board-candidates.json`, a list of about 100 Indian startups. For each one it guesses the career-board name, tries all six board systems, and counts the openings in the six cities. Every company that's hiring there gets added to `data/ats-boards.json`, and the next refresh pulls its jobs. To try particular companies, name them: `npm run check-boards -- "Pine Labs" Zepto`. Add `--dry` to see the results without saving anything. To suggest more, add lines to `data/board-candidates.json`; if you know a board's address, put its last part in `slugs` (for `jobs.lever.co/100ms` that's `100ms`).
- **Every run grows the board list.** When a JSearch or Adzuna apply link points to a career board on one of the six systems, that board is added to `data/ats-boards.json`, so the next run reads every opening the startup has. (The GitHub Action must commit `data/ats-boards.json` for this to stick; see below.)
- **Add boards by hand.** Any startup whose careers page runs on one of the six systems can go in `data/ats-boards.json`. This gives you the most companies for the least effort.
- **Give them pins.** A board entry can carry `"areas": { "hyderabad": "Madhapur" }`, so the company's roles land in that neighbourhood whenever the job's own location doesn't name one. The area must be one of the names in `data/cities.json`.
- **Ask JSearch for more.** Set `JSEARCH_QUERIES` to several searches separated by `;` (for example `startup jobs;startup internship;founding engineer;product intern`) and `JSEARCH_PAGES` to 2 or 3. Each query uses one request per city per page, so 4 queries with 2 pages is 48 requests a run. On the free plan, run that weekly rather than daily.
- **Add big startups as careers-page entries.** In `data/companies.json`, set `careersOnly: true` and a `careers` link. They show as dashed pins even when you have no roles for them.

### Career pages (no key)
Each entry in `data/ats-boards.json` is a startup and its job board slug. The slug is the last part of the board's URL, for example:
- `jobs.lever.co/razorpay` → `razorpay`
- `job-boards.greenhouse.io/postman` → `postman`
- `jobs.ashbyhq.com/somecompany` → `somecompany`
- `apply.workable.com/somecompany` → `somecompany`
- `jobs.smartrecruiters.com/SomeCompany` → `somecompany`
- `somecompany.recruitee.com` → `somecompany`

If an entry has `"ats"` set, only that system is asked. Otherwise the script tries each system in turn and saves the one that answers. If none of them works, it prints a warning and skips that entry. Some slugs in the starter list are guesses, so correct or remove any that warn. To find a startup's slug, open its careers page and check where the "Apply" links go.

### JSearch (free key)
1. Sign up at rapidapi.com, open the **JSearch** API (by OpenWeb Ninja) and subscribe to the free **Basic** plan.
2. Copy your `X-RapidAPI-Key`.
3. By default the script makes 6 requests per run, one per city. Running daily, that's about 180 a month, which fits the free plan. If you add more searches in `JSEARCH_QUERIES` (separate them with `;`), switch the GitHub Action to run less often.

### Run it on your machine

Mac or Linux:
```bash
RAPIDAPI_KEY=your_key npm run refresh-jobs
```
Windows PowerShell:
```powershell
$env:RAPIDAPI_KEY="your_key"; npm run refresh-jobs
```
Without any key, it still pulls from the career pages.

### Run it every day on GitHub
1. In your repo, go to **Settings → Secrets and variables → Actions** and add `RAPIDAPI_KEY` (plus the Adzuna secrets if you use Adzuna).
2. Go to **Actions → Refresh jobs → Run workflow** to run it once now. After that it runs every morning at about 05:47 IST, commits the new data, and Vercel redeploys on its own.

How the refresh behaves:
- It leaves out big corporates, IT services firms and staffing agencies (`BLOCK` in the script). Add names there when one slips through.
- It drops search results older than 30 days and hand-added roles older than 60 days. Career page roles are always current.
- If every source fails, it leaves your data untouched.
- It leaves out leadership roles (director, principal, head of, VP, engineering manager and similar), roles whose title names a city other than the one they're listed under, and career-page roles older than 120 days. It keeps at most 12 roles per company per city, newest first, so one big company can't fill the map. These rules live in `scripts/job-rules.mjs`.
- To apply the same rules to the data you already have without fetching anything, run `npm run clean-jobs`.
- It adds new companies with stage "Undisclosed". Fill in `stage`, `area` and `website` in `data/companies.json` to get the right logo, pin and stage.

## Resume matching

The **For you** tab lets visitors upload a resume as a PDF, Word (.docx) or text file. The file is read inside their browser with pdf.js and mammoth, and nothing is uploaded or stored on a server. Only the list of skills it finds is saved, in that visitor's browser, so their matches are still there when they come back.

How matching works (`lib/resume.ts`):
- It looks for about 250 known skills, grouped by job domain, to see which domains the resume is strongest in.
- It decides whether the person is a student, a fresher or experienced, from words like "B.Tech", "CGPA" or "3 years of experience".
- It gives every role a score out of 100: how well the role's domain fits the resume, plus skills that appear in the job title, plus how well the level fits (internships for students, no senior roles for freshers).
- Roles scoring 50 or more count as matches. Visitors can remove wrong skills and the results update straight away.

To improve matching, add skills to the `SKILLS` list. If you later add job descriptions to `data/jobs.json`, matching on descriptions as well as titles would be the natural next step.

## Editing the data

| File | What it holds |
|---|---|
| `data/companies.json` | One entry per startup per city: `stage` (`pre`, `ab`, `late`, `pub`, `boot`, `acq`, `und`), `area`, `sector`, `website` (domain only, used for the logo) and `careersOnly` (true for big startups you link to their careers page) |
| `data/jobs.json` | Roles: title, type (`internship` or `fulltime`), domain, posted date, apply link, optional real salary and coordinates |
| `data/cities.json` | City names, colours and neighbourhood coordinates. A company's `area` must match one of these names to get a pin |
| `data/news-fallback.json` | News shown only when the live feed can't be reached |
| `public/geo/*.json` | Ward boundaries (the optional "Ward boundaries" overlay) |

To add a neighbourhood, add `"Name": [lat, lng]` under the city in `data/cities.json`. You can get the coordinates by right-clicking the spot in Google Maps.

## Map tiles

The default tiles are CARTO Voyager, which is free for moderate traffic. If the site gets big, create a free key at MapTiler or Stadia Maps and set these in Vercel (**Settings → Environment Variables**):

```
NEXT_PUBLIC_TILE_URL=https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=YOUR_KEY
NEXT_PUBLIC_TILE_ATTRIBUTION=© MapTiler © OpenStreetMap contributors
```

## Logos

Logos come from Google's public favicon service, using each company's `website`. If there's no website, or no icon is found, the site shows the company's initials instead. Company names and logos are trademarks of their owners.

## News

`/api/news?city=bengaluru` reads Google News RSS for "<city> startup raises funding" from the last 30 days and caches the result for 3 hours. If the feed fails, it falls back to `data/news-fallback.json`.

## Credits

Map data © OpenStreetMap contributors, tiles © CARTO. Ward boundaries come from DataMeet's Municipal Spatial Data (ODbL). Gurugram and Noida use Census 2011 district outlines.
