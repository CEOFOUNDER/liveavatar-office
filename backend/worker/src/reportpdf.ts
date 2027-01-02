/**
 * Detailed report PDF (spec v2.0 §8): plan (LLM JSON) → deterministic layout → automatic checks → PDF bytes.
 * Fonts: Liberation Sans (SIL OFL 1.1), published from the GitHub repository (fr/fonts), fetched once and cached.
 */
import type { Env } from "./util";
import { generatePlan, type PlanCtx } from "./reportplan";
import { compose, checkPdf } from "./pdf/compose";
import { Eng, renderPdf, S } from "./pdf/layout";
import { fixDeep } from "./langfr";
import { langOf, R, type Lang } from "./pdf/strings";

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

export interface PdfOut { bytes: Uint8Array; pages: number; checks: ReturnType<typeof checkPdf>; fonts: string[]; sizes: number[]; ms?: { compose: number; render: number }; lang?: string }

/** Wall-clock timer (Date.now() is frozen between I/O in Workers). */
export const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Builds the PDF from an already generated plan (two layout passes: the table of contents needs page numbers). */
export async function pdfFromPlan(env: Env, planIn: any, title: string, langIn?: string): Promise<PdfOut> {
  const fonts = await getFonts(env);
  const lang: Lang = langOf(langIn || planIn?.meta?.lang);
  const plan = fixDeep({ ...(planIn || {}), meta: { ...(planIn?.meta || {}), lang } }, lang);
  const L = R[lang];
  // Spec v3 §2: one fixed template, no leading search, no spacing stretch. The 20-page minimum comes from the
  // content budgets; when a plan is short, the deterministic section 7 (no model call) is added once.
  const build = (ext: boolean, jn = false, sh = false) => {
    {
      const dry = new Eng(fonts.regular, fonts.bold); dry.dry = true; dry.lang = lang; compose(dry, plan, null, { extended: ext, journal: jn, sheets: sh });
      const e = new Eng(fonts.regular, fonts.bold); e.lang = lang;
      compose(e, plan, dry.tocs.map((t) => ({ label: t.label, page: t.page + 1 })), { extended: ext, journal: jn, sheets: sh });
      return e;
    }
  };
  const t0 = nowMs();
  let eng = build(false);
  if (eng.pages.length < 20) eng = build(true);
  if (eng.pages.length < 20) eng = build(true, true);
  if (eng.pages.length < 20) eng = build(true, true, true);

  const composeMs = nowMs() - t0;
  eng.finish();
  const r = await renderPdf(eng, fonts, { title: `${L.reportLine}: ${plan?.meta?.company || ""}`.replace(/[.:]+$/, ""), author: "AI Coach Entretien Cadre", subject: title });
  return { bytes: r.bytes, lang, pages: eng.pages.length, checks: { ...checkPdf(eng, r.sizes, r.fonts), ...eng.defects() } as any, fonts: r.fonts, sizes: r.sizes, ms: { compose: composeMs, render: nowMs() - t0 - composeMs } };
}

/** Full pipeline: model → plan → PDF. Throws when the plan cannot be produced. */
export async function buildReportPdf(env: Env, ctx: PlanCtx): Promise<PdfOut & { plan: any }> {
  const plan = await generatePlan(env, ctx);
  const out = await pdfFromPlan(env, plan, plan.meta.role, ctx.lang || plan.meta?.lang);
  return { ...out, plan };
}

/** Spec v4.0 §9: blocking checks. Fonts, styles, ink, radius and glyphs are deterministic; pages, overlaps and overflow depend on the content. */
export function blocking(pdf: Pick<PdfOut, "pages" | "checks">, minPages = 20): string[] {
  const c: any = pdf.checks; const f: string[] = [];
  if (pdf.pages < minPages) f.push("pages<" + minPages);
  if (!(c.fonts || []).every((x: string) => x === "Liberation Sans")) f.push("font");
  if (!c.stylesOk) f.push("styles");
  if (!c.minSizeOk) f.push("minSize");
  if (!c.inkOnly) f.push("ink");
  if (!c.noRadius) f.push("radius");
  if (c.glyphs) f.push("glyphs");
  if ((c.overlaps || []).length) f.push("overlaps");
  if ((c.overflow || []).length) f.push("overflow");
  if (!c.minFillOk) f.push("shortPages");
  return f;
}

/** Stores the PDF beside the detailed report (same token, same 24 h lifetime). */
export async function storePdf(env: Env, token: string, out: PdfOut, ttlMs: number) {
  const now = Date.now();
  try { await env.DB.prepare("DELETE FROM report_pdfs WHERE expires_at < ?").bind(now).run(); } catch (e) { console.error("[frPdf] purge", (e as Error).message); }
  const ck: any = out.checks;
  const info = JSON.stringify({ pages: out.pages, lang: (out as any).lang, blocked: (out as any).blocked || [], ms: out.ms, styles: ck.styles, minSize: ck.minSize, inkOnly: ck.inkOnly, radius: ck.noRadius, glyphs: ck.glyphs, overlaps: (ck.overlaps || []).length, overflow: (ck.overflow || []).length, minFillOk: ck.minFillOk, sizes: ck.sizes, fonts: ck.fonts, shortPages: ck.shortPages }).slice(0, 1000);
  await env.DB.prepare("INSERT OR REPLACE INTO report_pdfs (token, bytes, pages, info, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(token, out.bytes, out.pages, info, now, now + ttlMs).run();
}
