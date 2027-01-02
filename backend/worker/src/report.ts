/**
 * E-mail compte rendu (zero retention): reads the LiveAvatar transcripts, writes the free top-5 report
 * with Cloudflare Workers AI and sends it with Resend. Nothing is stored.
 */
import type { Env } from "./util";
import { LV, clean, clientIp, json, body, escapeHtml } from "./util";
import { readReportToken } from "./session";
import { allow, companyInfo } from "./session";

const SYSTEM =
  "Vous êtes un coach de recrutement pour cadres, formé sur 30 ans de direction en finance. Rédigez en français, vouvoiement (même si l'entretien s'est déroulé dans une autre langue), le compte rendu gratuit de cette pratique d'entretien d'embauche : bienveillant, direct et concret. " +
  "N'évoquez jamais l'âge, le sexe, la famille, l'origine, la santé, la religion ou toute donnée discriminante. Ce n'est pas une décision de recrutement. " +
  "Appuyez-vous sur les questions du recruteur ET les réponses du candidat (lignes « Recruteur : » et « Candidat : »). " +
  "Format Markdown, 140 mots maximum, aucun titre principal : 1) une phrase d'ensemble ; 2) la ligne « **Vos 5 points prioritaires à travailler** » suivie d'EXACTEMENT cinq lignes commençant par « - », une seule action concrète par ligne, chacune citant entre guillemets un court extrait d'une vraie réponse du candidat " +
  "(si la transcription est courte, complétez avec les réflexes attendus au niveau visé) ; 3) une phrase finale d'encouragement. Pas de notes, pas de tableau, pas d'autres sections.";

import { lastWebhookEvent } from "./resendwh";
export function bilanMessages(wizard: any = {}, transcriptText: string, info = "") {
  const w = wizard || {};
  const ctx = [
    w.role && `Poste visé : ${clean(w.role, 80)}`,
    w.seniority && `Niveau : ${clean(w.seniority, 40)}`,
    w.company_type && `Type d'entreprise : ${clean(w.company_type, 40)}`,
    w.interview_stage && `Étape : ${clean(w.interview_stage, 40)}`,
    w.skills && `Compétences visées : ${clean(w.skills, 300)}`,
    w.language && `Langue : ${clean(w.language, 10)}`,
    w.company_url && `Société visée (lien) : ${clean(String(w.company_url).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""), 80)}`,
    info && `Recherche rapide sur la société : ${clean(info, 600)}`,
    w.job_description && `Fiche de poste fournie : ${clean(w.job_description, 600)}`,
  ].filter(Boolean).join(" · ");
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Candidat : ${clean(w.first_name, 40) || "candidat"}. ${ctx || "Poste : cadre"}.\n\nÉchanges de l'entretien (chronologiques) :\n${transcriptText.slice(0, 14000)}`,
    },
  ];
}

/** Counts the priority bullets; the free report must always list exactly five. */
export function priorityCount(md: string) {
  const lines = String(md || "").split(/\r?\n/);
  const i = lines.findIndex((l) => /5 points prioritaires/i.test(l));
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
async function shortReport(env: Env, messages: { role: string; content: string }[]) {
  const first = await writeReport(env, messages);
  if (priorityCount(first) === 5) return first;
  const retry = await writeReport(env, [
    ...messages,
    { role: "assistant", content: first },
    { role: "user", content: "Le compte rendu doit contenir EXACTEMENT cinq lignes commençant par « - » sous « Vos 5 points prioritaires à travailler ». Réécris-le entièrement en respectant ce format, 140 mots maximum, sans titre principal." },
  ]).catch(() => "");
  return priorityCount(retry) === 5 || (retry && Math.abs(priorityCount(retry) - 5) < Math.abs(priorityCount(first) - 5)) ? retry : first;
}

export function bilanHtml(name: string, md: string) {
  const rows: string[] = [];
  let h = escapeHtml(md);
  h = h.replace(/^\|(.+)\|\s*\n\|[-|: ]+\|\s*\n((?:\|.*\|\s*\n?)+)/gm, (_m, head: string, b: string) => {
    const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => `<td style="padding:6px 10px;border:1px solid #e2d6b8">${c.trim()}</td>`).join("");
    rows.push(`<table style="border-collapse:collapse;margin:8px 0"><tr style="background:#f2b544;color:#1a1a1a">${cells(head)}</tr>${b.trim().split("\n").map((r) => `<tr>${cells(r)}</tr>`).join("")}</table>`);
    return `\u0000${rows.length - 1}\u0000`;
  });
  h = h
    .replace(/^###? (.*)$/gm, "<h3>$1</h3>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>")
    .replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>")
    .replace(/\n{2,}/g, "<p></p>");
  h = h.replace(/\u0000(\d+)\u0000/g, (_s, i: string) => rows[+i]).replace(/<p><\/p>/g, "</p><p>");
  const note = "Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Rien n'a été conservé : le compte rendu a été rédigé puis envoyé, aucune donnée n'est gardée de notre côté.";
  const more = `Pour aller plus loin, le rapport détaillé de cet entretien (notes par axe, réponses réécrites) est disponible sur demande auprès de Gilles Bonelli : <a href="https://www.linkedin.com/in/gilles-bonelli-fcca-7181b12/">LinkedIn</a>.`;
  return `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#222;max-width:640px;margin:auto;line-height:1.5;padding:16px">
<p>Bonjour ${escapeHtml(name)},</p><p>Voici le compte rendu de votre entraînement d'entretien de cadre :</p><div>${h}</div>
<p style="color:#666;font-size:13px">${note}</p><p style="color:#666;font-size:13px">${more}</p>
<p style="color:#666;font-size:13px">Gilles Bonelli, FCCA, AI Coach Entretien Cadre</p></body></html>`;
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

export async function handleReport(req: Request, env: Env): Promise<Response> {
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
    const md = await shortReport(env, bilanMessages(b.wizard || {}, full, await companyInfo(b.wizard?.company_url)));
    if (!md) return json({ code: 502, message: "Le compte rendu n'a pas pu être rédigé. Réessayez." }, 502);
    const name = clean(b.wizard?.first_name, 40) || "vous";
    if (!env.RESEND_API_KEY || !t.e) return json({ code: 100, sent: false, markdown: md });
    const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.REPORT_FROM || "Gilles Bonelli <onboarding@resend.dev>", to: [t.e], subject: "Votre compte rendu d'entretien de cadre", html: bilanHtml(name, md) }),
    });
    const body: any = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = String(body?.message || body?.name || "").slice(0, 200);
      console.error("[frReport] resend refused", r.status, why);
      return json({ code: 100, sent: false, markdown: md, email_error: why || "refusé" });
    }
    return json({ code: 100, sent: true, email_id: String(body?.id || ""), markdown: md });
  } catch (e) {
    console.error("[frReport] failed", (e as Error).message);
    return json({ code: 502, message: "Le compte rendu n'a pas pu être envoyé. Réessayez.", ...((env as any).FR_DEBUG ? { debug: String((e as Error).message).slice(0, 300) } : {}) }, 502);
  }
}
