import { readFileSync, writeFileSync } from "node:fs";
import { compose, checkPdf } from "../src/pdf/compose";
import { Eng, renderPdf, TOP, BOTTOM } from "../src/pdf/layout";
import { fixDeep } from "../src/langfr";
import { langOf } from "../src/pdf/strings";
async function main() {
  const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const lang = langOf(process.argv[4] || raw?.meta?.lang);
  const plan = fixDeep({ ...raw, meta: { ...(raw.meta || {}), lang } }, lang);
  const reg = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"));
  const bold = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"));
  const mk = (ext: boolean) => {
    const eD = new Eng(reg, bold); eD.dry = true; eD.lang = lang; compose(eD, plan, null, { extended: ext });
    const e = new Eng(reg, bold); e.lang = lang;
    compose(e, plan, eD.tocs.map((t) => ({ label: t.label, page: t.page + 1 })), { extended: ext });
    return e;
  };
  let e = mk(false); console.log("no-ext pages", e.pages.length);
  if (e.pages.length < 20 || process.env.EXT === "1") e = mk(true);
  const ink = (i: number) => { let m = TOP; for (const o of e.pages[i].ops) { const b = o.k === "t" ? o.y + o.size * 0.25 : o.k === "r" ? o.y + o.h : Math.max(o.y1, o.y2); if (b > m) m = b; } return Math.round((m - TOP) / (BOTTOM - TOP) * 100); };
  const ink0 = e.pages.map((_, i) => ink(i));
  const mx0 = e.maxY.map((m) => Math.round((m - TOP) / (BOTTOM - TOP) * 100));
  e.finish(); const fixed: number[] = [];
  const r = await renderPdf(e, { regular: reg, bold }, { title: "t", author: "a" });
  writeFileSync(process.argv[3], r.bytes);
  console.log("ink ", ink0.join(" ")); console.log("maxY", mx0.join(" ")); console.log("fixed", fixed);
  console.log(JSON.stringify({ ...checkPdf(e, r.sizes, r.fonts), ...e.defects() }), r.bytes.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
