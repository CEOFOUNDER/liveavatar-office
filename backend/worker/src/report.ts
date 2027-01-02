import { frSpacing } from "./langfr";
/**
 * E-mail compte rendu: reads the LiveAvatar transcripts, writes the free top-5 report and the detailed report
 * (F13) with Cloudflare Workers AI and sends the free report with Resend. Only the detailed report is stored,
 * for 24 hours (FR_DETAIL_TTL_HOURS), then deleted.
 */
import type { Env } from "./util";
import { LV, clean, clientIp, json, body, escapeHtml, randomHex } from "./util";
import { readReportToken } from "./session";
import { blocking, buildReportPdf, pdfFromPlan, storePdf } from "./reportpdf";
import { nowMs } from "./reportpdf";
import { generatePlan, planComplete, type PlanCtx } from "./reportplan";
import { allow, companyInfo } from "./session";
import { isAdmin } from "./minutes";
import { E, langOf, LANG_NAME, type Lang } from "./pdf/strings";
import { sender, senderHeader } from "./settings";
import { interviewLang, isBilingual, FOREIGN } from "./session";

export const DETAIL_URL = "https://ceofounder.github.io/liveavatar-office/fr/detail.html";
export const DETAIL_PRICE = "83,30 €";
export const DETAIL_PAGES = "20";
const ttlMs = (env: Env) => Math.max(0.001, Number(env.FR_DETAIL_TTL_HOURS ?? 24) || 24) * 3600 * 1000;

import { lastWebhookEvent } from "./resendwh";
export function bilanMessages(wizard: any = {}, transcriptText: string, info = "", langIn?: string) {
  const w = wizard || {};
  const bi = isBilingual(w);
  const lang: Lang = bi ? "fr" : langOf(langIn || w.language || w.lang);
  const S = E[lang];
  const biLine = bi ? " Ce test évalue le niveau d'anglais : l'entretien s'est déroulé en français et en anglais. Commence le compte rendu par une phrase « Niveau d'anglais estimé : B2 » (A2 à C2), suivie de sa justification en 20 mots, avant le paragraphe d'ensemble." : "";
  const fig = "d\u2019une vraie réponse du candidat";
  const ctx = [
    w.role && `Poste visé : ${clean(w.role, 80)}`,
    w.seniority && `Niveau : ${clean(w.seniority, 40)}`,
    w.company_type && `Type d'entreprise : ${clean(w.company_type, 40)}`,
    w.interview_stage && `Étape : ${clean(w.interview_stage, 40)}`,
    w.skills && `Compétences visées : ${clean(w.skills, 300)}`,
    w.language && (bi ? "Langue : français et anglais (évaluation du niveau d'anglais)" : `Langue : ${clean(w.language, 10)}`),
    w.company_url && `Société visée (lien) : ${clean(String(w.company_url).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""), 80)}`,
    info && `Recherche rapide sur la société : ${clean(info, 600)}`,
    w.job_description && `Fiche de poste fournie : ${clean(w.job_description, 600)}`,
  ].filter(Boolean).join(" · ");
  return [
    { role: "system", content: S.sysShort(fig) + biLine },
    {
      role: "user",
      content: `Candidat : ${clean(w.first_name, 40) || "candidat"}. ${ctx || "Poste : cadre"}.\n\nÉchanges de l'entretien (chronologiques) :\n${transcriptText.slice(0, 14000)}`,
    },
  ];
}

/** Counts the priority bullets; the free report must always list exactly five. */
export function priorityCount(md: string) {
  const lines = String(md || "").split(/\r?\n/);
  const i = lines.findIndex((l) => /5 (points prioritaires|priority points)/i.test(l));
  if (i < 0) return 0;
  let n = 0;
  for (const l of lines.slice(i + 1)) { if (/^\s*[-*•]\s+\S/.test(l)) n++; else if (l.trim() && n) break; }
  return n;
}

async function transcriptText(env: Env, ids: string[]) {
  const parts: string[] = [];
  for (const id of ids.slice(0, 4)) {
    const r = await fetch(`${LV}/sessions/${encodeURIComponent(id)}/transcript`, { headers: { "X-API-KEY": env.LIVEAVATAR_API_KEY || "", accept: "application/json" } });
    const d: any = await r.json().catch(() => ({}));
    const rows = d?.data?.transcript_data || d?.data?.transcript || (Array.isArray(d?.data) ? d.data : []);
    for (const t of Array.isArray(rows) ? rows : []) {
      const who = /agent|avatar|heygen|assistant/i.test(t.role || t.sender || t.speaker || "") ? "Recruteur" : "Candidat";
      const text = t.transcript || t.text || t.content || t.message || "";
      if (text) parts.push(`${who} : ${text}`);
    }
  }
  return parts.join("\n");
}

