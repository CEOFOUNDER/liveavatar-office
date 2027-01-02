/**
 * AI Coach Entretien Cadre: creates a LiveAvatar FULL session in French from the wizard.
 * Zero retention: nothing about the interview is written; the report token is a signed, stateless value.
 */
import type { Env } from "./util";
import { LV, DEFAULT_AGENT, DEFAULT_AVATAR, clean, cleanEmail, firstName, json, hmac, b64urlEncode, b64urlDecode, b64urlFromBytes, sameText, clientIp, body, toMin } from "./util";
import { reserveMinutes, releaseReservation, attachSession } from "./minutes";

const LANGS: Record<string, string> = { fr: "Français", en: "English", es: "Español", de: "Deutsch", it: "Italiano" };
/** Per-session language lock (context v1.6 reads ${language_lock} as its last, highest-priority instruction). */
const LANGUAGE_LOCK: Record<string, string> = {
  fr: "Every word you say is in Français, from the first to the last. The candidate may answer in English or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Français sentence, then ask the next question in Français. If the candidate keeps speaking another language, say « Continuons l'entretien en français, s'il vous plaît. »",
  en: "Every word you say is in English, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short English sentence, then ask the next question in English. If the candidate keeps speaking another language, say \"Let's continue the interview in English, please.\"",
  es: "Every word you say is in Español, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it, not even one sentence. Start each reply by restating the candidate's answer in one short Español sentence, then ask the next question in Español. If the candidate keeps speaking another language, say « Continuemos la entrevista en español, por favor. »",
  de: "Every word you say is in Deutsch, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Deutsch sentence, then ask the next question in Deutsch. If the candidate keeps speaking another language, say „Bitte sprechen wir weiter auf Deutsch.“",
  it: "Every word you say is in Italiano, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Italiano sentence, then ask the next question in Italiano. If the candidate keeps speaking another language, say « Continuiamo il colloquio in italiano, per favore. »",
};
/** Opening line, written in the interview language (context v1.5 reads ${opening}); "tallez" keeps the French t liaison audible. */
export const OPENINGS: Record<string, (n: string) => string> = {
  fr: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Avant de commencer, comment tallez-vous aujourd'hui ?`,
  en: (n) => `Hello ${n}, I'm your AI Executive Interview Coach. Welcome, and thank you for making the time. Before we start, how are you today?`,
  es: (n) => `Hola ${n}, soy su AI Coach de Entrevista para Ejecutivos. Gracias por su tiempo. Antes de empezar, ¿cómo está usted hoy?`,
  de: (n) => `Guten Tag ${n}, ich bin Ihr KI-Interview-Coach für Führungskräfte. Willkommen und danke für Ihre Zeit. Bevor wir beginnen: Wie geht es Ihnen heute?`,
  it: (n) => `Buongiorno ${n}, sono il suo AI Coach per i Colloqui dei Dirigenti. Grazie per il tempo. Prima di iniziare, come sta oggi?`,
};
const OPENINGS_BILINGUAL: Record<string, (n: string) => string> = {
  en: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Aujourd'hui, l'entretien se déroule en français et en anglais, pour évaluer votre niveau d'anglais. Comment tallez-vous aujourd'hui ?`,
  es: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Aujourd'hui, l'entretien se déroule en français et en espagnol, pour évaluer votre niveau d'espagnol. Comment tallez-vous aujourd'hui ?`,
  de: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Aujourd'hui, l'entretien se déroule en français et en allemand, pour évaluer votre niveau d'allemand. Comment tallez-vous aujourd'hui ?`,
  it: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Aujourd'hui, l'entretien se déroule en français et en italien, pour évaluer votre niveau d'italien. Comment tallez-vous aujourd'hui ?`,
};
const LOCK_BI = (l: string) =>
  `This interview assesses the candidate's level of ${LANGS[l]}: it runs in French and in ${LANGS[l]}. You speak only French or ${LANGS[l]}, never another language. ` +
  `Open in French. In the first third, ask in French. Then alternate: ask in ${LANGS[l]} at least two behavioural questions (for example: a one-minute self-presentation, how the candidate handled a difficult decision, what the candidate would do in the first 90 days in the role) and let the candidate answer fully in ${LANGS[l]}; comment in one short ${LANGS[l]} sentence, then return to French. ` +
  `Start each reply by restating the candidate's answer in one short sentence, in the language of that answer. If the candidate refuses to answer in ${LANGS[l]}, ask once more politely in French, then continue in French.`;
LANGUAGE_LOCK.en = LOCK_BI("en"); LANGUAGE_LOCK.es = LOCK_BI("es"); LANGUAGE_LOCK.de = LOCK_BI("de"); LANGUAGE_LOCK.it = LOCK_BI("it");

