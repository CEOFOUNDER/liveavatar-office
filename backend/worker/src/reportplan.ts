/**
 * Detailed report plan (spec v2.0 §8, steps 1-2): the model writes structured JSON only; compose.ts lays it out.
 * Sections: summary + role/company context (call A), questions analysed one by one (call B), closing (call C).
 * Normalisation (lengths, scores, counts) happens here so the layout never receives invalid content.
 */
import type { Env } from "./util";
import { clean } from "./util";
import { fixDeep, lintDeep, stripTags, RULES_PROMPT } from "./langfr";
import { langOf, LANG_NAME, R, type Lang } from "./pdf/strings";
import type { Plan, PlanQuestion } from "./pdf/compose";
import { isBilingual, interviewLang, FOREIGN } from "./session";
import { LR_FR } from "./pdf/strings";

type Msg = { role: string; content: string };
const FORBID = /(expérience enrichissante|moment agréable|belle expérience|bonne prestation dans l'ensemble|n'hésitez pas)/i;

const RULES = (lang: Lang) =>
  `Règles : ${lang === "fr" ? "TOUT le texte est rédigé en français, même si l'entretien ou une partie de l'entretien s'est déroulé en anglais ; seules les citations exactes du recruteur et du candidat gardent leur langue d'origine (question « quote », preuve « evidence »)" : "écris TOUT le contenu (textes, listes, niveaux, jours « J1 ») en " + LANG_NAME[lang] + " ; consignes en français, restitution en " + LANG_NAME[lang]}; jamais l'âge, le sexe, la famille, l'origine, la santé, la religion ni aucune donnée discriminante ; ce n'est pas une décision de recrutement. ` +
  "Rien de générique : chaque affirmation renvoie à une question posée, une réponse du candidat, la fiche de poste ou l'entreprise. Aucun compliment sans preuve tirée de la transcription. " +
  "N'invente aucun chiffre ni fait : ceux du candidat seulement ; sinon écris un repère entre crochets, par exemple [X jours de délai]. Tu ne mets ni titre principal, ni Markdown, ni emoji, ni étiquette : du texte simple. " +
  "Dans les exemples de réponse (base_answer, strong_answer), tu écris à la place du candidat, sans indiquer son genre" + (lang === "fr" ? " : pas d'adjectif accordé ni de nom de fonction au féminin (prêt/prête, directrice, responsable), tourne la phrase autrement (« Je suis disponible », « Je viens de piloter »). " : ". ") + RULES_PROMPT(lang);

const _SYS = (lang: Lang) => "Vous êtes un coach de recrutement pour cadres, formé sur 30 ans de direction en finance et d'entrepreneuriat. Vous rédigez, pour le candidat, un rapport d'entretien détaillé de niveau cabinet de recrutement : direct, précis, utile. Réponds uniquement par un objet JSON valide, sans commentaire. " + RULES(lang);

export interface PlanCtx {
  wizard: any;
  transcript: string; // "Recruteur : ..." / "Candidat : ..." lines, with [mm:ss] when available
  info: string; // quick company research
  meta: { date: string; duration: string; language: string; reference: string; jdText: string };
  /** Language of the interview (spec v4.0 §2): the report and the e-mail are written in it. */
  lang?: string;
}

function ctxText(c: PlanCtx) {
  const w = c.wizard || {};
  return [
    `Candidat : ${clean(w.first_name, 40) || "candidat"}`,
    w.role && `Poste visé : ${clean(w.role, 120)}`,
    w.job_title && `Intitulé de la fiche : ${clean(w.job_title, 160)}`,
    w.seniority && `Niveau : ${clean(w.seniority, 60)}`,
    w.company_type && `Type d'entreprise : ${clean(w.company_type, 60)}`,
    w.interview_stage && `Étape : ${clean(w.interview_stage, 60)}`,
    w.skills && `Compétences à valoriser : ${clean(w.skills, 300)}`,
    w.weak && `Point à travailler : ${clean(w.weak, 200)}`,
    w.company_url && `Société visée : ${clean(String(w.company_url).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""), 80)}`,
    c.info && `Recherche rapide sur la société (source : site officiel) : ${clean(c.info, 1200)}`,
    c.meta.jdText && `Fiche de poste fournie (texte brut, peut être incomplet) : ${c.meta.jdText.slice(0, 3500)}`,
    `Date de l'entretien : ${c.meta.date} · Durée : ${c.meta.duration} · Langue : ${c.meta.language}`,
  ].filter(Boolean).join("\n");
}

const SCHEMA_A1 = `{"meta":{"role":"intitulé du poste préparé","company":"nom de la société","location":"société, lieu ou « poste à distance »","candidate":"prénom","seniority":"...","company_type":"...","stage":"...","skills":"...","focus":"...","interview_date":"...","duration":"...","language":"...","reference":"..."},
"summary":{"level":"phrase de niveau, 6 mots max","sentence":"3 phrases (90 mots) : niveau atteint et preuve","demands":["3 exigences du poste, 1 ligne"],"strengths":["3 forces, 1 ligne, avec preuve"],"priorities":["3 priorités, 1 ligne"],"axes":[{"name":"critère 1","score":2.0},{"name":"critère 2","score":2.0},{"name":"critère 3","score":2.0},{"name":"critère 4","score":2.0},{"name":"critère 5","score":2.0}],"message":"45 mots, le conseil clé à appliquer"}}`;
const SCHEMA_A2 = `{"role_data":{"company_synthesis":"2 paragraphes, 260 mots : l'entreprise et le poste vus de l'extérieur","jd_summary":"la fiche reformulée en 220 à 260 mots (missions, responsabilités, profil) ; si absente : 120 mots sur le poste type","jd_note":"une phrase si la fiche est incomplète ou absente, sinon chaîne vide","cross":["3 points de lecture croisée fiche + entretien + société, 35 mots chacun"]},
"context":{"wants":"2 paragraphes, 340 mots : ce que l'entreprise recherche et la valeur qu'elle accorde au poste","kpis":[{"kpi":"indicateur","why":"pourquoi l'entreprise le suit, 35 mots"}],"stakes":[{"stake":"enjeu","happening":"ce qui se passe sur le marché, 35 mots","imposed":"ce que cela impose au poste, 45 mots"}]},
"pitfalls":[{"pitfall":"piège observé dans cet entretien","instead":"ce qu'il faut faire à la place, 40 mots"}]}`;

