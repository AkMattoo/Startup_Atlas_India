// Copies the PDF reader's worker into public/ so the browser can load it for resume parsing.
import fs from "node:fs";
const src = "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs";
if (fs.existsSync(src)) { fs.mkdirSync("public", { recursive: true }); fs.copyFileSync(src, "public/pdf.worker.min.mjs"); }
