/**
 * E-mail compte rendu (zero retention): reads the LiveAvatar transcripts, writes the free top-5 report
 * with Cloudflare Workers AI and sends it with Resend. Nothing is stored.
 */
import type { Env } from "./util";
import { LV, clean, clientIp, json, body, escapeHtml } from "./util";
import { readReportToken } from "./session";
import { allow } from "./session";

const SYSTEM =
  "Vous êtes un coach de recrutement pour cadres, formé sur 30 ans de direction en finance. Rédigez en français, vouvoiement, le compte rendu gratuit de cette pratique d'entretien d'embauche : bienveillant, direct et concret. " +
  "N'évoquez jamais l'âge, le sexe, la famille, l'origine, la santé, la religion ou toute donnée discriminante. Ce n'est pas une décision de recrutement. " +
  "Format Markdown, 140 mots maximum : 1) une phrase d'ensemble ; 2) « Vos 5 points prioritaires à travailler » : exactement cinq puces, une seule action concrète par puce, chacune s'appuyant sur une vraie réponse du candidat " +
  "(si la transcription est courte, complétez avec les réflexes attendus au niveau visé) ; 3) une phrase finale d'encouragement. Pas de notes, pas de tableau, pas d'autres sections.";

export function bilanMessages(wizard: any = {}, transcriptText: string) {
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Candidat : ${clean(wizard.first_name, 40) || "candidat"}. Poste visé : ${clean(wizard.role, 80) || "cadre"}. Étape : ${clean(wizard.interview_stage, 40) || "direction"}.\n\nTranscription de l'entretien :\n${transcriptText.slice(0, 14000)}`,
    },
  ];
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
  const model = env.REPORT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const out: any = await env.AI.run(model as any, { messages, max_tokens: 700, temperature: 0.4 } as any);
  return String(out?.response ?? out?.choices?.[0]?.message?.content ?? "").trim();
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

/** Admin only: delivery status of a sent report (Resend GET /emails/{id}). */
export async function emailStatus(env: Env, id: string) {
  if (!env.RESEND_API_KEY || !/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
  const r = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) return json({ code: 502, message: String(d?.message || "Resend indisponible").slice(0, 200) }, 502);
  return json({ code: 100, id: d.id, to: d.to, last_event: d.last_event, created_at: d.created_at });
}

export async function handleReport(req: Request, env: Env): Promise<Response> {
  const b = await body(req);
  const t = await readReportToken(env, String(b.report_token || ""));
  if (!t || !Array.isArray(t.s)) return json({ code: 403, message: "Lien de compte rendu invalide ou expiré." }, 403);
  if ((await allow(env, clientIp(req), 200, "rep")) === "rate") return json({ code: 429, message: "Trop de demandes aujourd'hui." }, 429);
  try {
    const text = await transcriptText(env, t.s);
    if (text.length < 40) return json({ code: 409, message: "L'entretien était trop court pour rédiger un compte rendu." }, 409);
    const md = await writeReport(env, bilanMessages(b.wizard || {}, text));
    if (!md) return json({ code: 502, message: "Le compte rendu n'a pas pu être rédigé. Réessayez." }, 502);
    const name = clean(b.wizard?.first_name, 40) || "vous";
    if (!env.RESEND_API_KEY || !t.e) return json({ code: 100, sent: false, markdown: md });
    const r = await fetch("https://api.resend.com/emails", {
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
    return json({ code: 502, message: "Le compte rendu n'a pas pu être envoyé. Réessayez." }, 502);
  }
}
