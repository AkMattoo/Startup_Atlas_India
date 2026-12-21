// Rules that decide which roles belong on a site for interns and freshers.
// Used by refresh-jobs.mjs (daily refresh) and clean-jobs.mjs (one-off cleanup of the current data).

// Career-page roles older than this are dropped. Some boards keep roles "open" for years.
export const MAX_CAREER_DAYS = 120;
// At most this many roles per company per city, newest first, so one big company can't flood the map.
export const MAX_PER_COMPANY = 12;

// Leadership and very senior roles, which aren't for interns or freshers.
const TOO_SENIOR = /\b(director|principal|vice president|\bvp\b|svp|head of|chief (?!of staff)|cto|cfo|coo|ceo|architect|staff (engineer|data|software|product)|group product manager|cluster head|senior product manager|senior manager|engineering manager|general manager|associate director|(engineer|developer|scientist|sde)\s*(iii|iv|v|3|4|5)\b|(iii|iv)\b)/i;

// Indian cities outside the six on the site, plus the six themselves, to catch roles whose title names another city.
const OTHER_CITIES = /\b(pune|kolkata|ahmedabad|jaipur|kochi|cochin|chandigarh|indore|lucknow|coimbatore|bhubaneswar|nagpur|surat|vizag|visakhapatnam|goa|patna|bhopal|mysore|mysuru|vadodara|guwahati|ranchi|raipur|dehradun|ludhiana|kanpur|nashik|madurai|trichy|vijayawada)\b/i;
const SIX = {
  bengaluru: /bengaluru|bangalore/i,
  gurugram: /gurugram|gurgaon/i,
  delhi: /new delhi|\bdelhi\b|noida/i,
  mumbai: /mumbai|bombay|thane/i,
  chennai: /chennai|madras/i,
  hyderabad: /hyderabad|secunderabad/i,
};
// Gurugram and Delhi NCR are neighbours, so a Delhi role listed under Gurugram (or the reverse) is fine.
const NEAR = { gurugram: ["delhi"], delhi: ["gurugram"] };

/** Which of the six cities a location text names, or "" if none. */
export function cityOfText(where) {
  const t = String(where || "");
  for (const [k, re] of Object.entries(SIX)) if (re.test(t)) return k;
  return /\bncr\b/i.test(t) ? "delhi" : "";
}

export const isTooSenior = (title) => TOO_SENIOR.test(String(title || ""));

/** True when the title names a different city than the one the role is filed under. */
export function wrongCity(title, city) {
  const t = String(title || "");
  if (SIX[city]?.test(t)) return false;
  if (OTHER_CITIES.test(t)) return true;
  return Object.entries(SIX).some(([k, re]) => k !== city && !(NEAR[city] || []).includes(k) && re.test(t));
}

/** Cleans up capitalisation for titles that arrive all lower case, like "area collections manager". */
export function tidyTitle(title) {
  const t = String(title || "").replace(/\s+/g, " ").replace(/\s+-\s*$/, "").trim();
  if (!/^[a-z]/.test(t)) return t; // only fix titles that start in lower case
  const small = new Set(["and", "or", "of", "for", "the", "a", "an", "in", "to", "at", "on", "with"]);
  return t.split(" ").map((w, i) => (i && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(" ");
}

/** Keeps the newest MAX_PER_COMPANY roles for each company in each city. Expects jobs sorted newest first. */
export function capPerCompany(jobs) {
  const n = {};
  return jobs.filter((j) => (n[j.companyId] = (n[j.companyId] || 0) + 1) <= MAX_PER_COMPANY);
}