const SCHEMA_LANG = (l: string) => `{"language_review":{"cefr":"A2, B1, B2, C1 ou C2","cefr_sentence":"ce qui justifie ce niveau, 45 mots, en français","expected":"niveau attendu pour ce poste, 20 mots","summary":"120 mots : impression générale, aisance à l'oral, confiance, en français","criteria":[{"name":"${LR_FR.critNames.join('", "')} dans l\'ordre, name recopié","level":"A2 à C2","evidence":"citation exacte du candidat en ${LANG_NAME[l as Lang] || l}, 25 mots"}],"priorities":["priorité 1, 40 mots","priorité 2, 40 mots","priorité 3, 40 mots"],"phrases":[{"fr":"ce qu'il faut dire en français, 20 mots","en":"la version en anglais, prête à dire, 25 mots"}]}}`;

const SCHEMA_PREPARE = `{"prepare":[{"question":"question probable non posée pendant l'entretien","why":"pourquoi elle sera posée, 75 mots","base_answer":"réponse de base, 110 mots","strong_answer":"réponse qui différencie, 135 mots reliés aux enjeux"}]}`;
const SCHEMA_CLOSE = `{"conclusion":{"synthesis":"2 paragraphes, 280 mots : niveau atteint, ce qui change la donne","strengths":["3 forces à valoriser, 1 ligne avec preuve"],"actions":["3 actions concrètes avant l'entretien réel, 40 mots chacune"],"plan":[{"day":"J1","action":"action concrète, 25 mots","result":"résultat attendu, 15 mots"}], 7 lignes J1 à J7,"message":"60 mots, le conseil clé à appliquer"}}`;
const SCHEMA_QUESTION = `{"q":{"kind":"real" ou "implicit","title":"intitulé court de 3 à 6 mots, sans numéro ni type, par exemple « Présentation du parcours »","time":"mm:ss","quote":"la question telle que le recruteur l'a formulée (pour un sujet implicite : la phrase du candidat qui l'a ouvert)","why":"pourquoi cette question est posée, 5 phrases (140 mots)","base_answer":"exemple de réponse de base, 140 mots","strong_answer":"exemple de réponse qui différencie, 220 mots, relié aux enjeux de l'entreprise","your_answer":"ce que le candidat a répondu, nettoyé, 80 à 140 mots","analysis":"lecture de la réponse, 5 phrases (150 mots)","scores":[0],"reasons":["justification 1 ligne"],"if_returns":["4 conseils pour la réponse si la question revient, 35 mots chacun"]}}`;

/** Runs a model task up to n times; returns null when every attempt failed (the part is then left out). */
async function retry<T>(fn: () => Promise<T>, n = 3): Promise<T | null> {
  for (let i = 0; i < n; i++) try { return await fn(); } catch (e) { console.warn("[frPlan] attempt", i + 1, "failed:", (e as Error).message.slice(0, 200)); }
  return null;
}
/** Runs up to 4 promise factories at a time (Workers AI and the test proxy cap concurrency). */
function runLimited<T extends readonly (() => Promise<any>)[]>(fns: T): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const out: any[] = new Array(fns.length); let i = 0;
  const worker = async () => { while (i < fns.length) { const k = i++; out[k] = await fns[k](); } };
  return Promise.all(Array.from({ length: Math.min(4, fns.length) }, worker)).then(() => out as any);
}
async function llmOnce(env: Env, messages: Msg[], maxTokens: number, json: boolean): Promise<{ text: string; finish: string }> {
  if (env.REPORT_API_URL) {
    const r = await fetch(env.REPORT_API_URL.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.REPORT_API_KEY || ""}` },
      body: JSON.stringify({ model: env.REPORT_MODEL || "gpt-4.1-mini", messages, max_completion_tokens: maxTokens, temperature: 0.45, reasoning: { effort: env.REPORT_REASONING || "low" }, ...(json ? { response_format: { type: "json_object" } } : {}) }),
    });
    const raw = await r.text(); let d: any = {}; try { d = JSON.parse(raw); } catch {}
    if ((globalThis as any).__DBG) console.log("HTTP", r.status, raw.slice(0, 300));
    if (!r.ok) throw new Error("plan api " + r.status + " " + String(d?.error?.message || raw).slice(0, 120));
    const ch = d?.choices?.[0];
    return { text: String(ch?.message?.content ?? ""), finish: String(ch?.finish_reason || "") };
  }
  const model = env.REPORT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  let out: any; try { out = await env.AI.run(model as any, { messages, max_tokens: maxTokens, temperature: 0.45, ...(json ? { response_format: { type: "json_object" } } : {}) } as any); } catch (e) {
    const m = String((e as Error).message || e);
    if (/\b4006\b|used up your daily free allocation/.test(m)) throw new Error("Quota Workers AI du plan gratuit épuisé (10 000 neurons/jour) : passer le compte Cloudflare au plan Workers Paid (5 $/mois) ou configurer REPORT_API_URL + REPORT_API_KEY (fournisseur compatible OpenAI).");
    throw e;
  }
  // Workers AI may return response_format:json_object output as an already-parsed object.
  const resp: any = out?.response;
  return { text: typeof resp === "string" ? resp : resp && typeof resp === "object" ? JSON.stringify(resp) : String(out?.choices?.[0]?.message?.content ?? ""), finish: String(out?.finish_reason ?? out?.choices?.[0]?.finish_reason ?? "") };
}

/**
 * Tolerant JSON reader for model output: strips fences and prose, escapes raw newlines and tabs
 * inside strings, drops trailing commas, and closes a truncated object at its last complete value.
 */
export function readJson(text: string): any {
  const s = String(text || "").replace(/```(?:json)?/gi, " ");
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  const raw = a >= 0 ? (b > a ? s.slice(a, b + 1) : s.slice(a)) : s;
  const cut = closeCut(raw);
  for (const t of [raw, inStr(raw), cut, inStr(cut)].flatMap((x) => [x, esc(x)]).map((x) => x.replace(/,\s*([}\]])/g, "$1"))) {
    try { return JSON.parse(t); } catch {}
  }
  return undefined;
}