async function writeReport(env: Env, messages: { role: string; content: string }[]) {
  // Tests: an OpenAI-compatible endpoint (REPORT_API_URL, REPORT_API_KEY, REPORT_MODEL). Production: Workers AI.
  if (env.REPORT_API_URL) {
    const r = await fetch(env.REPORT_API_URL.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.REPORT_API_KEY || ""}` },
      // Test path only: reasoning models need max_completion_tokens and a low effort, otherwise reasoning eats the output budget.
      body: JSON.stringify({ model: env.REPORT_MODEL || "gpt-4.1-mini", messages, max_completion_tokens: 1200, temperature: 0.4, reasoning: { effort: env.REPORT_REASONING || "low" } }),
    });
    const d: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("report api " + r.status + " " + String(d?.error?.message || d?.message || "").slice(0, 120));
    return String(d?.choices?.[0]?.message?.content ?? "").trim();
  }
  const model = env.REPORT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const out: any = await env.AI.run(model as any, { messages, max_tokens: 900, temperature: 0.4 } as any);
  return String(out?.response ?? out?.choices?.[0]?.message?.content ?? "").trim();
}

/** Writes the short report; if it does not hold exactly five priorities, asks once more, then keeps the better draft. */
async function shortReport(env: Env, messages: { role: string; content: string }[], lang: Lang = "fr") {
  const first = await writeReport(env, messages);
  if (priorityCount(first) === 5) return first;
  const retry = await writeReport(env, [
    ...messages,
    { role: "assistant", content: first },
    { role: "user", content: lang === "fr" ? "Le compte rendu doit contenir EXACTEMENT cinq lignes commençant par « - » sous « Vos 5 points prioritaires à travailler ». Réécris-le entièrement en respectant ce format, 140 mots maximum, sans titre principal." : `The summary must contain EXACTLY five lines starting with "-" under "**${E[lang].head5}**". Rewrite it entirely in that format, 140 words at most, no main heading.` },
  ]).catch(() => "");
  return priorityCount(retry) === 5 || (retry && Math.abs(priorityCount(retry) - 5) < Math.abs(priorityCount(first) - 5)) ? retry : first;
}

/** The detailed report must hold the 5-axis table; one retry if the table is missing. */
async function detailedReport(env: Env, messages: { role: string; content: string }[], lang: Lang = "fr") {
  const ok = (md: string) => md.length > 400 && (md.match(/^\|/gm) || []).length >= 3 && /points forts/i.test(md);
  const detail = messages.map((m, i) => (i === 0 ? { role: m.role, content: E[lang].sysDetail } : m));
  const first = await writeReport(env, detail);
  if (ok(first)) return first;
  const retry = await writeReport(env, [
    ...detail,
    { role: "assistant", content: first },
    { role: "user", content: lang === "fr" ? "Le rapport détaillé doit contenir le tableau « Axe | Note /5 » de cinq lignes, « Vos points forts » (3 lignes « - »), « Vos axes d'amélioration » (3 points numérotés avec « Version proposée : « … » »), « La question à retravailler » et une phrase finale. Réécris-le entièrement, 350 mots maximum, sans titre principal." : "The detailed report must contain the five-row table \"Criterion | Score /5\", \"Your strengths\" (3 lines \"-\"), \"Your areas for improvement\" (3 numbered points with \"Proposed version: \"...\"\"), \"The question to rework\" and a final sentence. Rewrite it entirely, 350 words at most, no main heading." },
  ]).catch(() => "");
  return ok(retry) || (retry && !ok(first) && retry.length > first.length) ? retry : first;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Interview date/duration/language for the report plan (UTC), written in the language of the interview. */
export function interviewMeta(meta: any, wizard: any, token: string, langIn?: string) {
  const lang: Lang = langOf(langIn || wizard?.language || wizard?.lang);
  const fr = lang === "fr";
  const MO = fr ? MONTHS : MONTHS_EN, DA = fr ? DAYS : DAYS_EN;
  const started = Number(meta?.started_at) || Date.now();
  const sec = Number(meta?.seconds) || 0;
  const d = new Date(started);
  const hh = (n: number) => String(n).padStart(2, "0");
  const date = fr ? `${DA[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh(d.getUTCHours())}:${hh(d.getUTCMinutes())} UTC` : `${DA[d.getUTCDay()]}, ${MO[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}, ${hh(d.getUTCHours())}:${hh(d.getUTCMinutes())} UTC`;
  const mins = Math.max(1, Math.round(sec / 60));
  const duration = sec >= 60 ? (lang === "en" ? `${mins} minutes` : `${mins} minutes`) : sec ? (fr ? `${sec} secondes` : `${sec} seconds`) : fr ? "entretien court" : "short interview";
  const exp = new Date(Date.now() + 24 * 3600e3);
  const reference = fr ? `Réf. ${token.slice(0, 8).toUpperCase()}, valable jusqu'au ${exp.getUTCDate()} ${MO[exp.getUTCMonth()]}, ${hh(exp.getUTCHours())}:${hh(exp.getUTCMinutes())} UTC` : `Ref. ${token.slice(0, 8).toUpperCase()}, valid until ${MO[exp.getUTCMonth()]} ${exp.getUTCDate()}, ${hh(exp.getUTCHours())}:${hh(exp.getUTCMinutes())} UTC`;
  const language = isBilingual(wizard) ? `Français et ${FOREIGN[interviewLang(wizard)] || interviewLang(wizard)}` : LANG_NAME[lang];
  return { date, duration, language, reference, lang };
}

/** Public/admin: the detailed report PDF (paid report, or admin token). */
/** D1 bindings may hand a BLOB back as ArrayBuffer, a typed array or a plain number array, depending on the runtime. */
export function toBytes(v: any): ArrayBuffer {
  if (v instanceof ArrayBuffer) return v;
  if (ArrayBuffer.isView(v)) return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer;
  if (Array.isArray(v)) return Uint8Array.from(v).buffer as ArrayBuffer;
  if (v && typeof v === "object" && Array.isArray((v as any).data)) return Uint8Array.from((v as any).data).buffer as ArrayBuffer;
  return new ArrayBuffer(0);
}

export async function handleDetailPdf(req: Request, env: Env): Promise<Response> {
  try { return await detailPdf(req, env); } catch (e) { console.error("[frPdf] download", (e as Error).stack || (e as Error).message); return json({ code: 500, message: "Téléchargement impossible : " + String((e as Error).message).slice(0, 160) }, 500); }
}
async function detailPdf(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const t = url.searchParams.get("t") || "";
  if (req.method !== "GET") return json({ code: 405, message: "Méthode non autorisée." }, 405);
  if (!/^[a-f0-9]{32}$/.test(t)) return json({ code: 404, message: "Rapport introuvable." }, 404);
  const admin = await isAdmin(env, url, req);
  const row: any = await env.DB.prepare("SELECT p.paid AS paid, d.name AS name FROM detailed_reports p WHERE p.token = ?").bind(t).first().catch(() => null);
  if (!admin && !row?.paid) return json({ code: 402, message: "Le PDF est disponible après l'achat du rapport détaillé." }, 402);
  let pdf: any = await env.DB.prepare("SELECT bytes, pages FROM report_pdfs WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
  if (!pdf?.bytes) {
    try { await renderFromPlan(env, t); } catch (e) { console.error("[frPdf] on-demand", (e as Error).message); }
    pdf = await env.DB.prepare("SELECT bytes, pages FROM report_pdfs WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
  }
  if (!pdf?.bytes) {
    const pending: any = await env.DB.prepare("SELECT 1 FROM report_plans WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null)
      || await env.DB.prepare("SELECT 1 FROM pdf_jobs WHERE token = ? AND status IN ('pending', 'running') AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
    if (pending) return new Response(JSON.stringify({ code: 202, message: "Le rapport détaillé est en cours de préparation, réessayez dans une minute." }), { status: 202, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60", "X-Robots-Tag": "noindex" } });
    return json({ code: 410, message: "Le PDF de ce rapport n'est plus disponible (conservé 24 heures)." }, 410);
  }
  const bytes = toBytes(pdf.bytes);
  if (!bytes.byteLength) return json({ code: 410, message: "Le PDF de ce rapport n'est plus disponible (conservé 24 heures)." }, 410);
  const safe = String(row?.name || "candidat").normalize("NFD").replace(/[^A-Za-z0-9]/g, "") || "candidat";
  return new Response(bytes, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Rapport_Entretien_${safe}.pdf"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

/** Admin only: builds the detailed PDF from a transcript (tests, without a live interview). Body: {exchange, wizard, info}. */
export async function adminReportPreview(req: Request, env: Env): Promise<Response> {
  const b: any = await req.json().catch(() => ({}));
  const exchange = String(b.exchange || "").slice(0, 16000);
  if (exchange.length < 40) return json({ code: 400, message: "Transcription trop courte." }, 400);
  const wizard = b.wizard && typeof b.wizard === "object" ? b.wizard : {};
  const t0 = Date.now();
  try {
    const info = typeof b.info === "string" ? b.info : await companyInfo(wizard.company_url);
    const out = b.plan ? await pdfFromPlan(env, b.plan, "Rapport") : await buildReportPdf(env, { wizard, transcript: exchange, info, meta: { ...interviewMeta(b.meta, wizard, randomHex(16), langOf(interviewLang(wizard))), jdText: String(wizard.job_description || b.jd || "").slice(0, 4000) }, lang: langOf(interviewLang(wizard)) });
    let bin = ""; const u = new Uint8Array(out.bytes); for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192));
    const b64 = btoa(bin);
    return json({ code: 100, ms: Date.now() - t0, pages: out.pages, checks: out.checks, pdf_base64: b64 });
  } catch (e) {
    return json({ code: 502, ms: Date.now() - t0, message: String((e as Error).message).slice(0, 300) }, 502);
  }
}

/** Admin only: stores a plan JSON (generated elsewhere) for a token and queues its PDF render. Body: {token?, plan}. */
export async function adminReportPlanPut(req: Request, env: Env): Promise<Response> {
  const b: any = await req.json().catch(() => ({}));
  const plan = b.plan && typeof b.plan === "object" ? b.plan : null;
  if (!plan || !plan.meta || !Array.isArray(plan.questions)) return json({ code: 400, message: "plan invalide (meta, questions)." }, 400);
  const token = /^[0-9a-f]{32}$/.test(String(b.token || "")) ? String(b.token) : randomHex(16);
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_plans (token TEXT PRIMARY KEY, plan TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)").run();
    await env.DB.prepare("INSERT OR REPLACE INTO report_plans (token, plan, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(token, JSON.stringify(plan), Date.now(), Date.now() + ttlMs(env)).run();
  } catch (e) { return json({ code: 500, message: String((e as Error).message).slice(0, 160) }, 500); }
  try { await storeDetail(env, token, "preview", "", ""); } catch (e) { return json({ code: 500, message: String((e as Error).message).slice(0, 160) }, 500); }
  await enqueuePdf(env, token, { plan, wizard: {}, transcript: "", meta: {}, jdText: "" });
  return json({ code: 100, token });
}

/** Admin only: stores a deployment bundle published on GitHub Pages into D1 `_src` (rows of 40 000 chars) so it can be redeployed without copy/paste. */
export async function adminSrcUpdate(req: Request, env: Env, url: URL): Promise<Response> {
  const u = String(url.searchParams.get("src") || "");
  if (!/^https:\/\/ceofounder\.github\.io\/liveavatar-office\/fr\/deploy\//.test(u)) return json({ code: 400, message: "src doit être sous fr/deploy/." }, 400);
  const r = await fetch(u, { cf: { cacheEverything: false } });
  if (!r.ok) return json({ code: 502, message: "fetch " + r.status }, 502);
  const s = await r.text();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS _src(name TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  await env.DB.prepare("DELETE FROM _src").run();
  const rows = Math.ceil(s.length / 40000);
  for (let i = 0; i < rows; i++) await env.DB.prepare("INSERT OR REPLACE INTO _src(name, v) VALUES (?, ?)").bind("i=" + i, s.slice(i * 40000, (i + 1) * 40000)).run();
  let sum = 0, wsum = 0;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); sum = (sum + c) % 1000000007; wsum = (wsum + (i + 1) * c) % 1000000007; }
  return json({ code: 100, len: s.length, sum, wsum, rows });
}

export function detailLink(env: Env, token: string) {
  const base = env.FR_DETAIL_URL || DETAIL_URL;
  return base + (base.includes("?") ? "&" : "?") + "t=" + encodeURIComponent(token);
}

/** Deletes expired detailed reports (called on every write and read). */
async function purgeDetails(env: Env) {
  try { await env.DB.prepare("DELETE FROM detailed_reports WHERE expires_at < ?").bind(Date.now()).run(); await env.DB.prepare("DELETE FROM report_plans WHERE expires_at < ?").bind(Date.now()).run().catch(() => null); } catch (e) { console.error("[frDetail] purge", (e as Error).message); }
}

async function storeDetail(env: Env, token: string, emailId: string, name: string, md: string) {
  await purgeDetails(env);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO detailed_reports (token, email_id, name, markdown, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(token, emailId, name, md, now, now + ttlMs(env)).run();
}

/** Agreed default signature (approved by Gilles); overridable per deployment. */
export const DEFAULT_SIGNATURE = { title: "AI Coach Entretien Cadre", subtitle: "Entraînement d'entretien pour cadres" };

/** Backend-configurable signature: REPORT_SIGNATURE_TITLE / REPORT_SIGNATURE_SUBTITLE (empty value hides a line; unset → default). */
export function signature(env?: Partial<Env>) {
  const pick = (v: string | undefined, d: string) => (v === undefined || v === null ? d : clean(v, 80));
  return { title: pick(env?.REPORT_SIGNATURE_TITLE, DEFAULT_SIGNATURE.title), subtitle: pick(env?.REPORT_SIGNATURE_SUBTITLE, DEFAULT_SIGNATURE.subtitle) };
}

export function signatureHtml(sig: { title: string; subtitle: string }) {
  const t = escapeHtml(sig.title);
  const s = escapeHtml(sig.subtitle);
  return `<hr style="border:0;border-top:1px solid #e2d6b8;margin:28px 0 14px"><div style="color:#222;font-size:15px;line-height:1.45">${t ? `<div style="font-weight:bold">${t}</div>` : ""}${s ? `<div style="color:#555">${s}</div>` : ""}</div>`;
}

export function bilanHtml(name: string, md: string, detailUrl?: string, sig: { title: string; subtitle: string } = DEFAULT_SIGNATURE, langIn?: string) {
  const lang: Lang = langOf(langIn);
  const S = E[lang];
  const rows: string[] = [];
  let h = escapeHtml(md);
  h = h.replace(/^\|(.+)\|\s*\n\|[-|: ]+\|\s*\n((?:\|.*\|\s*\n?)+)/gm, (_m, head: string, b: string) => {
    const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => `<td style="padding:6px 10px;border:1px solid #e2d6b8">${c.trim()}</td>`).join("");
    rows.push(`<table style="border-collapse:collapse;margin:8px 0"><tr style="background:#f2b544;color:#1a1a1a">${cells(head)}</tr>${b.trim().split("\n").map((r) => `<tr>${cells(r)}</tr>`).join("")}</table>`);
    return `\u0000${rows.length - 1}\u0000`;
  });
  h = h
    .replace(/^###? (.*)$/gm, "<h3>$1</h3>")
    .replace(/([^\n])\n(\*\*[^*\n]+\*\*)/g, "$1\n\n$2")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
    .replace(/\n{2,}/g, "<p></p>");
  h = h.replace(/\u0000(\d+)\u0000/g, (_s, i: string) => rows[+i]).replace(/<p><\/p>/g, "</p><p>");
  const note = S.note;
  const PRICE = lang === "fr" ? DETAIL_PRICE : "\u20ac83.30";
  const more = S.more(detailUrl ? escapeHtml(detailUrl) : undefined).replace(/\u20ac83,30/g, PRICE);
  return `<!doctype html><html lang="${S.htmlLang}"><body style="font-family:Arial,sans-serif;color:#222;max-width:640px;margin:auto;line-height:1.5;padding:16px">
<p>${escapeHtml(S.hello(name))}</p><p>${escapeHtml(S.intro)}</p><div>${h}</div>
<p style="color:#666;font-size:13px">${note}</p><p style="color:#666;font-size:13px">${more}</p>
${signatureHtml(sig)}</body></html>`;
}

/** Public: the purchase page reads the prepared detailed report; expired or unknown token → 410 and the row is deleted. */
export async function handleDetail(req: Request, env: Env): Promise<Response> {
  if (req.method !== "GET") return json({ code: 405, message: "Méthode non autorisée." }, 405);
  const t = new URL(req.url).searchParams.get("t") || "";
  if (!/^[a-f0-9]{32}$/.test(t)) return json({ code: 404, message: "Rapport introuvable." }, 404);
  if ((await allow(env, clientIp(req), 300, "det", Math.max(1, Number(env.FR_DETAIL_PER_IP ?? 30)))) === "rate") return json({ code: 429, message: "Trop de demandes, réessayez plus tard." }, 429);
  await purgeDetails(env);
  const row: any = await env.DB.prepare("SELECT name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE token = ?").bind(t).first().catch(() => null);
  if (!row) return json({ code: 410, message: "Ce rapport détaillé a expiré. Il est conservé 24 heures seulement après l'entretien, puis supprimé.", price: DETAIL_PRICE }, 410);
  const md = String(row.markdown || "");
  const base = { code: 100, name: row.name || "", created_at: row.created_at, expires_at: row.expires_at, price: DETAIL_PRICE, paid: !!row.paid };
  if (row.paid) return json({ ...base, markdown: md });
  // Purchase page before payment: overall sentence, the axes reviewed, what the report contains. Full text only once paid.
  const intro = md.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^\|/.test(s) && !/points forts/i.test(s)) || "";
  const axes = md.split(/\r?\n/).filter((l) => /^\|\s*[^|:-]+\s*\|/.test(l) && !/axe|criterion|note\s*\/\s*5|score\s*\/\s*5/i.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|")[0].trim()).filter(Boolean).slice(0, 5);
  // Fallback when the model opened the report with the table: first plain line, else a neutral sentence, so the page never shows "unavailable".
  let teaser = clean(intro.replace(/[*#_`]/g, ""), 400);
  if (!teaser) {
    const line = md.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/^\|/.test(l) && !/^#/.test(l) && !/^\*\*(points forts|your strengths)/i.test(l)) || "";
    teaser = clean(line.replace(/[*#_`]/g, ""), 400);
  }
  if (!teaser) teaser = `Rapport détaillé de cet entretien${row.name ? " de " + row.name : ""} rédigé à la fin de l'entretien : notes par axe, points forts, axes d'amélioration et question à retravailler.`;
  return json({ ...base, teaser, axes });
}

/** Admin only: existence and dates of a prepared detailed report (id = Resend e-mail id), or its text with t=. */
export async function adminDetail(env: Env, url: URL) {
  const t = url.searchParams.get("t") || "", id = url.searchParams.get("id") || "";
  if (t && !/^[a-f0-9]{32}$/.test(t)) return json({ code: 400, message: "Jeton invalide." }, 400);
  if (!t && !/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
  await purgeDetails(env);
  const row: any = t
    ? await env.DB.prepare("SELECT token, email_id, name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE token = ?").bind(t).first().catch(() => null)
    : await env.DB.prepare("SELECT token, email_id, name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE email_id = ? ORDER BY created_at DESC LIMIT 1").bind(id).first().catch(() => null);
  if (!row) return json({ code: 100, exists: false });
  return json({ code: 100, exists: true, token: row.token, email_id: row.email_id, created_at: row.created_at, expires_at: row.expires_at, paid: !!row.paid, chars: String(row.markdown || "").length, ...(t ? { name: row.name, markdown: row.markdown } : {}) });
}

/** Admin only: delivery status of a sent report (Resend GET /emails/{id}, or the latest webhook event stored in D1). */
export async function emailStatus(env: Env, id: string) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
  const wh = await lastWebhookEvent(env, id);
  if (!env.RESEND_API_KEY) return json({ code: 100, id, last_event: wh.last_event, events: wh.events, source: "webhook" });
  return statusFromResend(env, id, wh);
}

async function statusFromResend(env: Env, id: string, wh: { last_event: string | null; events: string[] }) {
  const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) return json({ code: wh.last_event ? 100 : 502, id, to: null, last_event: wh.last_event, events: wh.events, source: "webhook", message: wh.last_event ? null : String(d?.message || "Resend indisponible").slice(0, 200) });
  return json({ code: 100, id: d.id, to: d.to, last_event: d.last_event, events: wh.events, created_at: d.created_at, source: "resend" });
}

/** Admin only: Resend domain management (list, create, verify) without exposing the key. */
export async function resendAdmin(env: Env, url: URL, req: Request) {
  if (!env.RESEND_API_KEY) return json({ code: 400, message: "RESEND_API_KEY absent." }, 400);
  const base = env.RESEND_API_URL || "https://api.resend.com";
  const H = { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" };
  const a = url.searchParams.get("action") || "";
  let r: Response;
  if (req.method === "GET" && a === "domains") r = await fetch(`${base}/domains`, { headers: H });
  else if (req.method === "POST" && a === "create") {
    const b: any = await req.json().catch(() => ({})); const name = String(b.name || "");
    if (!/^[a-z0-9.-]{3,253}$/.test(name)) return json({ code: 400, message: "Nom de domaine invalide." }, 400);
    r = await fetch(`${base}/domains`, { method: "POST", headers: H, body: JSON.stringify({ name }) });
  } else if (req.method === "POST" && a === "verify") {
    const b: any = await req.json().catch(() => ({})); const id = String(b.id || "");
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
    r = await fetch(`${base}/domains/${id}/verify`, { method: "POST", headers: H });
  } else return json({ code: 400, message: "Action inconnue." }, 400);
  const d: any = await r.json().catch(() => ({}));
  return json({ code: r.ok ? 100 : 502, status: r.status, data: d }, r.ok ? 200 : 502);
}

export async function handleReport(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const b = await body(req);
  const t = await readReportToken(env, String(b.report_token || ""));
  if (!t || !Array.isArray(t.s)) return json({ code: 403, message: "Lien de compte rendu invalide ou expiré." }, 403);
  if ((await allow(env, clientIp(req), 200, "rep", Math.max(1, Number(env.FR_REPORT_PER_IP ?? 10)))) === "rate") return json({ code: 429, message: "Trop de demandes aujourd'hui." }, 429);
  try {
    const text = await transcriptText(env, t.s);
    const exchange = typeof b.exchange === "string" ? b.exchange.replace(/\s+\n/g, "\n").trim().slice(0, 14000) : "";
    // The page's live transcript (recruiter + candidate) is richer than LiveAvatar's (candidate only); keep the best available.
    const full = exchange.split("\n").length >= 4 ? exchange : [exchange, text].filter(Boolean).join("\n");
    if (full.replace(/\s/g, "").length < 40) return json({ code: 409, message: "L'entretien était trop court pour rédiger un compte rendu." }, 409);
    const bi = isBilingual(b.wizard || {});
    const lang: Lang = bi ? "fr" : langOf(interviewLang(b.wizard || {}));
    const mdRaw = await shortReport(env, bilanMessages(b.wizard || {}, full, await companyInfo(b.wizard?.company_url), lang), lang);
  const md = lang === "fr" ? frSpacing(mdRaw) : mdRaw;
    if (!md) return json({ code: 502, message: "Le compte rendu n'a pas pu être rédigé. Réessayez." }, 502);
    const name = clean(b.wizard?.first_name, 40) || (lang === "fr" ? "vous" : "you");
    if (!env.RESEND_API_KEY || !t.e) return json({ code: 100, sent: false, markdown: md });
    // Detailed report (F13): written now, kept 24 hours, deleted after. Never blocks the free report.
    let detail: string = "";
    try { detail = await detailedReport(env, bilanMessages(b.wizard || {}, full, await companyInfo(b.wizard?.company_url), lang), lang); } catch (e) { console.error("[frReport] detailed", (e as Error).message); }
    const token = detail ? randomHex(16) : "";
      const detailUrl = token ? detailLink(env, token) : undefined;
    const from = await senderHeader(env);
    const replyTo = (await sender(env)).replyTo;
    const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, ...(replyTo ? { reply_to: replyTo } : {}), to: [t.e], subject: lang === "fr" ? "Votre compte rendu d'entretien de cadre" : "Your executive interview summary", html: bilanHtml(name, md, detailUrl, signature(env), lang) }),
    });
    const body: any = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = String(body?.message || body?.name || "").slice(0, 200);
      console.error("[frReport] resend refused", r.status, why);
      return json({ code: 100, sent: false, markdown: md, email_error: why || "refusé" });
    }
    const emailId = String(body?.id || "");
    let stored = false;
    if (token) {
      try { await storeDetail(env, token, emailId, name === "vous" || name === "you" ? "" : name, detail); stored = true; } catch (e) { console.error("[frReport] storeDetail", (e as Error).message); }
    }
    // Detailed PDF (spec v2.0): plan → stored plan → deterministic layout → checks. Built after the e-mail so the
    // page answers at once; a browser closing its request no longer cancels the build (waitUntil keeps it alive).
    if (token && stored) {
      // Cloudflare ends waitUntil work 30 s after the response, and the plan takes 1-2 min: the build is queued in
      // `pdf_jobs` and run by the every-minute cron trigger (runPdfJobs), independently of the browser.
      await enqueuePdf(env, token, { wizard: b.wizard || {}, transcript: full, lang, meta: { ...interviewMeta(b.meta, b.wizard || {}, token, lang), jdText: String(b.wizard?.job_description || "") } });
    }
    return json({ code: 100, sent: true, email_id: emailId, markdown: md, detailed_chars: detail.length, ...(stored ? { detail_url: detailUrl, detail_expires_at: Date.now() + ttlMs(env), pdf: { status: "pending" } } : {}) });
  } catch (e) {
    console.error("[frReport] failed", (e as Error).message);
    return json({ code: 502, message: "Le compte rendu n'a pas pu être envoyé. Réessayez.", ...((env as any).FR_DEBUG ? { debug: String((e as Error).message).slice(0, 300) } : {}) }, 502);
  }
}

const JOBS_DDL = "CREATE TABLE IF NOT EXISTS pdf_jobs (token TEXT PRIMARY KEY, ctx TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', err TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)";

/** Queues a detailed-PDF build (token -> context JSON). Runs from the cron trigger, not from the visitor's request. */
export async function enqueuePdf(env: Env, token: string, c: any) {
  try {
    await env.DB.prepare(JOBS_DDL).run();
    const now = Date.now();
    await env.DB.prepare("INSERT OR REPLACE INTO pdf_jobs (token, ctx, attempts, status, err, created_at, updated_at, expires_at) VALUES (?, ?, 0, 'pending', NULL, ?, ?, ?)").bind(token, JSON.stringify(c), now, now, now + ttlMs(env)).run();
  } catch (e) { console.error("[frReport] enqueue", (e as Error).message); }
}

/** Cron purge: every expired report, plan, job and PDF row, and IP counters older than two days (data minimisation). */
export async function purgeExpired(env: Env): Promise<void> {
  const now = Date.now();
  for (const t of ["report_pdfs", "detailed_reports", "report_plans", "pdf_jobs"]) try { await env.DB.prepare(`DELETE FROM ${t} WHERE expires_at < ?`).bind(now).run(); } catch {}
  try { await env.DB.prepare("DELETE FROM daily WHERE day < ?").bind(new Date(now - 2 * 86400e3).toISOString().slice(0, 10)).run(); } catch {}
  try { await env.DB.prepare("DELETE FROM email_events WHERE received_at < ?").bind(now - 30 * 86400e3).run(); } catch {}
  try { await env.DB.prepare("DELETE FROM accounts WHERE updated_at < ?").bind(now - 365 * 86400e3).run(); } catch {} // RGPD: solde efface apres 12 mois sans utilisation
  try { await env.DB.prepare("DELETE FROM grants WHERE email NOT IN (SELECT email FROM accounts)").run(); } catch {}
}

/** Cron (every minute): runs queued PDF builds, one job at a time, within the invocation's time budget. */
export async function runPdfJobs(env: Env, budgetMs = 60000): Promise<string> {
  const t0 = Date.now(); const done: string[] = [];
  try {
    await env.DB.prepare(JOBS_DDL).run();
    const now = Date.now();
    // Lease with heartbeat: a live build refreshes updated_at every 30 s, so the next cron does not start a second one (Workers AI timeouts under parallel load);
    // a build whose isolate died stops refreshing and is retried after LEASE_MS.
    const LEASE_MS = 3 * 60000;
    await env.DB.prepare("UPDATE pdf_jobs SET status = 'pending' WHERE status = 'running' AND updated_at < ?").bind(now - LEASE_MS).run();
    const busy: any = await env.DB.prepare("SELECT 1 AS b FROM pdf_jobs WHERE status = 'running' AND updated_at > ? LIMIT 1").bind(now - LEASE_MS).first().catch(() => null);
    if (busy?.b) return "busy";
    await env.DB.prepare("DELETE FROM pdf_jobs WHERE expires_at < ?").bind(now).run();
    while (Date.now() - t0 < budgetMs) {
      const j: any = await env.DB.prepare("SELECT token, ctx, attempts FROM pdf_jobs WHERE status = 'pending' AND attempts < 3 ORDER BY created_at LIMIT 1").first();
      if (!j) break;
      const lease = await env.DB.prepare("UPDATE pdf_jobs SET status = 'running', updated_at = ? WHERE token = ? AND status = 'pending'").bind(Date.now(), j.token).run();
      if (!(lease as any)?.meta?.changes) continue;
      const hb = setInterval(() => { try { env.DB.prepare("UPDATE pdf_jobs SET updated_at = ? WHERE token = ? AND status = 'running'").bind(Date.now(), j.token).run().catch(() => {}); } catch {} }, 30000);
      try {
        await buildPdfBg(env, String(j.token), JSON.parse(String(j.ctx)));
        await env.DB.prepare("DELETE FROM pdf_jobs WHERE token = ?").bind(j.token).run();
        done.push(String(j.token).slice(0, 6) + " ok " + (Date.now() - t0) + "ms");
      } catch (e) {
        const err = String((e as Error).message || e).slice(0, 300);
        await env.DB.prepare("UPDATE pdf_jobs SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= 3 THEN 'failed' ELSE 'pending' END, err = ?, updated_at = ? WHERE token = ?").bind(err, Date.now(), j.token).run();
        console.error("[frPdf] job", String(j.token).slice(0, 6), err);
        done.push(String(j.token).slice(0, 6) + " err " + err);
      } finally { clearInterval(hb as any); }
    }
  } catch (e) { console.error("[frPdf] cron", (e as Error).message); }
  return done.join(" | ");
}

/** Admin: queue a PDF build from a transcript (no live interview), returns the token to fetch it with. */
export async function adminReportQueue(req: Request, env: Env): Promise<Response> {
  const b: any = await req.json().catch(() => ({}));
  const exchange = String(b.exchange || "").slice(0, 16000);
  if (exchange.length < 40) return json({ code: 400, message: "Transcription trop courte." }, 400);
  const wizard = b.wizard && typeof b.wizard === "object" ? b.wizard : {};
  const token = randomHex(16);
  try { await storeDetail(env, token, "preview", "", ""); } catch (e) { return json({ code: 500, message: "Stockage impossible : " + String((e as Error).message).slice(0, 120) }, 500); }
  await enqueuePdf(env, token, { wizard, transcript: exchange, lang: isBilingual(wizard) ? "fr" : langOf(interviewLang(wizard)), meta: { ...interviewMeta(b.meta, wizard, token, isBilingual(wizard) ? "fr" : langOf(interviewLang(wizard))), jdText: String(wizard.job_description || b.jd || "").slice(0, 4000) } });
  return json({ code: 100, token });
}

/** Background: writes the plan (kept as a fallback for on-demand rendering), renders the PDF and stores it 24 h. */
async function buildPdfBg(env: Env, token: string, c: Omit<PlanCtx, "info">) {
  const t0 = nowMs();
  // An injected plan (admin recovery/tests) skips the model entirely: the cron only renders the PDF.
  // A retry (cron timeout, Workers AI 3046) reuses the plan already stored for this token instead of paying for a full regeneration.
  let stored: any = null;
  if (!(c as any).plan) { const row: any = await env.DB.prepare("SELECT plan FROM report_plans WHERE token = ? AND expires_at > ?").bind(token, Date.now()).first().catch(() => null); if (row?.plan) { try { const pl = JSON.parse(String(row.plan)); if (planComplete(pl)) stored = pl; } catch {} } }
  const plan: any = (c as any).plan || stored || await generatePlan(env, { ...c, info: await companyInfo(c.wizard?.company_url) } as PlanCtx);
  const contentMs = Math.round(nowMs() - t0);
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_plans (token TEXT PRIMARY KEY, plan TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)").run();
    await env.DB.prepare("INSERT OR REPLACE INTO report_plans (token, plan, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(token, JSON.stringify(plan), Date.now(), Date.now() + ttlMs(env)).run();
  } catch (e) { console.error("[frPdf] plan store", (e as Error).message); }
  let out = await pdfFromPlan(env, plan, plan.meta.role);
  // Spec v4.0 §9: a report that fails a blocking check is regenerated once (model path only) before it is stored.
  // 20 pages is the target of the full report; a very short interview (trial, test) cannot fill them, so its bar is 12 pages.
  const minPages = String(c.transcript || "").length >= 6000 ? 20 : 12;
  let failed = blocking(out, minPages);
  if (failed.length && !(c as any).plan) {
    console.error("[frPdf] blocked", token.slice(0, 6), failed.join(","));
    try { const p2 = await generatePlan(env, { ...c, info: await companyInfo(c.wizard?.company_url) } as PlanCtx); const o2 = await pdfFromPlan(env, p2, p2.meta.role); if (blocking(o2, minPages).length < failed.length) { out = o2; failed = blocking(o2); } } catch (e) { console.error("[frPdf] regenerate", (e as Error).message); }
  }
  (out as any).blocked = failed;
  out.ms = { ...(out.ms || { compose: 0, render: 0 }), content: ((c as any).plan || stored) ? 0 : contentMs, total: Math.round(nowMs() - t0) } as any;
  await storePdf(env, token, out, ttlMs(env));
  console.log("[frReport] pdf", token.slice(0, 6), out.pages, "pages", Math.round(nowMs() - t0), "ms", JSON.stringify(out.checks).slice(0, 200));
}

/** Renders the PDF from a stored plan (no LLM call) when the background build has not finished yet. */
async function renderFromPlan(env: Env, token: string): Promise<any | null> {
  const row: any = await env.DB.prepare("SELECT plan FROM report_plans WHERE token = ? AND expires_at > ?").bind(token, Date.now()).first().catch(() => null);
  if (!row?.plan) return null;
  const plan = JSON.parse(String(row.plan));
  const tr = nowMs();
  const out = await pdfFromPlan(env, plan, plan?.meta?.role || "Rapport");
  out.ms = { ...(out.ms || { compose: 0, render: 0 }), content: 0, total: Math.round(nowMs() - tr) } as any;
  await storePdf(env, token, out, ttlMs(env));
  return out;
}
