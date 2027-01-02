import { readFileSync, writeFileSync } from "node:fs";
import { compose, fixFills, checkPdf, tocLabels } from "../src/pdf/compose";
import { Eng, renderPdf, TOP, BOTTOM, setLeading } from "../src/pdf/layout";
async function main() {
  const plan = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const reg = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"));
  const bold = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"));
  const mk = (ext: boolean) => {
    const eD = new Eng(reg, bold); eD.dry = true; compose(eD, plan, null, { extended: ext });
    const e = new Eng(reg, bold);
    compose(e, plan, eD.tocs.map((t) => ({ label: t.label, page: t.page + 1 })), { extended: ext });
    return e;
  };
  let e = mk(false); console.log("no-ext pages", e.pages.length);
  if (e.pages.length < 20 || process.env.EXT === "1") e = mk(true);
  const ink = (i: number) => { let m = TOP; for (const o of e.pages[i].ops) { const b = o.k === "t" ? o.y + o.size * 0.25 : o.k === "r" ? o.y + o.h : Math.max(o.y1, o.y2); if (b > m) m = b; } return Math.round((m - TOP) / (BOTTOM - TOP) * 100); };
  const ink0 = e.pages.map((_, i) => ink(i));
  const mx0 = e.maxY.map((m) => Math.round((m - TOP) / (BOTTOM - TOP) * 100));
  for (const i of [6,7]) { console.log("PAGE"+(i+1), e.pages[i].ops.filter((o:any)=>o.k==="t").map((o:any)=>Math.round(o.y)+":"+o.text.slice(0,25)).join(" | ")); }
  e.finish(); const fixed: number[] = [];
  const r = await renderPdf(e, { regular: reg, bold }, { title: "t", author: "a" });
  writeFileSync(process.argv[3], r.bytes);
  console.log("ink ", ink0.join(" ")); console.log("maxY", mx0.join(" ")); console.log("fixed", fixed);
  console.log(JSON.stringify({ ...checkPdf(e, r.sizes, r.fonts), ...e.defects() }), r.bytes.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