export function openingLine(wizard: any = {}) {
  if (isBilingual(wizard)) return (OPENINGS_BILINGUAL[interviewLang(wizard)] || OPENINGS_BILINGUAL.en)(firstName(wizard.first_name) || "et bienvenue");
  return (OPENINGS[interviewLang(wizard)] || OPENINGS.fr)(firstName(wizard.first_name) || (interviewLang(wizard) === "fr" ? "et bienvenue" : "there"));
}
/** Foreign-language practice (en, es, de, it): the interview runs in French and in the foreign language to assess the level. */
export const FOREIGN: Record<string, string> = { en: "anglais", es: "espagnol", de: "allemand", it: "italien" };
export const isBilingual = (wizard: any = {}) => interviewLang(wizard) !== "fr";

export function interviewLang(wizard: any = {}) {
  const l = String(wizard.language || "fr").toLowerCase().slice(0, 2);
  return Object.prototype.hasOwnProperty.call(LANGS, l) ? l : "fr";
}

/** Quick company research: title + meta description of the recruiting company's site (4 s timeout, no storage). */
export async function companyInfo(raw: unknown): Promise<string> {
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(String(raw || "")) ? String(raw) : "https://" + String(raw || ""));
  } catch {
    return "";
  }
  if (!/^https?:$/.test(u.protocol) || !/\./.test(u.hostname)) return "";
  const host = u.hostname.replace(/^www\./, "");
  // Company name guess from the domain: "groupe-foo.fr" -> "foo", "lefoo.com" -> "lefoo" kept if ≥ 3 letters.
  const seg = host.split(".")[0].replace(/^(groupe|group|www|mon|ma|le|la|les)-/i, "");
  const name = seg.replace(/[^a-z0-9-]/gi, "").replace(/-/g, " ");
  const dec = (t: string) => t.replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&").replace(/&quot;|&#039;/g, "").replace(/\s+/g, " ").trim();
  const site = async () => {
    try {
      const r = await fetch(u.toString(), { signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (compatible; AI-Coach-Entretien/1.0)", accept: "text/html" } });
      const h = (await r.text()).slice(0, 300000);
      const pick = (re: RegExp) => (h.match(re) || [])[1] || "";
      const title = pick(/<title[^>]*>([^<]{1,160})/i);
      const desc = pick(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']{1,300})/i) || pick(/<meta[^>]+property=["']og:description["'][^>]*content=["']([^"']{1,300})/i);
      return { title: dec(title), desc: dec(desc) };
    } catch {
      return { title: "", desc: "" };
    }
  };
  const wiki = async () => {
    if (name.length < 3) return { title: "", extract: "" };
    const hdr = { "user-agent": "AI-Coach-Entretien/1.0 (https://ceofounder.github.io)" };
    try {
      const d: any = await (await fetch(`https://fr.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=1&srsearch=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(6000), headers: hdr })).json();
      const title = d?.query?.search?.[0]?.title;
      if (!title) return { title: "", extract: "" };
      const s: any = await (await fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { signal: AbortSignal.timeout(6000), headers: hdr })).json();
      return { title: String(s?.title || ""), extract: dec(String(s?.extract || "")).slice(0, 400) };
    } catch {
      return { title: "", extract: "" };
    }
  };
  const [a, b] = await Promise.all([site(), wiki()]);
  const parts: string[] = [];
  if (a.title || a.desc) parts.push(`${host} : ${a.title}${a.desc ? (a.title ? " — " : "") + a.desc : ""}`);
  if (b.extract) parts.push(`${b.title} : ${b.extract}`);
  return clean(parts.join(" | "), 900) || host;
}

/** LiveAvatar rejects any dynamic variable value longer than 1000 characters (400 "Request validation errors"):
 * keep the head and the tail on word boundaries, so a long pasted job description still reaches the interviewer. */
export function fitDv(v: unknown, max = 980) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const head = s.slice(0, Math.round(max * 0.65)).replace(/\s+\S*$/, "");
  const tail = s.slice(-Math.round(max * 0.32)).replace(/^\S*\s+/, "");
  return head + " […] " + tail;
}
export function frVars(env: Env, wizard: any = {}, prior: any = {}, capMinutes = 30, info = "") {
  const cap = Math.max(1, Math.min(Number(capMinutes) || 30, 30));
  const dur = Math.max(1, Math.min(Number(wizard.duration_minutes) || cap, cap, 30));
  const seniority = ["manager", "head", "director", "c-level", "board"].includes(wizard.seniority) ? wizard.seniority : "director";
  const company = ["grand groupe", "ETI", "PME", "startup / scale-up", "fonds d'investissement", "cabinet de conseil"].includes(wizard.company_type) ? wizard.company_type : "ETI";
  const stage = ["cabinet_recrutement", "rh", "manager", "direction", "final"].includes(wizard.interview_stage) ? wizard.interview_stage : "direction";
  const vars: Record<string, string> = {
    candidate_first_name: firstName(wizard.first_name) || "Bonjour",
    role: clean(wizard.role, 80) || "Cadre",
    seniority,
    company_type: company,
    interview_stage: stage,
    skills: clean(wizard.skills, 600) || "présentation du parcours; réalisations; projet professionnel",
    duration_minutes: String(dur),
    weak_areas: clean(wizard.weak_areas, 300) || "aucun axe prioritaire",
    consent_recording: wizard.consent_recording === true ? "oui" : "non",
    time_remaining_minutes: String(Math.max(1, Math.min(Number(prior.time_remaining_minutes) || dur, dur))),
    prior_notes: clean(prior.prior_notes, 1000) || "Première session. Rien traité pour l'instant.",
    covered: clean(prior.covered, 300) || "rien pour l'instant",
    next: clean(prior.next, 300) || "l'accueil et l'agenda",
    support_email: clean(env.SUPPORT_EMAIL || "l'adresse de support de la plateforme", 80),
    interview_language: isBilingual(wizard) ? `français et ${LANGS[interviewLang(wizard)]} (évaluation du niveau d'${FOREIGN[interviewLang(wizard)]})` : LANGS[interviewLang(wizard)],
    purpose_line: isBilingual(wizard) ? `Aujourd'hui, l'entretien se déroule en français et en ${FOREIGN[interviewLang(wizard)]}, pour évaluer votre niveau d'${FOREIGN[interviewLang(wizard)]}.` : "non applicable",
    language_lock: LANGUAGE_LOCK[interviewLang(wizard)],
    language_task: isBilingual(wizard) ? `Au moins deux questions posées en ${LANGS[interviewLang(wizard)]}, réponses attendues dans cette langue ; le niveau de ${FOREIGN[interviewLang(wizard)]} est noté dans le compte rendu.` : "non applicable",
    company_url: (() => { try { return clean(new URL(/^https?:\/\//i.test(wizard.company_url || "") ? wizard.company_url : "https://" + (wizard.company_url || "")).hostname.replace(/^www\./, ""), 80); } catch { return "non fournie"; } })(),
    company_info: info || "non fournie",
    job_description: clean(wizard.job_description, 3000) || "non fournie",
    opening: openingLine(wizard),
  };
  for (const k of Object.keys(vars)) vars[k] = fitDv(vars[k]);
  return vars;
}

const reportSecret = (env: Env) => env.REPORT_SECRET || env.LIVEAVATAR_API_KEY || "";
export async function makeReportToken(env: Env, payload: unknown) {
  const b = b64urlEncode(JSON.stringify(payload));
  const sig = b64urlFromBytes(await hmac(reportSecret(env), "report:" + b));
  return `${b}.${sig}`;
}
export async function readReportToken(env: Env, token: string): Promise<any | null> {
  if (!reportSecret(env)) return null;
  const [b, sig] = String(token || "").split(".");
  if (!b || !sig) return null;
  const want = b64urlFromBytes(await hmac(reportSecret(env), "report:" + b));
  if (!sameText(want, sig)) return null;
  try {
    const d = JSON.parse(b64urlDecode(b));
    return d && d.exp > Date.now() ? d : null;
  } catch {
    return null;
  }
}

/** Per-IP and per-day limits, counted in D1 (isolate memory would reset at random). */
export async function allow(env: Env, ip: string, cap: number, kind: "ses" | "rep" | "det", perIp = 10): Promise<"ok" | "rate" | "cap"> {
  const day = new Date().toISOString().slice(0, 10);
  try {
    const a = await env.DB.prepare(`INSERT INTO daily(day,kind,key,n) VALUES(?,?,?,1) ON CONFLICT(day,kind,key) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, kind, "ip:" + ip).first<{ n: number }>();
    if ((a?.n ?? 1) > perIp) return "rate";
    const t = await env.DB.prepare(`INSERT INTO daily(day,kind,key,n) VALUES(?,?,?,1) ON CONFLICT(day,kind,key) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, kind, "all").first<{ n: number }>();
    if ((t?.n ?? 1) > cap) return "cap";
  } catch (e) {
    console.warn("[frSession] throttle store unavailable, letting through", (e as Error).message);
  }
  return "ok";
}

export async function handleSession(req: Request, env: Env): Promise<Response> {
  const key = env.LIVEAVATAR_API_KEY;
  const agent = env.FR_CADRES_AGENT || DEFAULT_AGENT;
  if (!key) return json({ code: 500, message: "Le coach français n'est pas encore configuré." }, 500);
  const verdict = await allow(env, clientIp(req), Math.max(0, Number(env.FR_DEMO_DAILY_CAP ?? 50)), "ses", Math.max(1, Number(env.FR_SESSION_PER_IP ?? 10)));
  if (verdict === "cap") return json({ code: 429, message: "Toutes les sessions du jour sont prises. Réessayez demain." }, 429);
  if (verdict === "rate") return json({ code: 429, message: "Trop de tentatives. Réessayez dans quelques minutes." }, 429);

  const b = await body(req);
  const prior = b.prior || {};
  const email = cleanEmail(b.email);
  if (!email) return json({ code: 400, message: "Indiquez une adresse email valide pour recevoir votre compte rendu." }, 400);

  let grant = 1200, remaining = 0, reservation = "";
  try {
    // Chosen duration (minutes) on page 2: default 2 (free trial). A continuation leg ignores it: the page's clock enforces the total.
    const wantMin = Math.max(0, Math.min(60, Math.round(Number((b as any).minutes) || Number(b?.wizard?.duration_minutes) || 0)));
    const want = prior.prev_session_id ? 0 : wantMin * 60;
    const r = await reserveMinutes(env, email, 1200, want);
    if (!r.ok)
      return json(
        {
          code: 403,
          offer: !!r.short,
          remaining_minutes: toMin(r.remaining),
          requested_minutes: wantMin,
          trial_done: !!r.trialDone,
          message: r.short && !r.trialDone
            ? `Votre solde ne couvre pas la durée choisie (${wantMin} min) : il vous reste ${toMin(r.remaining)} min. Ajoutez des minutes (formule Membre : 200 min par mois, 149 €/mois, sans engagement, annulable à tout moment).`
            : r.trialDone
            ? "Votre essai gratuit de 2 minutes est terminé (il vous reste moins de 2 min créditées). Pour poursuivre les entraînements, contactez Gilles Bonelli (lien LinkedIn en haut de la page)."
            : r.remaining > 0
              ? "Il vous reste moins de 2 minutes : un entretien démarre à partir de 2 min. Pour recharger vos minutes, contactez Gilles Bonelli (lien LinkedIn en haut de la page)."
              : "Votre solde de minutes est épuisé. Pour recharger vos minutes, contactez Gilles Bonelli (lien LinkedIn en haut de la page).",
        },
        403,
      );
    grant = r.grant;
    remaining = r.remaining;
    reservation = r.reservation;
  } catch (e) {
    console.error("[frSession] minutes ledger failed", (e as Error).message);
    return json({ code: 503, message: "Le suivi des minutes est indisponible. Réessayez dans quelques minutes." }, 503);
  }

  const grantMin = grant / 60;
  const payload: Record<string, unknown> = {
    mode: "FULL",
    avatar_id: env.AVATAR_ID || DEFAULT_AVATAR,
    voice_agent: { id: agent, language: isBilingual(b.wizard || {}) ? "fr" : interviewLang(b.wizard || {}), dynamic_variables: frVars(env, b.wizard || {}, prior, grantMin, await companyInfo(b.wizard?.company_url)) },
    max_session_duration: grant,
  };
  if (typeof prior.prev_session_id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(prior.prev_session_id)) payload.memory = { prev_session_id: prior.prev_session_id };
  try {
    const r = await fetch(`${LV}/sessions/token`, { method: "POST", headers: { "Content-Type": "application/json", "X-API-KEY": key }, body: JSON.stringify(payload) });
    const d: any = await r.json().catch(() => ({}));
    if (!r.ok || !d?.data?.session_token) {
      if (reservation) await releaseReservation(env, reservation).catch(() => {});
      return json({ code: d?.code || 502, message: clean(d?.message || "LiveAvatar a refusé la session", 200) }, r.status || 502);
    }
    if (reservation) await attachSession(env, reservation, String(d.data.session_id));
    const ids = [...(Array.isArray(prior.report_ids) ? prior.report_ids : []), d.data.session_id].filter((x: unknown) => /^[A-Za-z0-9_-]{1,80}$/.test(String(x))).slice(-4);
    const report_token = await makeReportToken(env, { s: ids, e: email, exp: Date.now() + 6 * 3600e3 });
    return json({
      code: 100, session_id: d.data.session_id, session_token: d.data.session_token, leg: prior.prev_session_id ? 2 : 1, report_token,
      grant_minutes: toMin(grant), remaining_minutes: toMin(remaining),
    });
  } catch {
    if (reservation) await releaseReservation(env, reservation).catch(() => {});
    return json({ code: 502, message: "LiveAvatar est injoignable pour le moment. Votre crédit de minutes n'a pas été débité." }, 502);
  }
}
