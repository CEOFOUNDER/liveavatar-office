import { fr1, scoreColor, CRITERIA, qMean } from "../src/pdf/compose";
import { writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { generatePlan } from "../src/reportplan";
import { compose, fixFills, checkPdf, tocLabels, SIG } from "../src/pdf/compose";
import { Eng, renderPdf, S, TOP, BOTTOM, W, M, C } from "../src/pdf/layout";

const dir = "/home/ubuntu/lvwork/e2e/saxe0102";
async function main() {
  if (process.env.ANX) (globalThis as any).__DBG = 1;
  const ex = readFileSync(dir + "/exchange.md", "utf8");
  const cfg = JSON.parse(readFileSync(dir + "/cfg.json", "utf8"));
  const jd = readFileSync("/tmp/saxe_full.txt", "utf8").slice(0, 3500);
  const env: any = { REPORT_API_URL: process.env.OPENAI_API_BASE, REPORT_API_KEY: process.env.OPENAI_API_KEY, REPORT_MODEL: process.env.RM || "gpt-6-luna", REPORT_REASONING: "low" };
  const t0 = Date.now();
  const plan = process.env.PLAN_FILE ? JSON.parse(readFileSync(process.env.PLAN_FILE, "utf8")) : await generatePlan(env, { wizard: { ...cfg.wizard, first_name: "Bob" }, transcript: ex, info: "SaxeCap : AI transformation & investment holding, San Francisco, depuis 2018 ; 70+ fonds PE, 200+ entreprises transformées, 50+ logiciels, 5–100 M$ par opération.", meta: { date: "Samedi 2 janvier 2027, 11:42–11:44 UTC", duration: "2 minutes (entretien d'essai)", language: "Français", reference: "SAX-20270102-BOB · valable jusqu'au 3 janvier 2027, 11:44 UTC", jdText: jd } });
  console.log("plan ms", Date.now() - t0, "words", JSON.stringify(plan).split(/\s+/).length);
  writeFileSync("/tmp/plan-saxecap.json", JSON.stringify(plan, null, 1));
  const reg = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"));
  const bold = new Uint8Array(readFileSync("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"));
  const labels = tocLabels(plan);
  const e1 = new Eng(reg, bold); e1.dry = false;
  // dry pass for page numbers
  const eD = new Eng(reg, bold); eD.dry = true; compose(eD, plan, null);
  const e = new Eng(reg, bold);
  const toc = compose(e, plan, eD.tocs.map((t) => t.page + 1));
  void labels; void toc;
  const before = e.maxY.slice(); const fixed = fixFills(e); console.log("MAXY", Math.round(before[2]), Math.round(e.maxY[2]), fixed, TOP, BOTTOM); e.finish();
  const r = await renderPdf(e, { regular: reg, bold }, { title: "Rapport d'entretien " + plan.meta.company, author: "AI Coach Entretien Cadre" });
  writeFileSync("/tmp/report-test.pdf", r.bytes);
  console.log(JSON.stringify(checkPdf(e, r.sizes, r.fonts)), "fixed", fixed, "bytes", r.bytes.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
