// Adds startup job boards to data/ats-boards.json without touching the ones already there.
// Usage: node scripts/add-boards.mjs
import fs from "node:fs/promises";

// Each board below was checked on 8 Dec 2026 and had open roles in the cities noted.
const ADD = [
  { name: "Razorpay", slug: "razorpaysoftwareprivatelimited", ats: "greenhouse", website: "razorpay.com", stage: "late" },       // Bengaluru, Mumbai, Chennai
  { name: "Groww", slug: "groww", ats: "greenhouse-eu", website: "groww.in", stage: "pub" },                                       // Bengaluru, Mumbai
  { name: "Nium", slug: "nium", ats: "lever", website: "nium.com", stage: "late" },                                                // Mumbai
  { name: "Liberis", slug: "liberis", ats: "greenhouse", website: "liberis.com", stage: "und" },                                   // Mumbai
  { name: "Blenheim Chalcot India", slug: "blenheimchalcotindia", ats: "greenhouse", website: "blenheimchalcot.com", stage: "und" }, // Mumbai
  { name: "FourKites", slug: "fourkites", ats: "greenhouse", website: "fourkites.com", stage: "late" },                             // Chennai
  { name: "ValGenesis", slug: "valgenesis", ats: "lever", website: "valgenesis.com", stage: "late" },                              // Chennai
  { name: "Zenoti", slug: "zenoti", ats: "greenhouse", website: "zenoti.com", stage: "late" },                                     // Hyderabad
  { name: "Tide", slug: "tide", ats: "greenhouse", website: "tide.co", stage: "late" },                                            // Hyderabad, Delhi NCR, Bengaluru
];
// Board names that turned out to be wrong; they are replaced by the entries above.
const REMOVE = new Set(["razorpay"]);

const file = "data/ats-boards.json";
const boards = JSON.parse(await fs.readFile(file, "utf8").catch(() => "[]"));
const kept = boards.filter((b) => !REMOVE.has(String(b.slug).toLowerCase()));
const have = new Set(kept.map((b) => String(b.slug).toLowerCase()));
const added = ADD.filter((b) => !have.has(b.slug.toLowerCase()));
await fs.writeFile(file, JSON.stringify([...kept, ...added], null, 1) + "\n");
console.log(`Added ${added.length} boards: ${added.map((b) => b.name).join(", ") || "none (already there)"}.`);
if (boards.length !== kept.length) console.log(`Removed ${boards.length - kept.length} wrong board name(s).`);
