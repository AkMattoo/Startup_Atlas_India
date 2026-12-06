// Resume matching that runs entirely in the browser. The file is never uploaded anywhere.
import type { CityKey, Domain, Job } from "./shared";

/** Skills and keywords we look for, grouped by the job domain they point to. */
const SKILLS: Record<Domain, string[]> = {
  eng: ["python", "java", "javascript", "typescript", "c++", "c#", "golang", "go lang", "rust", "kotlin", "swift", "react", "next.js", "nextjs", "node.js", "nodejs", "express", "django", "flask", "fastapi", "spring boot", "spring", "html", "css", "tailwind", "rest api", "graphql", "microservices", "docker", "kubernetes", "aws", "azure", "gcp", "google cloud", "linux", "git", "ci/cd", "devops", "terraform", "mongodb", "postgresql", "mysql", "redis", "system design", "data structures", "algorithms", "dsa", "android", "ios", "flutter", "react native", "full stack", "backend", "frontend", "web development", "software engineering", "oop", "selenium", "testing", "qa"],
  ai: ["machine learning", "deep learning", "artificial intelligence", "neural network", "nlp", "natural language processing", "computer vision", "llm", "large language model", "generative ai", "genai", "langchain", "langgraph", "rag", "retrieval augmented", "pytorch", "tensorflow", "keras", "scikit-learn", "sklearn", "hugging face", "transformers", "openai", "prompt engineering", "vector database", "faiss", "embeddings", "reinforcement learning", "opencv", "yolo", "agents", "agentic"],
  data: ["sql", "data analysis", "data analytics", "data analyst", "power bi", "tableau", "excel", "pandas", "numpy", "statistics", "data visualization", "etl", "data engineering", "spark", "pyspark", "hadoop", "airflow", "snowflake", "bigquery", "dbt", "looker", "dashboards", "a/b testing", "data science", "r programming", "matplotlib", "seaborn", "oracle", "sap hana", "sql server"],
  prod: ["product management", "product manager", "product roadmap", "prd", "user research", "product analytics", "mixpanel", "amplitude", "jira", "agile", "scrum", "product strategy", "go-to-market", "user stories", "wireframes", "stakeholder"],
  des: ["figma", "ui/ux", "ux design", "ui design", "user experience", "user interface", "adobe xd", "photoshop", "illustrator", "sketch", "prototyping", "design system", "graphic design", "interaction design", "canva", "after effects", "motion design"],
  mkt: ["digital marketing", "seo", "sem", "content writing", "copywriting", "social media", "google ads", "meta ads", "performance marketing", "email marketing", "brand", "growth marketing", "content strategy", "marketing", "community management", "influencer", "pr "],
  sales: ["inside sales", "sales executive", "sales targets", "field sales", "business development", "lead generation", "crm", "salesforce", "hubspot", "cold calling", "negotiation", "client acquisition", "b2b sales", "account management", "partnerships", "go to market", "pre-sales"],
  ops: ["operations", "project management", "supply chain", "logistics", "procurement", "founder's office", "founders office", "strategy", "process improvement", "vendor management", "customer success", "hr", "recruitment", "talent acquisition", "program management", "consulting", "mckinsey", "event management"],
  fin: ["finance", "financial modelling", "financial modeling", "valuation", "accounting", "investment banking", "equity research", "quantitative", "quant", "risk management", "monte carlo", "derivatives", "portfolio", "cfa", "trading", "fintech", "credit analysis", "m&a"],
  hw: ["embedded", "arduino", "raspberry pi", "microcontroller", "pcb", "vlsi", "verilog", "fpga", "robotics", "ros", "iot", "solidworks", "autocad", "cad", "matlab", "simulink", "drone", "uav", "electronics", "firmware", "mechanical design", "3d printing"],
};

export type Profile = {
  skills: string[];                     // skills found in the resume
  domains: Partial<Record<Domain, number>>; // 0 to 1, top domain = 1
  level: "student" | "fresher" | "experienced";
  years: number;
  cities: CityKey[];
  fileName: string;
};

const CITY_WORDS: Record<CityKey, RegExp> = {
  bengaluru: /bengaluru|bangalore/i, gurugram: /gurugram|gurgaon/i, delhi: /delhi|noida/i,
  mumbai: /mumbai/i, chennai: /chennai/i, hyderabad: /hyderabad/i,
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const has = (text: string, word: string) =>
  new RegExp(`(^|[^a-z0-9+#])${esc(word.trim())}($|[^a-z0-9+#])`, "i").test(text);

export function buildProfile(raw: string, fileName: string): Profile {
  const text = raw.replace(/\s+/g, " ").toLowerCase();
  const counts: Partial<Record<Domain, number>> = {};
  const skills = new Set<string>();
  (Object.keys(SKILLS) as Domain[]).forEach((d) => {
    for (const s of SKILLS[d]) if (has(text, s)) { skills.add(s.trim()); counts[d] = (counts[d] || 0) + 1; }
  });
  const top = Math.max(1, ...Object.values(counts).map(Number));
  const domains = Object.fromEntries(Object.entries(counts).map(([d, n]) => [d, +(Number(n) / top).toFixed(2)])) as Profile["domains"];

  const yearsMatch = [...text.matchAll(/(\d{1,2})\+?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:work\s*|professional\s*|industry\s*)?experience/g)].map((m) => +m[1]);
  const years = yearsMatch.length ? Math.max(...yearsMatch) : 0;
  const student = /\b(b\.?\s?tech|b\.?\s?e\b|bachelor|undergraduate|pursuing|student|class of 20\d\d|expected 20\d\d|cgpa|sgpa|semester|final year|pre-final year)\b/.test(text);
  const level: Profile["level"] = years >= 2 ? "experienced" : student ? "student" : "fresher";
  const cities = (Object.keys(CITY_WORDS) as CityKey[]).filter((c) => CITY_WORDS[c].test(text));
  return { skills: [...skills], domains, level, years, cities, fileName };
}

const SENIOR = /senior|sr\.?\s|lead|head|principal|architect|manager|director|vp\b/i;

/** 0 to 100: how well one role fits the profile. */
export function scoreJob(p: Profile, j: Job): number {
  const title = j.title.toLowerCase();
  let s = (p.domains[j.domain] ?? 0) * 55;
  let hits = 0;
  for (const k of p.skills) if (has(title, k)) hits++;
  s += Math.min(25, hits * 13);
  const senior = SENIOR.test(j.title);
  if (p.level === "experienced") s += j.type === "fulltime" ? (senior && p.years < 5 ? 0 : 20) : -10;
  else s += j.type === "internship" ? 20 : senior ? -30 : 12;
  return Math.max(0, Math.min(100, Math.round(s)));
}

export const MATCH_MIN = 50;
export const matchLabel = (n: number) => (n >= 75 ? "Strong match" : n >= MATCH_MIN ? "Good match" : "Weak match");

/** Reads the text out of a PDF, Word (.docx) or plain text file, in the browser. */
export async function readResume(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise;
    let out = "";
    for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      out += tc.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
    }
    return out;
  }
  if (name.endsWith(".docx")) {
    const mammoth = (await import("mammoth/mammoth.browser")).default;
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
  }
  return file.text();
}
