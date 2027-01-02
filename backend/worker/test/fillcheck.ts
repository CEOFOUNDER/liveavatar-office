import { readFileSync, writeFileSync } from "node:fs";
import { compose, fixFills, checkPdf, tocLabels } from "../src/pdf/compose";
import { Eng, renderPdf, TOP, BOTTOM, setLeading } from "../src/pdf/layout";
async function main() {
  const plan = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const reg = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"));
  const bold = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"));
  let e!: Eng;
  for (const lead of (process.env.LEADS || "1.42,1.45,1.48,1.51,1.54,1.57,1.60,1.63,1.66,1.69,1.72,1.75,1.78,1.81").split(",").map(Number)) {
    setLeading(lead);
    const sb = new Set((process.env.SB || "").split(",").filter(Boolean));
    const eD = new Eng(reg, bold); eD.dry = true; eD.sectionBreaks = sb; compose(eD, plan, null, { extended: process.env.EXT === "1" });
    e = new Eng(reg, bold); e.sectionBreaks = sb;
    compose(e, plan, eD.tocs.map((t) => ({ label: t.label, page: t.page + 1 })), { extended: process.env.EXT === "1" });
    if (e.pages.length >= 20 || lead === 1.81 || process.env.LEADS) { console.log("lead", lead, "pages", e.pages.length); break; }
  }
  const ink = (i: number) => { let m = TOP; for (const o of e.pages[i].ops) { const b = o.k === "t" ? o.y + o.size * 0.25 : o.k === "r" ? o.y + o.h : Math.max(o.y1, o.y2); if (b > m) m = b; } return Math.round((m - TOP) / (BOTTOM - TOP) * 100); };
  const ink0 = e.pages.map((_, i) => ink(i));
  const mx0 = e.maxY.map((m) => Math.round((m - TOP) / (BOTTOM - TOP) * 100));
  for (const i of [6,7]) { console.log("PAGE"+(i+1), e.pages[i].ops.filter((o:any)=>o.k==="t").map((o:any)=>Math.round(o.y)+":"+o.text.slice(0,25)).join(" | ")); }
  const fixed = fixFills(e); e.finish();
  const r = await renderPdf(e, { regular: reg, bold }, { title: "t", author: "a" });
  writeFileSync(process.argv[3], r.bytes);
  console.log("ink ", ink0.join(" ")); console.log("maxY", mx0.join(" ")); console.log("fixed", fixed);
  console.log(JSON.stringify(checkPdf(e, r.sizes, r.fonts)), r.bytes.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
