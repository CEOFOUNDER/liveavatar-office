/**
 * Detailed report PDF (spec v2.0 §8): plan (LLM JSON) → deterministic layout → automatic checks → PDF bytes.
 * Fonts: Liberation Sans (SIL OFL 1.1), published from the GitHub repository (fr/fonts), fetched once and cached.
 */
import type { Env } from "./util";
import { generatePlan, type PlanCtx } from "./reportplan";
import { compose, fixFills, checkPdf } from "./pdf/compose";
import { Eng, renderPdf, setLeading } from "./pdf/layout";

export const FONT_BASE = "https://ceofounder.github.io/liveavatar-office/fr/fonts/";
let fontCache: { regular: Uint8Array; bold: Uint8Array } | null = null;

async function getFonts(env: Env): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  if (fontCache) return fontCache;
  const base = env.FR_FONT_BASE || FONT_BASE;
  const get = async (f: string) => {
    const c = caches.default;
    const key = new Request(base + f);
    const hit = await c.match(key);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
    const r = await fetch(key);
    if (!r.ok) throw new Error("font " + f + " " + r.status);
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length < 100000 || b[0] !== 0 || b[1] !== 1) throw new Error("font " + f + " invalide");
    await c.put(key, new Response(b, { headers: { "Cache-Control": "public, max-age=604800" } }));
    return b;
  };
  const [regular, bold] = await Promise.all([get("LiberationSans-Regular.ttf"), get("LiberationSans-Bold.ttf")]);
  fontCache = { regular, bold };
  return fontCache;
}

export interface PdfOut { bytes: Uint8Array; pages: number; checks: ReturnType<typeof checkPdf>; fonts: string[]; sizes: number[] }

/** Builds the PDF from an already generated plan (two layout passes: the table of contents needs page numbers). */
export async function pdfFromPlan(env: Env, plan: any, title: string): Promise<PdfOut> {
  const fonts = await getFonts(env);
  // Spec v2.0: at least 20 pages. The content is fixed, so the leading is raised step by step (1.42 → 1.81) until
  // the composed document reaches the minimum; the layout itself never changes between passes.
  // 1) Raise the leading step by step (best typography first). 2) If that is not enough, start some sections on a
  // new page (least number of breaks first). Each candidate is scored by the spec checks (>= 20 pages, no page < 65 %).
  const LEAD = [1.42, 1.48, 1.54, 1.60, 1.66, 1.72, 1.75, 1.78, 1.81];
  const COMBOS: string[][] = [[], ["3"], ["2"], ["4"], ["2", "3"], ["3", "4"], ["2", "3", "4"]];
  const build = (lead: number, brk: string[], ext = false) => {
    setLeading(lead);
    const dry = new Eng(fonts.regular, fonts.bold); dry.dry = true; dry.sectionBreaks = new Set(brk); compose(dry, plan, null, { extended: ext });
    const e = new Eng(fonts.regular, fonts.bold); e.sectionBreaks = new Set(brk);
    compose(e, plan, dry.tocs.map((t) => ({ label: t.label, page: t.page + 1 })), { extended: ext });
    return e;
  };
  let eng!: Eng;
  for (const lead of LEAD) {
    eng = build(lead, []);
    if (eng.pages.length >= 20) break;
    if (lead !== LEAD[LEAD.length - 1]) continue;
    let bestScore = -1;
    for (const brk of COMBOS) {
      for (const l2 of [1.60, 1.66, 1.72, 1.75, 1.78, 1.81]) {
        const e = build(l2, brk);
        const chk = checkPdf(e, [], []);
        const score = (chk.minFillOk ? 10 : 0) + (e.pages.length >= 20 ? 5 : 0) + e.pages.length / 100 - chk.shortPages.length;
        if (score > bestScore) { bestScore = score; eng = e; }
      }
      if (bestScore >= 15) break;
    }
    // Last resort: add the deterministic "criterion profile & training plan" section (no model call) until 20 pages.
    for (const l2 of [1.60, 1.66, 1.72, 1.75, 1.78, 1.81]) {
      const e = build(l2, [], true); const chk = checkPdf(e, [], []);
      const score = (chk.minFillOk ? 10 : 0) + (e.pages.length >= 20 ? 5 : 0) + e.pages.length / 100 - chk.shortPages.length;
      if (score > bestScore) { bestScore = score; eng = e; }
      if (bestScore >= 15) break;
    }
    break;
  }
  fixFills(eng);
  eng.finish();
  const r = await renderPdf(eng, fonts, { title: "Rapport d'entretien " + (plan?.meta?.company || ""), author: "AI Coach Entretien Cadre", subject: title });
  return { bytes: r.bytes, pages: eng.pages.length, checks: checkPdf(eng, r.sizes, r.fonts), fonts: r.fonts, sizes: r.sizes };
}

/** Full pipeline: model → plan → PDF. Throws when the plan cannot be produced. */
export async function buildReportPdf(env: Env, ctx: PlanCtx): Promise<PdfOut & { plan: any }> {
  const plan = await generatePlan(env, ctx);
  const out = await pdfFromPlan(env, plan, plan.meta.role);
  return { ...out, plan };
}

/** Stores the PDF beside the detailed report (same token, same 24 h lifetime). */
export async function storePdf(env: Env, token: string, out: PdfOut, ttlMs: number) {
  const now = Date.now();
  try { await env.DB.prepare("DELETE FROM report_pdfs WHERE expires_at < ?").bind(now).run(); } catch (e) { console.error("[frPdf] purge", (e as Error).message); }
  const info = JSON.stringify({ pages: out.pages, minFillOk: out.checks.minFillOk, sizes: out.checks.sizes, fonts: out.checks.fonts, shortPages: out.checks.shortPages }).slice(0, 1000);
  await env.DB.prepare("INSERT OR REPLACE INTO report_pdfs (token, bytes, pages, info, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(token, out.bytes, out.pages, info, now, now + ttlMs).run();
}