/** Escapes stray backslashes (\' \x …) and control characters that JSON.parse rejects. */
function esc(raw: string): string {
  return raw.replace(/\\(?!["\\/bfnrtu])/g, "\\\\").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ");
}

/** Escapes literal newlines, tabs and carriage returns that sit inside string literals. */
function inStr(raw: string): string {
  let out = "", q = false, esc = false;
  for (const ch of raw) {
    if (esc) { out += ch; esc = false; continue; }
    if (q && ch === "\\") { out += ch; esc = true; continue; }
    if (ch === '"') q = !q;
    out += q && (ch === "\n" || ch === "\r" || ch === "\t") ? (ch === "\t" ? "\\t" : "\\n") : ch;
  }
  return out;
}

/** Keeps the longest prefix that ends on a complete value, then closes the open brackets. */
function closeCut(raw: string): string {
  const stack: string[] = []; let q = false, esc = false, safe = -1, snap: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (esc) { esc = false; continue; }
    if (q && ch === "\\") { esc = true; continue; }
    if (ch === '"') {
      q = !q;
      if (!q && !stack.length) break;
      if (!q && /[\s,}\]]/.test(raw[i + 1] ?? " ")) { safe = i; snap = [...stack]; }
      continue;
    }
    if (q) continue;
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" || ch === "]") { stack.pop(); if (!stack.length) break; safe = i; snap = [...stack]; }
    else if (ch === ",") { safe = i; snap = [...stack]; }
    else if (/[0-9a-z]/i.test(ch) && !/[0-9a-z]/i.test(raw[i + 1] ?? " ")) { safe = i; snap = [...stack]; }
  }
  if (safe < 0) return raw;
  return raw.slice(0, safe + 1).replace(/,\s*$/, "") + [...snap].reverse().map((c) => (c === "{" ? "}" : "]")).join("");
}

/** Calls the model, parses its JSON; one retry with a shorter answer if the JSON is absent or truncated. */
/** Workers AI answers "3046: Request timeout" when one generation runs longer than its limit (about 30 s): one shorter retry beats a long second attempt. */
async function llmOnceSafe(env: Env, messages: Msg[], maxTokens: number, json: boolean) {
  try { return await llmOnce(env, messages, maxTokens, json); } catch (e) {
    const m = String((e as Error).message || e);
    if (!/3046|timeout|timed out/i.test(m)) throw e;
    const shorter: Msg[] = [...messages.slice(0, -1), { role: "user", content: messages[messages.length - 1].content + "\n\nContrainte de rapidité : réponds en moins de 25 secondes, textes environ 35 % plus courts que les volumes demandés, mêmes clés." }];
    return await llmOnce(env, shorter, Math.max(700, Math.round(maxTokens * 0.65)), json);
  }
}

async function llm(env: Env, sys: string, user: string, maxTokens: number, json = true): Promise<any> {
  let messages: Msg[] = [{ role: "system", content: sys }, { role: "user", content: user }];
  let last = "", len = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await llmOnceSafe(env, messages, Math.min(3400, maxTokens + attempt * (len ? 900 : 300)), json);
    last = r.text; len = r.finish === "length";
    const ok = readJson(last);
    if (ok && typeof ok === "object" && Object.keys(ok).length) return ok;
    messages = [...messages, { role: "assistant", content: last.slice(0, 2000) }, { role: "user", content: len ? "Ta réponse a été coupée. Renvoie UNIQUEMENT un objet JSON complet et valide au même schéma, environ 20 % plus court (textes plus concis, mêmes clés)." : "Ta réponse JSON était invalide. Renvoie UNIQUEMENT un objet JSON complet et valide au même schéma, sans commentaire." }];
  }
  throw new Error("plan: JSON absent (" + last.length + " o.) début " + last.slice(0, 60).replace(/\s+/g, " ") + " … fin " + last.slice(-80).replace(/\s+/g, " "));
}

/** Mechanical fix, then one style repair by the model when lintDeep() still lists defects. */
async function polish(env: Env, base: string, task: string, obj: any, maxTokens: number, lang: Lang = "fr"): Promise<any> {
  const v = fixDeep(obj || {}, lang);
  let cur: any = v, issues = lintDeep(cur, lang);
  for (let k = 0; k < 2 && issues.length; k++) try {
    const list = issues.slice(0, 24).map((x) => `- ${x.rule} (${x.hint}) : « ${x.text} »`).join("\n");
    const r = await llm(env, _SYS(lang), `${base}\n\nTâche ${task}. Corrige le style du JSON ci-dessous. Mêmes clés, même schéma, même contenu et mêmes volumes de mots ; réécris seulement les passages fautifs. Ne supprime aucune clé.\nDéfauts :\n${list}\nJSON à corriger :\n${JSON.stringify(cur).slice(0, 14000)}`, Math.min(3400, maxTokens + 200));
    const n = fixDeep(r, lang), ni = lintDeep(n, lang);
    if (ni.length < issues.length && Object.keys(n || {}).length >= Object.keys(cur || {}).length) { cur = n; issues = ni; }
  } catch { break; }
  return cur;
}

const _arr = (v: any, n: number, lang: Lang = "fr") => (Array.isArray(v) ? v : []).map((x) => stripTags(clean(typeof x === "string" ? x : x?.text ?? "", 600), lang)).filter(Boolean).slice(0, n);
const _txt = (v: any, n = 1500, lang: Lang = "fr") => stripTags(clean(typeof v === "string" ? v : "", n), lang);
const score = (v: any) => { const n = Number(String(v).replace(",", ".")); return Math.max(1, Math.min(5, Number.isFinite(n) ? Math.round(n * 2) / 2 : 2.5)); };

export function normalizeQuestion(q: any, i: number, lang: Lang = "fr"): PlanQuestion | null {
  const txt = (v: any, n = 1500) => _txt(v, n, lang);
  if (!q || typeof q !== "object") return null;
  const quote = txt(q.quote, 500);
  if (!quote) return null;
  const sc = Array.isArray(q.scores) ? q.scores.slice(0, 5).map(score) : [];
  while (sc.length < 5) sc.push(2.5);
  const reasons = Array.isArray(q.reasons) ? q.reasons.slice(0, 5).map((r: any) => txt(r, 200)) : [];
  while (reasons.length < 5) reasons.push("");
  return {
    kind: q.kind === "implicit" ? "implicit" : "real",
    title: txt(q.title, 110) || `Question ${i + 1}`,
    time: txt(q.time, 12) || "0:00",
    quote,
    why: txt(q.why, 1200), base_answer: txt(q.base_answer, 1200), strong_answer: txt(q.strong_answer, 1600),
    your_answer: txt(q.your_answer, 1500), analysis: txt(q.analysis, 1200),
    scores: sc, reasons, if_returns: Array.isArray(q.if_returns) ? q.if_returns.slice(0, 4).map((x: any) => txt(x, 300)) : [],
  };
}

function paragraphs(t: string) {
  return t.split(/\n\s*\n/).map((s) => clean(s, 4000)).filter(Boolean);
}

/** A stored plan is reused on a retry only when its questions are complete (no empty labels in the report). */
export function planComplete(pl: any): boolean {
  const qs = Array.isArray(pl?.questions) ? pl.questions : [];
  const ok = (x: any) => !!x && ["analysis", "your_answer", "base_answer", "strong_answer"].every((k) => String(x[k] ?? "").trim().length > 40);
  return qs.filter(ok).length >= 3;
}
export async function generatePlan(env: Env, c: PlanCtx): Promise<Plan> {
  const rev = isBilingual(c.wizard || {}) ? interviewLang(c.wizard || {}) : "";
  // Bilingual mode: the report is always French (the foreign language is assessed in its own section).
  const lang: Lang = rev ? "fr" : langOf(c.lang || c.wizard?.language);
  const sys = _SYS(lang);
  const txt = (v: any, n = 1500) => _txt(v, n, lang);
  const arr = (v: any, n: number) => _arr(v, n, lang);
  const RS = R[lang];
  const critLine = RS.criteria.join(", ");
  const ctx = ctxText(c);
  const tr = c.transcript.slice(0, 16000);
  const biNote = rev ? `\n\nCe test évalue le niveau d'${FOREIGN[rev]} : les réponses en ${LANG_NAME[rev as Lang] || rev} servent à cette évaluation. Le rapport reste entièrement rédigé en français ; les citations du candidat restent dans leur langue.` : "";
  const base = `${ctx}${biNote}\n\nÉchanges de l'entretien (chronologiques, horodatés) :\n${tr}`;
  // Task A is split in two calls (A1: meta + summary, A2: role/company context + pitfalls): one call for both
  // sections reached the output limit and the JSON was cut mid-string.
  const pA = () => llm(env, sys, `${base}\n\nTâche A1. Méta-données et résumé d'une page du rapport. Schéma (clés exactes, texte simple) :\n${SCHEMA_A1}\n` +
    `summary.axes reprend les 5 critères dans l'ordre (${critLine}),  notes cohérentes avec les questions (niveau réellement observé, de 1 à 5 par pas de 0,5). ${c.wizard?.first_name ? "Prénom du candidat : " + clean(c.wizard.first_name, 40) + "." : ""}${rev ? " Ce test évalue aussi le niveau d'anglais : summary.sentence commence par une phrase de 18 mots donnant le niveau estimé (par exemple « Niveau d'anglais estimé : B2, … »)." : ""}`, 1600);
  const pA2 = () => llm(env, sys, `${base}\n\nTâche A2. Description du poste et données partagées, contexte de l'entreprise. Schéma (clés exactes, texte simple) :\n${SCHEMA_A2}\n` +
    `Exigences de volume (1 600 mots au total) : role_data.company_synthesis 260 mots ; context.wants 340 mots ; context.kpis 5 lignes ; context.stakes 5 lignes ; pitfalls 5 lignes (1 600 mots au total).`, 3000);
  const pD = () => llm(env, sys, `${base}\n\nTâche D. 5 questions probables pour ce poste qui n'ont PAS été posées pendant l'entretien (75 mots par champ « why », 110 mots « base_answer », 135 mots « strong_answer » ; 1 600 mots au total). Schéma :\n${SCHEMA_PREPARE}`, 3200);
  const pF = () => { if (!rev) return Promise.resolve(null); const ln = LANG_NAME[rev as Lang] || rev; return llm(env, sys, `${base}\n\nTâche F. Évaluation du niveau d'${FOREIGN[rev]}. L'entretien s'est déroulé en français et en ${ln}. Évalue UNIQUEMENT les réponses du candidat données en ${ln}, au regard d'un cadre qui présente sa candidature à l'international. Barème CECRL A2 à C2 ; un francophone moyen se situe entre B1 et B2. 5 critères, EXACTEMENT 3 priorités distinctes (un objet par priorité), et 5 phrases clés du poste (un champ phrases de 5 objets), tirées de la fiche de poste et des questions posées. Schéma :\n${SCHEMA_LANG(rev)}`, 2200); };
  const pE = () => llm(env, sys, `${base}\n\nTâche E. Conclusion du rapport (900 mots au total). Schéma :\n${SCHEMA_CLOSE}\nExigences : plan sur 7 jours, J1 à J7.`, 2400);
  const idx = await retry(() => llm(env, sys, `${base}\n\nTâche B. Liste d'abord, sans analyse, les questions à analyser : {"real":[{"title":"Question 1 — intitulé court","time":"mm:ss","quote":"question exacte du recruteur"}],"implicit":[{"title":"Sujet implicite — intitulé court","time":"mm:ss","quote":"phrase exacte du candidat qui ouvre le sujet"}]}. « real » = questions réellement posées par le recruteur (au plus 3, y compris l'ouverture) ; « implicit » = jusqu'à 4 sujets importants traités par le candidat sans question, un par sujet : présentation ou parcours, réalisation chiffrée, échec ou apprentissage, projet ou motivation. Horodatage mm:ss depuis le début de l'entretien.`, 1200), 4);
  if (!idx) throw new Error("plan: index des questions illisible");
  const list: { kind: string; title: string; time: string; quote: string }[] = [
    ...(Array.isArray(idx?.real) ? idx.real.slice(0, 3) : []).map((q: any) => ({ kind: "real", title: txt(q?.title, 110), time: txt(q?.time, 10), quote: txt(q?.quote, 400) })),
    ...(Array.isArray(idx?.implicit) ? idx.implicit.slice(0, 4) : []).map((q: any) => ({ kind: "implicit", title: txt(q?.title, 110), time: txt(q?.time, 10), quote: txt(q?.quote, 400) })),
  ].filter((q) => q.quote.length > 5);
  if (!list.length) throw new Error("plan: aucune question");
  const qreq = (q: typeof list[number]) => `Schéma :\n${SCHEMA_QUESTION}\nkind « ${q.kind} », title « ${q.title} », time « ${q.time} », quote = « ${q.quote} ». ` +
    `Exigences : 800 à 950 mots au total ; scores = 5 notes de 1 à 5 par pas de 0,5 dans l'ordre : ${critLine} ; sois exigeant et cohérent (une réponse sans chiffre ne dépasse pas 2,5 au critère 2).`;
  const qcall = (q: typeof list[number], i: number) => () => llm(env, sys, `${base}\n\nTâche C${i + 1}. Analyse UNIQUEMENT ${q.kind === "real" ? "la question posée par le recruteur" : "le sujet implicite ouvert par cette phrase du candidat"} : « ${q.quote} ». ${qreq(q)}`, 2600);
  // Short retry when a question analysis fails or returns empty labels (Workers AI 3046 timeouts on long answers).
  const qcallShort = (q: typeof list[number], i: number) => () => llm(env, sys, `${base}\n\nTâche C${i + 1}. Analyse UNIQUEMENT ${q.kind === "real" ? "la question posée par le recruteur" : "le sujet implicite ouvert par cette phrase du candidat"} : « ${q.quote} ». ${qreq(q)} Exigences réduites : 450 à 550 mots au total, phrases directes.`, 1800);
  const [a0, d0, e0, a20, ...rawQ0] = await runLimited([pA, pD, pE, pA2, ...list.map(qcall)].map((f) => () => retry(f, 3)));
  const [a, d, f, e, a2, ...rawQ] = await runLimited([
    async () => (await retry(() => polish(env, base, "A1", a0 || {}, 1600, lang), 2)) || a0 || {}, async () => (await retry(() => polish(env, base, "D", d0 || {}, 3200, lang), 2)) || d0 || {}, async () => { const f1 = await retry(pF, 3); if (!f1 || (f1?.language_review?.criteria || []).length >= 4) return f1; return (await retry(pF, 2)) || f1; }, async () => (await retry(() => polish(env, base, "E", e0 || {}, 2400, lang), 2)) || e0 || {}, async () => (await retry(() => polish(env, base, "A2", a20 || {}, 3000, lang), 2)) || a20 || {},
    ...list.map((q, i) => async () => {
      const r = (await retry(async () => polish(env, base, `C${i + 1}`, rawQ0[i] || (await qcall(q, i)), 2600, lang), 2)) || rawQ0[i];
      const ok = (x: any) => !!x?.q && ["analysis", "your_answer", "base_answer", "strong_answer", "why"].every((k) => String(x.q[k] ?? "").trim().length > 40);
      if (ok(r)) return r;
      return (await retry(qcallShort(q, i), 2)) || r || null;
    }),
  ]);
  // A question whose model call failed leaves empty labels on the page: it is dropped, and a plan with fewer than 3 full questions is retried.
  const full = (x: any) => !!x && ["analysis", "your_answer", "base_answer", "strong_answer", "why"].every((k) => String(x[k] ?? "").trim().length > 40);
  const qs = rawQ.map((r: any, i: number) => normalizeQuestion({ ...(r?.q || {}), kind: list[i].kind, title: txt(r?.q?.title, 110) || list[i].title, time: txt(r?.q?.time, 12) || list[i].time, quote: txt(r?.q?.quote, 500) || list[i].quote }, i, lang)).filter(full) as PlanQuestion[];
  if (qs.length < 3) throw new Error(`plan: questions incomplètes (${qs.length} sur ${list.length})`);
  const m = a?.meta || {};
  const w = c.wizard || {};
  const plan: Plan = {
    meta: {
      role: txt(m.role, 120) || clean(w.role, 80), company: txt(m.company, 80), location: txt(m.location, 120), candidate: txt(m.candidate, 40) || clean(w.first_name, 40),
      seniority: txt(m.seniority, 80), company_type: txt(m.company_type, 80), stage: txt(m.stage, 80), skills: txt(m.skills, 200), focus: txt(m.focus, 120),
      interview_date: txt(m.interview_date, 80) || c.meta.date, duration: txt(m.duration, 60) || c.meta.duration, language: rev ? `Français et ${FOREIGN[rev] || rev}` : (txt(m.language, 40) || c.meta.language), reference: c.meta.reference, lang,
    },
    summary: {
      overall: 0, level: txt(a?.summary?.level, 80), sentence: txt(a?.summary?.sentence, 700),
      demands: arr(a?.summary?.demands, 3), strengths: arr(a?.summary?.strengths, 3), priorities: arr(a?.summary?.priorities, 3),
      axes: RS.criteria.map((n, i) => ({ name: n, score: score(a?.summary?.axes?.[i]?.score ?? qs.reduce((s, q) => s + q.scores[i], 0) / qs.length) })),
      message: txt(a?.summary?.message, 450),
    },
    role_data: { company_synthesis: paragraphs(txt(a2?.role_data?.company_synthesis, 2500)).join("\n\n"), jd_summary: txt(a2?.role_data?.jd_summary, 2000), jd_note: txt(a2?.role_data?.jd_note, 300), cross: arr(a2?.role_data?.cross, 3) },
    context: {
      wants: paragraphs(txt(a2?.context?.wants, 2500)).join("\n\n"),
      kpis: (Array.isArray(a2?.context?.kpis) ? a2.context.kpis : []).slice(0, 6).map((k: any) => ({ kpi: txt(k?.kpi, 160), why: txt(k?.why, 300) })).filter((k: any) => k.kpi),
      stakes: (Array.isArray(a2?.context?.stakes) ? a2.context.stakes : []).slice(0, 6).map((k: any) => ({ stake: txt(k?.stake, 160), happening: txt(k?.happening, 300), imposed: txt(k?.imposed, 300) })).filter((k: any) => k.stake),
      fit: txt(a2?.context?.fit, 700),
    },
    reading_guide: RS.guideText,
    questions: qs.slice(0, 5),
    prepare: (Array.isArray(d?.prepare) ? d.prepare : []).slice(0, 5).map((p: any) => ({ question: txt(p?.question, 200), why: txt(p?.why, 600), base_answer: txt(p?.base_answer, 900), strong_answer: txt(p?.strong_answer, 1200) })).filter((p: any) => p.question.length > 5 && p.why.length > 30 && p.base_answer.length > 60),
    pitfalls: (Array.isArray(a2?.pitfalls) ? a2.pitfalls : []).slice(0, 6).map((p: any) => ({ pitfall: txt(p?.pitfall, 300), instead: txt(p?.instead, 300) })).filter((p: any) => p.pitfall),
    conclusion: {
      synthesis: paragraphs(txt(e?.conclusion?.synthesis, 2500)).join("\n\n"), strengths: arr(e?.conclusion?.strengths, 3), actions: arr(e?.conclusion?.actions, 3),
      plan: (Array.isArray(e?.conclusion?.plan) ? e.conclusion.plan : []).slice(0, 7).map((x: any) => ({ day: txt(x?.day, 20), action: txt(x?.action, 300), result: txt(x?.result, 200) })).filter((x: any) => x.action),
      message: txt(e?.conclusion?.message, 450),
    },
    annex: annexOf(c.transcript),
    ...(rev && f ? { language_review: normalizeLang(f, lang) } : {}),
  };
  if (!plan.summary.sentence || !plan.questions.length) throw new Error("plan: incomplet");
  if (rev && englishShare(plan) > 0.3) {
    // The model drifts to English when the transcript is mostly English: one deterministic translation pass.
    try {
      const r = await llm(env, sys, `Tâche G. Traduis en français TOUS les textes du JSON ci-dessous, sauf les citations exactes du recruteur et du candidat (champs « quote » des questions et « evidence » du niveau d'${FOREIGN[rev]}, et champs « annex »), qui restent inchangés. Mêmes clés, même schéma, mêmes volumes de mots, niveaux CECRL, notes et identifiants inchangés. JSON :\n${JSON.stringify({ meta: plan.meta, summary: plan.summary, role_data: plan.role_data, context: plan.context, questions: plan.questions.map((q) => ({ title: q.title, why: q.why, base_answer: q.base_answer, strong_answer: q.strong_answer, analysis: q.analysis, reasons: q.reasons, if_returns: q.if_returns })), prepare: plan.prepare, pitfalls: plan.pitfalls, conclusion: plan.conclusion, language_review: plan.language_review })}`, 12000);
      mergeFr(plan, r);
    } catch (e) { console.error("[frPlan] fr pass", (e as Error).message); }
  }
  if (plan.language_review) {
    // Headline level and summary sentence must agree (the median of the five criteria wins).
    const c = plan.language_review.cefr;
    if (c) plan.summary.sentence = plan.summary.sentence.replace(/(niveau d'anglais estimé\s*:\s*)(A1|A2|B1|B2|C1|C2)/i, `$1${c}`);
    if (plan.language_review.criteria.length < 3) delete (plan as any).language_review;
  }
  plan.summary.sentence = plan.summary.sentence.replace(FORBID, "").trim() || plan.summary.sentence;
  plan.conclusion.message = plan.conclusion.message.replace(FORBID, "").trim() || plan.conclusion.message;
  return fixDeep(plan, lang);
}

const FR_W = /\b(le|la|les|des|une|un|est|et|du|dans|pour|avec|qui|vous|votre|ce|cette|sur|par|au|aux|son|sa|ses|pas|plus)\b/gi;
const EN_W = /\b(the|and|of|to|with|for|that|this|your|you|is|are|be|was|has|have|not|will)\b/gi;
const strings = (v: any, out: string[] = []): string[] => { if (typeof v === "string") out.push(v); else if (Array.isArray(v)) v.forEach((x) => strings(x, out)); else if (v && typeof v === "object") Object.values(v).forEach((x) => strings(x, out)); return out; };
/** Share of long text fields written in English (bilingual mode guard). */
export function englishShare(plan: any) {
  const { quote: _q, annex: _a, evidence: _e, ...rest } = plan || {};
  const qs = (rest.questions || []).map((q: any) => { const { quote, ...r } = q; return r; });
  const t = strings({ ...rest, questions: qs, lr: rest.language_review ? rest.language_review.criteria.map((c: any) => ({ ...c, evidence: "" })) : undefined }).filter((x) => x.length > 40);
  if (!t.length) return 0;
  const en = t.filter((x) => { const e = (x.match(EN_W) || []).length, f = (x.match(FR_W) || []).length; return e > 2 && e > f * 1.2; }).length;
  return en / t.length;
}
function mergeFr(plan: any, r: any) {
  const c = (v: any, d = 2000) => (typeof v === "string" && v.trim() ? clean(v, d) : null);
  const m = r?.meta || {};
  for (const k of ["role", "company", "location", "seniority", "company_type", "stage", "skills", "focus"]) if (c(m[k], 300)) plan.meta[k] = c(m[k], 300);
  const sm = r?.summary || {};
  for (const k of ["level", "sentence", "message"]) if (c(sm[k], 900)) plan.summary[k] = clean(sm[k], k === "level" ? 80 : 700);
  for (const k of ["demands", "strengths", "priorities"]) if (Array.isArray(sm[k])) plan.summary[k] = _arr(sm[k], 3, "fr");
  const rd = r?.role_data || {}; for (const k of ["company_synthesis", "jd_summary", "jd_note"]) if (c(rd[k], 3000)) plan.role_data[k] = clean(rd[k], k === "company_synthesis" ? 2500 : 2000);
  if (Array.isArray(rd.cross)) plan.role_data.cross = _arr(rd.cross, 3, "fr");
  const cx = r?.context || {};
  if (c(cx.wants, 3000)) plan.context.wants = paragraphs(clean(cx.wants, 2500)).join("\n\n");
  if (c(cx.fit, 900)) plan.context.fit = clean(cx.fit, 700);
  if (Array.isArray(cx.kpis) && cx.kpis.length) plan.context.kpis = cx.kpis.slice(0, 6).map((k: any) => ({ kpi: clean(k?.kpi, 160), why: clean(k?.why, 300) })).filter((k: any) => k.kpi);
  if (Array.isArray(cx.stakes) && cx.stakes.length) plan.context.stakes = cx.stakes.slice(0, 6).map((k: any) => ({ stake: clean(k?.stake, 160), happening: clean(k?.happening, 300), imposed: clean(k?.imposed, 300) })).filter((k: any) => k.stake);
  (Array.isArray(r?.questions) ? r.questions : []).forEach((q: any, i: number) => {
    const pq = plan.questions[i]; if (!pq) return;
    for (const k of ["title", "why", "base_answer", "strong_answer", "analysis"]) if (c(q?.[k], 2600)) pq[k] = clean(q[k], k === "title" ? 110 : 2600);
    if (Array.isArray(q?.reasons) && q.reasons.length === 5) pq.reasons = q.reasons.map((x: any) => clean(x, 600));
    if (Array.isArray(q?.if_returns) && q.if_returns.length) pq.if_returns = _arr(q.if_returns, 4, "fr");
  });
  (Array.isArray(r?.prepare) ? r.prepare : []).forEach((p: any, i: number) => { const pp = plan.prepare[i]; if (!pp) return; for (const k of ["question", "why", "base_answer", "strong_answer"]) if (c(p?.[k], 1300)) pp[k] = clean(p[k], 1200); });
  (Array.isArray(r?.pitfalls) ? r.pitfalls : []).forEach((p: any, i: number) => { const pp = plan.pitfalls[i]; if (!pp) return; for (const k of ["pitfall", "instead"]) if (c(p?.[k], 400)) pp[k] = clean(p[k], 300); });
  const co = r?.conclusion || {};
  if (c(co.synthesis, 3000)) plan.conclusion.synthesis = paragraphs(clean(co.synthesis, 2500)).join("\n\n");
  for (const k of ["strengths", "actions"]) if (Array.isArray(co[k])) plan.conclusion[k] = _arr(co[k], 3, "fr");
  if (c(co.message, 600)) plan.conclusion.message = clean(co.message, 450);
  if (Array.isArray(co.plan)) co.plan.slice(0, 7).forEach((x: any, i: number) => { const px = plan.conclusion.plan[i]; if (px) { if (c(x?.action, 400)) px.action = clean(x.action, 300); if (c(x?.result, 300)) px.result = clean(x.result, 200); } });
  const lr = r?.language_review, pl = plan.language_review;
  if (lr && pl) {
    for (const k of ["cefr_sentence", "expected", "summary"]) if (c(lr[k], 1300)) pl[{ cefr_sentence: "sentence", expected: "expected", summary: "summary" }[k as "summary"]] = clean(lr[k], 1200);
    if (Array.isArray(lr.priorities) && lr.priorities.length) pl.priorities = _arr(lr.priorities, 3, "fr");
    if (Array.isArray(lr.phrases) && lr.phrases.length >= 3 && !(pl.phrases || []).length) pl.phrases = lr.phrases.slice(0, 5).map((x: any) => ({ fr: clean(x?.fr, 300), en: clean(x?.en, 300) })).filter((x: any) => x.fr && x.en);
  }
}

/** Section "Niveau d'anglais" (bilingual mode): CEFR level, five criteria with a quote, three priorities. */
function normalizeLang(f: any, lang: Lang) {
  const r = f?.language_review || f || {};
  const txt = (v: any, n = 600) => _txt(v, n, lang);
  const cefr = (txt(r.cefr, 8).toUpperCase().match(/\b(C2|C1|B2|B1|A2|A1)\b/) || [""])[0];
  const crit = (Array.isArray(r.criteria) ? r.criteria : []).slice(0, 5).map((c: any, i: number) => ({
    name: LR_FR.critNames[i] || txt(c?.name, 60), level: (txt(c?.level, 8).toUpperCase().match(/\b(C2|C1|B2|B1|A2|A1)\b/) || [""])[0], evidence: txt(c?.evidence, 300),
  })).filter((c: any) => c.evidence || c.level);
  // The headline level is the median of the five criteria (deterministic, consistent with the table).
  const ORD = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const lv = crit.map((c: any) => ORD.indexOf(c.level)).filter((x: number) => x >= 0).sort((a, b) => a - b);
  const med = lv.length ? ORD[lv[Math.floor(lv.length / 2)]] : cefr;
  let pr = Array.isArray(r.priorities) ? r.priorities.map((x: any) => clean(x, 400)).filter(Boolean) : [];
  if (pr.length < 3 && pr.length) pr = pr.join(" ").split(/(?<=[.!?])\s+(?=[A-ZÉÀ])/).filter((x) => x.length > 15).slice(0, 3);
  const phrases = (Array.isArray(r.phrases) ? r.phrases : []).slice(0, 5).map((x: any) => ({ fr: txt(x?.fr, 300), en: txt(x?.en, 300) })).filter((x: any) => x.fr && x.en);
  return { cefr: med, sentence: txt(r.cefr_sentence, 600), expected: txt(r.expected, 300), summary: txt(r.summary, 1200), criteria: crit, priorities: pr.slice(0, 3), phrases };
}

/** Annex: transcript lines with mm:ss when present, in any of the five languages ("[mm:ss] Recruteur : ...", "Interviewer: ..."). */
const SPEAKER = "(Recruteur|Candidat|Interviewer|Candidate|Entrevistador|Candidato|Interviewer|Kandidat|Intervistatore)";
function annexOf(t: string) {
  const r1 = new RegExp("^\\[?(\\d{1,2}:\\d{2})\\]?\\s*" + SPEAKER + "\\s*[:,\\u2013\\u2014-]\\s*(.+)$");
  const r2 = new RegExp("^" + SPEAKER + "\\s*[:,\\u2013\\u2014-]\\s*(.+)$");
  return t.split(/\r?\n/).map((l) => {
    const m = r1.exec(l.trim());
    if (m) return { time: m[1], who: m[2], text: clean(m[3], 1500) };
    const m2 = r2.exec(l.trim());
    return m2 ? { time: "", who: m2[1], text: clean(m2[2], 1500) } : null;
  }).filter(Boolean).slice(0, 80) as { time: string; who: string; text: string }[];
}
