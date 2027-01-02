// src/util.ts
var LV = "https://api.liveavatar.com/v1";
var DEFAULT_AGENT = "88861439-8322-4cee-a9ad-cb56c42c84c6";
var DEFAULT_AVATAR = "ac68b98f-a2e8-45e2-b5a5-0867256b9695";
var clean = (v, n = 1e3) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
var cleanEmail = (v) => {
  const e = String(v ?? "").trim().toLowerCase().slice(0, 120);
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(e) ? e : "";
};
var firstName = (v) => clean(v, 40).replace(/[^\p{L}\s'-]/gu, "").split(" ")[0] || "";
var toMin = (s) => Math.round(s / 60 * 10) / 10;
var nowMs = () => Date.now();
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function b64urlFromBytes(bytes) {
  const b = typeof bytes === "string" ? bytes : String.fromCharCode(...new Uint8Array(bytes));
  return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlEncode(text) {
  return b64urlFromBytes(new TextEncoder().encode(text));
}
function b64urlDecode(text) {
  const b = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
}
function sameText(a, b) {
  if (a.length !== b.length || !a) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function randomHex(n = 12) {
  return hex(crypto.getRandomValues(new Uint8Array(n)).buffer);
}
function clientIp(req) {
  return String(req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}
var csrfOk = (req) => req.headers.get("x-fr-csrf") === "1";
async function body(req) {
  try {
    const t = await req.text();
    return t ? JSON.parse(t) : {};
  } catch {
    return {};
  }
}
var escapeHtml = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// src/minutes.ts
var MAX_GRANT_S = 1200;
var MIN_GRANT_S = 120;
var STALE_MS = 22 * 6e4;
function defaultSeconds(env) {
  const v = Number(env.FR_DEFAULT_MINUTES ?? 3);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 60) : 0;
}
function trialSeconds(env) {
  const v = Number(env.FR_TRIAL_MINUTES ?? 2);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 60) : 0;
}
var OPEN = (alias) => `(SELECT COALESCE(SUM(g.grant_seconds),0) FROM grants g WHERE g.email = ${alias}.email AND g.used_seconds = -1)`;
var LEFT = `(a.limit_seconds - a.used_seconds - ${OPEN("a")})`;
async function ensureAccount(env, email) {
  const t = nowMs();
  await env.DB.prepare(
    "INSERT INTO accounts(email,limit_seconds,used_seconds,sessions,created_at,updated_at) VALUES(?,?,0,0,?,?) ON CONFLICT(email) DO NOTHING"
  ).bind(email, defaultSeconds(env), t, t).run();
}
async function settleStale(env, email) {
  const cutoff = nowMs() - STALE_MS;
  const r = await env.DB.batch([
    env.DB.prepare(
      `UPDATE accounts SET used_seconds = used_seconds + (SELECT COALESCE(SUM(g.grant_seconds),0) FROM grants g WHERE g.email = accounts.email AND g.used_seconds = -1 AND g.created_at < ?), updated_at = ?
       WHERE email = ? AND EXISTS (SELECT 1 FROM grants g WHERE g.email = accounts.email AND g.used_seconds = -1 AND g.created_at < ?)`
    ).bind(cutoff, nowMs(), email, cutoff),
    env.DB.prepare("UPDATE grants SET used_seconds = grant_seconds, closed_at = ? WHERE email = ? AND used_seconds = -1 AND created_at < ?").bind(nowMs(), email, cutoff)
  ]);
  return r[1]?.meta?.changes ?? 0;
}
async function readAccount(env, email) {
  return env.DB.prepare(`SELECT a.limit_seconds l, a.used_seconds u, a.sessions s, ${OPEN("a")} h FROM accounts a WHERE a.email = ?`).bind(email).first();
}
async function remainingSeconds(env, email, create = true) {
  if (create) await ensureAccount(env, email);
  await settleStale(env, email);
  const a = await readAccount(env, email);
  if (!a) return { found: false, remaining: 0, limit: 0, used: 0 };
  return { found: true, remaining: Math.max(0, a.l - a.u - a.h), limit: a.l, used: a.u };
}
async function reserveMinutes(env, email, cap = MAX_GRANT_S, want = 0) {
  await ensureAccount(env, email);
  await settleStale(env, email);
  const a0 = await readAccount(env, email);
  const left0 = a0 ? Math.max(0, a0.l - a0.u - a0.h) : 0;
  const creation = !!a0 && a0.l <= defaultSeconds(env);
  if (want > 0) {
    const covered = creation ? want <= trialSeconds(env) : left0 >= want;
    if (!covered) return { ok: false, remaining: left0, limit: a0?.l ?? 0, trialDone: creation && (a0?.u ?? 0) >= trialSeconds(env), short: true };
  }
  const reservation = "res-" + randomHex(12);
  const cap0 = want > 0 ? Math.min(cap, want) : cap;
  const free = `(a.limit_seconds <= ? AND a.used_seconds < ?)`;
  const capExpr = `MIN(?, CASE WHEN ${free} THEN ? - a.used_seconds ELSE ${MAX_GRANT_S} END, ${LEFT})`;
  await env.DB.prepare(
    `INSERT INTO grants(session_id,email,grant_seconds,used_seconds,created_at)
     SELECT ?, email, g, -1, ? FROM (SELECT a.email, ${capExpr} AS g FROM accounts a WHERE a.email = ?) WHERE g >= ?`
  ).bind(reservation, nowMs(), cap0, defaultSeconds(env), trialSeconds(env), trialSeconds(env), email, MIN_GRANT_S).run();
  const g = await env.DB.prepare("SELECT grant_seconds FROM grants WHERE session_id = ?").bind(reservation).first();
  const a = await readAccount(env, email);
  const remaining = a ? Math.max(0, a.l - a.u - a.h) : 0;
  const trialDone = !!a && a.l <= defaultSeconds(env) && a.u >= trialSeconds(env);
  if (!g) return { ok: false, remaining, limit: a?.l ?? 0, trialDone, short: false };
  return { ok: true, grant: g.grant_seconds, remaining, limit: a?.l ?? 0, email, reservation };
}
async function attachSession(env, reservation, sessionId) {
  await env.DB.prepare("UPDATE grants SET session_id = ? WHERE session_id = ? AND used_seconds = -1").bind(sessionId, reservation).run();
}
async function releaseReservation(env, reservation) {
  await env.DB.prepare("DELETE FROM grants WHERE session_id = ? AND used_seconds = -1").bind(reservation).run();
}
async function settleGrant(env, sessionId, elapsedSeconds, status = "closed") {
  const g = await env.DB.prepare("SELECT email, grant_seconds, used_seconds, created_at FROM grants WHERE session_id = ?").bind(sessionId).first();
  if (!g) return { ok: false };
  if (g.used_seconds !== -1) {
    const r = await remainingSeconds(env, g.email, false);
    return { ok: true, already: true, remaining: r.remaining };
  }
  let sec = Math.round(Number(elapsedSeconds) || 0);
  if (status !== "start_failed" && sec <= 0) sec = Math.max(0, Math.round((nowMs() - Number(g.created_at || nowMs())) / 1e3));
  const used = status === "start_failed" ? 0 : Math.max(0, Math.min(g.grant_seconds, sec));
  const marker = nowMs() * 1e3 + Math.floor(Math.random() * 1e3);
  await env.DB.batch([
    env.DB.prepare("UPDATE grants SET used_seconds = ?, closed_at = ? WHERE session_id = ? AND used_seconds = -1").bind(used, marker, sessionId),
    env.DB.prepare(
      `UPDATE accounts SET used_seconds = used_seconds + ?, sessions = sessions + ?, updated_at = ?
       WHERE email = ? AND EXISTS (SELECT 1 FROM grants WHERE session_id = ? AND closed_at = ?)`
    ).bind(used, status === "start_failed" ? 0 : 1, nowMs(), g.email, sessionId, marker)
  ]);
  const a = await readAccount(env, g.email);
  return { ok: true, used, remaining: a ? Math.max(0, a.l - a.u - a.h) : 0 };
}
var derived = "";
async function isAdmin(env, url, req) {
  let want = env.ADMIN_TOKEN && env.ADMIN_TOKEN.length >= 12 ? env.ADMIN_TOKEN : "";
  if (!want && env.LIVEAVATAR_API_KEY) {
    if (!derived) {
      const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.LIVEAVATAR_API_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("fr-admin-v1")));
      derived = Array.from(sig).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    want = derived;
  }
  if (!want) return false;
  const got = url.searchParams.get("token") || req.headers.get("x-admin-token") || "";
  return sameText(want, got);
}
async function handleMinutes(req, env, url, path) {
  if (path === "/api/fr/allowance" && req.method === "GET") {
    const email = cleanEmail(url.searchParams.get("email"));
    if (!email) return json({ code: 400, message: "Adresse email invalide." }, 400);
    try {
      const r = await remainingSeconds(env, email);
      return json({ code: 100, remaining_minutes: toMin(r.remaining), limit_minutes: toMin(r.limit), used_minutes: toMin(r.used) });
    } catch (e) {
      console.error("[frMinutes] allowance failed", e.message);
      return json({ code: 503, message: "Le suivi des minutes est indisponible." }, 503);
    }
  }
  if (path === "/api/fr/session/close" && req.method === "POST") {
    const b = await body(req);
    const id = String(b?.session_id || "");
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Session inconnue." }, 400);
    try {
      const r = await settleGrant(env, id, Number(b?.elapsed_seconds) || 0);
      if (!r.ok) return json({ code: 404, message: "Session inconnue." }, 404);
      return json({ code: 100, remaining_minutes: toMin(r.remaining), already: !!r.already });
    } catch (e) {
      console.error("[frMinutes] close failed", e.message);
      return json({ code: 503, message: "Le suivi des minutes est indisponible." }, 503);
    }
  }
  if (path === "/api/fr/admin/data" && req.method === "GET") {
    if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
    try {
      const accounts = (await env.DB.prepare("SELECT * FROM accounts ORDER BY updated_at DESC LIMIT 500").all()).results || [];
      const open = (await env.DB.prepare("SELECT email, grant_seconds, created_at FROM grants WHERE used_seconds = -1").all()).results || [];
      const out = accounts.map((a) => {
        const hold = open.filter((g) => g.email === a.email && nowMs() - g.created_at < STALE_MS).reduce((n, g) => n + g.grant_seconds, 0);
        return {
          email: a.email,
          limit: toMin(a.limit_seconds),
          used: toMin(a.used_seconds),
          remaining: toMin(Math.max(0, a.limit_seconds - a.used_seconds - hold)),
          sessions: a.sessions,
          note: a.note,
          updatedAt: new Date(a.updated_at).toISOString()
        };
      });
      const totals = { accounts: out.length, limit: out.reduce((n, a) => n + a.limit, 0), used: out.reduce((n, a) => n + a.used, 0), sessions: out.reduce((n, a) => n + a.sessions, 0) };
      return json({ code: 100, accounts: out, totals, default_minutes: toMin(defaultSeconds(env)) });
    } catch (e) {
      console.error("[frMinutes] admin data failed", e.message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }
  if (path === "/api/fr/admin/set" && req.method === "POST") {
    if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
    if (!csrfOk(req)) return json({ code: 403, message: "Requ\xEAte refus\xE9e (protection CSRF)." }, 403);
    const b = await body(req);
    const email = cleanEmail(b?.email);
    const action = String(b?.action || "set");
    const minutes = Number(b?.minutes);
    if (!email) return json({ code: 400, message: "Adresse email invalide." }, 400);
    if (action === "delete") {
      try {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM grants WHERE email = ?").bind(email),
          env.DB.prepare("DELETE FROM accounts WHERE email = ?").bind(email)
        ]);
        return json({ code: 100, email, action, deleted: true });
      } catch (e) {
        console.error("[frMinutes] admin delete failed", e.message);
        return json({ code: 503, message: "Base indisponible." }, 503);
      }
    }
    if (action !== "reset" && (!Number.isFinite(minutes) || Math.abs(minutes) > 1e5)) return json({ code: 400, message: "Nombre de minutes invalide." }, 400);
    try {
      await ensureAccount(env, email);
      const a = await env.DB.prepare("SELECT limit_seconds FROM accounts WHERE email = ?").bind(email).first();
      const stmts = [];
      if (action === "set") stmts.push(env.DB.prepare("UPDATE accounts SET limit_seconds = ?, updated_at = ? WHERE email = ?").bind(Math.max(0, Math.round(minutes * 60)), nowMs(), email));
      if (action === "add") stmts.push(env.DB.prepare("UPDATE accounts SET limit_seconds = ?, updated_at = ? WHERE email = ?").bind(Math.max(0, (a?.limit_seconds ?? 0) + Math.round(minutes * 60)), nowMs(), email));
      if (action === "reset") {
        stmts.push(env.DB.prepare("DELETE FROM grants WHERE email = ?").bind(email));
        stmts.push(env.DB.prepare("UPDATE accounts SET used_seconds = 0, updated_at = ? WHERE email = ?").bind(nowMs(), email));
      }
      if (b?.note !== void 0) stmts.push(env.DB.prepare("UPDATE accounts SET note = ? WHERE email = ?").bind(clean(b.note, 200) || null, email));
      if (stmts.length) await env.DB.batch(stmts);
      return json({ code: 100, email, action });
    } catch (e) {
      console.error("[frMinutes] admin set failed", e.message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }
  return null;
}

// src/session.ts
var LANGS = { fr: "Fran\xE7ais", en: "English", es: "Espa\xF1ol", de: "Deutsch", it: "Italiano" };
var LANGUAGE_LOCK = {
  fr: "Every word you say is in Fran\xE7ais, from the first to the last. The candidate may answer in English or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Fran\xE7ais sentence, then ask the next question in Fran\xE7ais. If the candidate keeps speaking another language, say \xAB Continuons l'entretien en fran\xE7ais, s'il vous pla\xEEt. \xBB",
  en: `Every word you say is in English, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short English sentence, then ask the next question in English. If the candidate keeps speaking another language, say "Let's continue the interview in English, please."`,
  es: "Every word you say is in Espa\xF1ol, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it, not even one sentence. Start each reply by restating the candidate's answer in one short Espa\xF1ol sentence, then ask the next question in Espa\xF1ol. If the candidate keeps speaking another language, say \xAB Continuemos la entrevista en espa\xF1ol, por favor. \xBB",
  de: "Every word you say is in Deutsch, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Deutsch sentence, then ask the next question in Deutsch. If the candidate keeps speaking another language, say \u201EBitte sprechen wir weiter auf Deutsch.\u201C",
  it: "Every word you say is in Italiano, from the first to the last. The candidate may answer in French or any other language: NEVER answer in it. Start each reply by restating the candidate's answer in one short Italiano sentence, then ask the next question in Italiano. If the candidate keeps speaking another language, say \xAB Continuiamo il colloquio in italiano, per favore. \xBB"
};
var OPENINGS = {
  fr: (n) => `Bonjour ${n}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Avant de commencer, comment tallez-vous aujourd'hui ?`,
  en: (n) => `Hello ${n}, I'm your AI Executive Interview Coach. Welcome, and thank you for making the time. Before we start, how are you today?`,
  es: (n) => `Hola ${n}, soy su AI Coach de Entrevista para Ejecutivos. Gracias por su tiempo. Antes de empezar, \xBFc\xF3mo est\xE1 usted hoy?`,
  de: (n) => `Guten Tag ${n}, ich bin Ihr KI-Interview-Coach f\xFCr F\xFChrungskr\xE4fte. Willkommen und danke f\xFCr Ihre Zeit. Bevor wir beginnen: Wie geht es Ihnen heute?`,
  it: (n) => `Buongiorno ${n}, sono il suo AI Coach per i Colloqui dei Dirigenti. Grazie per il tempo. Prima di iniziare, come sta oggi?`
};
function openingLine(wizard = {}) {
  return (OPENINGS[interviewLang(wizard)] || OPENINGS.fr)(firstName(wizard.first_name) || (interviewLang(wizard) === "fr" ? "et bienvenue" : "there"));
}
function interviewLang(wizard = {}) {
  const l = String(wizard.language || "fr").toLowerCase().slice(0, 2);
  return Object.prototype.hasOwnProperty.call(LANGS, l) ? l : "fr";
}
async function companyInfo(raw) {
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(String(raw || "")) ? String(raw) : "https://" + String(raw || ""));
  } catch {
    return "";
  }
  if (!/^https?:$/.test(u.protocol) || !/\./.test(u.hostname)) return "";
  const host = u.hostname.replace(/^www\./, "");
  const seg = host.split(".")[0].replace(/^(groupe|group|www|mon|ma|le|la|les)-/i, "");
  const name = seg.replace(/[^a-z0-9-]/gi, "").replace(/-/g, " ");
  const dec = (t) => t.replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&").replace(/&quot;|&#039;/g, "").replace(/\s+/g, " ").trim();
  const site = async () => {
    try {
      const r = await fetch(u.toString(), { signal: AbortSignal.timeout(8e3), headers: { "user-agent": "Mozilla/5.0 (compatible; AI-Coach-Entretien/1.0)", accept: "text/html" } });
      const h = (await r.text()).slice(0, 3e5);
      const pick = (re) => (h.match(re) || [])[1] || "";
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
      const d = await (await fetch(`https://fr.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=1&srsearch=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(6e3), headers: hdr })).json();
      const title = d?.query?.search?.[0]?.title;
      if (!title) return { title: "", extract: "" };
      const s = await (await fetch(`https://fr.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { signal: AbortSignal.timeout(6e3), headers: hdr })).json();
      return { title: String(s?.title || ""), extract: dec(String(s?.extract || "")).slice(0, 400) };
    } catch {
      return { title: "", extract: "" };
    }
  };
  const [a, b] = await Promise.all([site(), wiki()]);
  const parts = [];
  if (a.title || a.desc) parts.push(`${host} : ${a.title}${a.desc ? (a.title ? " \u2014 " : "") + a.desc : ""}`);
  if (b.extract) parts.push(`${b.title} : ${b.extract}`);
  return clean(parts.join(" | "), 900) || host;
}
function fitDv(v, max = 980) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  const head = s.slice(0, Math.round(max * 0.65)).replace(/\s+\S*$/, "");
  const tail = s.slice(-Math.round(max * 0.32)).replace(/^\S*\s+/, "");
  return head + " [\u2026] " + tail;
}
function frVars(env, wizard = {}, prior = {}, capMinutes = 30, info = "") {
  const cap = Math.max(1, Math.min(Number(capMinutes) || 30, 30));
  const dur = Math.max(1, Math.min(Number(wizard.duration_minutes) || cap, cap, 30));
  const seniority = ["manager", "head", "director", "c-level", "board"].includes(wizard.seniority) ? wizard.seniority : "director";
  const company = ["grand groupe", "ETI", "PME", "startup / scale-up", "fonds d'investissement", "cabinet de conseil"].includes(wizard.company_type) ? wizard.company_type : "ETI";
  const stage = ["cabinet_recrutement", "rh", "manager", "direction", "final"].includes(wizard.interview_stage) ? wizard.interview_stage : "direction";
  const vars = {
    candidate_first_name: firstName(wizard.first_name) || "Bonjour",
    role: clean(wizard.role, 80) || "Cadre",
    seniority,
    company_type: company,
    interview_stage: stage,
    skills: clean(wizard.skills, 600) || "pr\xE9sentation du parcours; r\xE9alisations; projet professionnel",
    duration_minutes: String(dur),
    weak_areas: clean(wizard.weak_areas, 300) || "aucun axe prioritaire",
    consent_recording: wizard.consent_recording === true ? "oui" : "non",
    time_remaining_minutes: String(Math.max(1, Math.min(Number(prior.time_remaining_minutes) || dur, dur))),
    prior_notes: clean(prior.prior_notes, 1e3) || "Premi\xE8re session. Rien trait\xE9 pour l'instant.",
    covered: clean(prior.covered, 300) || "rien pour l'instant",
    next: clean(prior.next, 300) || "l'accueil et l'agenda",
    support_email: clean(env.SUPPORT_EMAIL || "l'adresse de support de la plateforme", 80),
    interview_language: LANGS[interviewLang(wizard)],
    language_lock: LANGUAGE_LOCK[interviewLang(wizard)],
    company_url: (() => {
      try {
        return clean(new URL(/^https?:\/\//i.test(wizard.company_url || "") ? wizard.company_url : "https://" + (wizard.company_url || "")).hostname.replace(/^www\./, ""), 80);
      } catch {
        return "non fournie";
      }
    })(),
    company_info: info || "non fournie",
    job_description: clean(wizard.job_description, 3e3) || "non fournie",
    opening: openingLine(wizard)
  };
  for (const k of Object.keys(vars)) vars[k] = fitDv(vars[k]);
  return vars;
}
var reportSecret = (env) => env.REPORT_SECRET || env.LIVEAVATAR_API_KEY || "";
async function makeReportToken(env, payload) {
  const b = b64urlEncode(JSON.stringify(payload));
  const sig = b64urlFromBytes(await hmac(reportSecret(env), "report:" + b));
  return `${b}.${sig}`;
}
async function readReportToken(env, token) {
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
async function allow(env, ip, cap, kind, perIp = 10) {
  const day = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  try {
    const a = await env.DB.prepare(`INSERT INTO daily(day,kind,key,n) VALUES(?,?,?,1) ON CONFLICT(day,kind,key) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, kind, "ip:" + ip).first();
    if ((a?.n ?? 1) > perIp) return "rate";
    const t = await env.DB.prepare(`INSERT INTO daily(day,kind,key,n) VALUES(?,?,?,1) ON CONFLICT(day,kind,key) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, kind, "all").first();
    if ((t?.n ?? 1) > cap) return "cap";
  } catch (e) {
    console.warn("[frSession] throttle store unavailable, letting through", e.message);
  }
  return "ok";
}
async function handleSession(req, env) {
  const key = env.LIVEAVATAR_API_KEY;
  const agent = env.FR_CADRES_AGENT || DEFAULT_AGENT;
  if (!key) return json({ code: 500, message: "Le coach fran\xE7ais n'est pas encore configur\xE9." }, 500);
  const verdict = await allow(env, clientIp(req), Math.max(0, Number(env.FR_DEMO_DAILY_CAP ?? 50)), "ses", Math.max(1, Number(env.FR_SESSION_PER_IP ?? 10)));
  if (verdict === "cap") return json({ code: 429, message: "Toutes les sessions du jour sont prises. R\xE9essayez demain." }, 429);
  if (verdict === "rate") return json({ code: 429, message: "Trop de tentatives. R\xE9essayez dans quelques minutes." }, 429);
  const b = await body(req);
  const prior = b.prior || {};
  const email = cleanEmail(b.email);
  if (!email) return json({ code: 400, message: "Indiquez une adresse email valide pour recevoir votre compte rendu." }, 400);
  let grant = 1200, remaining = 0, reservation = "";
  try {
    const wantMin = Math.max(0, Math.min(60, Math.round(Number(b.minutes) || Number(b?.wizard?.duration_minutes) || 0)));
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
          message: r.short && !r.trialDone ? `Votre solde ne couvre pas la dur\xE9e choisie (${wantMin} min) : il vous reste ${toMin(r.remaining)} min. Ajoutez des minutes (formule Membre : 200 min par mois, 149 \u20AC/mois, sans engagement, annulable \xE0 tout moment).` : r.trialDone ? "Votre essai gratuit de 2 minutes est termin\xE9 (il vous reste moins de 2 min cr\xE9dit\xE9es). Pour poursuivre les entra\xEEnements, contactez Gilles Bonelli (lien LinkedIn en haut de la page)." : r.remaining > 0 ? "Il vous reste moins de 2 minutes : un entretien d\xE9marre \xE0 partir de 2 min. Pour recharger vos minutes, contactez Gilles Bonelli (lien LinkedIn en haut de la page)." : "Votre solde de minutes est \xE9puis\xE9. Pour recharger vos minutes, contactez Gilles Bonelli (lien LinkedIn en haut de la page)."
        },
        403
      );
    grant = r.grant;
    remaining = r.remaining;
    reservation = r.reservation;
  } catch (e) {
    console.error("[frSession] minutes ledger failed", e.message);
    return json({ code: 503, message: "Le suivi des minutes est indisponible. R\xE9essayez dans quelques minutes." }, 503);
  }
  const grantMin = grant / 60;
  const payload = {
    mode: "FULL",
    avatar_id: env.AVATAR_ID || DEFAULT_AVATAR,
    voice_agent: { id: agent, language: interviewLang(b.wizard || {}), dynamic_variables: frVars(env, b.wizard || {}, prior, grantMin, await companyInfo(b.wizard?.company_url)) },
    max_session_duration: grant
  };
  if (typeof prior.prev_session_id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(prior.prev_session_id)) payload.memory = { prev_session_id: prior.prev_session_id };
  try {
    const r = await fetch(`${LV}/sessions/token`, { method: "POST", headers: { "Content-Type": "application/json", "X-API-KEY": key }, body: JSON.stringify(payload) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.data?.session_token) {
      if (reservation) await releaseReservation(env, reservation).catch(() => {
      });
      return json({ code: d?.code || 502, message: clean(d?.message || "LiveAvatar a refus\xE9 la session", 200) }, r.status || 502);
    }
    if (reservation) await attachSession(env, reservation, String(d.data.session_id));
    const ids = [...Array.isArray(prior.report_ids) ? prior.report_ids : [], d.data.session_id].filter((x) => /^[A-Za-z0-9_-]{1,80}$/.test(String(x))).slice(-4);
    const report_token = await makeReportToken(env, { s: ids, e: email, exp: Date.now() + 6 * 36e5 });
    return json({
      code: 100,
      session_id: d.data.session_id,
      session_token: d.data.session_token,
      leg: prior.prev_session_id ? 2 : 1,
      report_token,
      grant_minutes: toMin(grant),
      remaining_minutes: toMin(remaining)
    });
  } catch {
    if (reservation) await releaseReservation(env, reservation).catch(() => {
    });
    return json({ code: 502, message: "LiveAvatar est injoignable pour le moment. Votre cr\xE9dit de minutes n'a pas \xE9t\xE9 d\xE9bit\xE9." }, 502);
  }
}

// src/resendwh.ts
var TOLERANCE_S = 5 * 60;
function b64ToBytes(s) {
  const b = atob(s);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
function bytesToB64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function sameText2(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function verifySvix(secret, headers, body2) {
  const id = headers.get("svix-id") || headers.get("webhook-id") || "";
  const ts = headers.get("svix-timestamp") || headers.get("webhook-timestamp") || "";
  const sig = headers.get("svix-signature") || headers.get("webhook-signature") || "";
  if (!id || !ts || !sig) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1e3 - t) > TOLERANCE_S) return false;
  const key = b64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${id}.${ts}.${body2}`)));
  const expected = bytesToB64(mac);
  return sig.split(" ").some((part) => {
    const [v, s] = part.split(",");
    return v === "v1" && !!s && sameText2(s, expected);
  });
}
async function handleResendWebhook(req, env) {
  if (!env.RESEND_WEBHOOK_SECRET) return json({ code: 503, message: "Webhook non configur\xE9 (RESEND_WEBHOOK_SECRET)." }, 503);
  if (req.method !== "POST") return json({ code: 405, message: "M\xE9thode non autoris\xE9e." }, 405);
  const body2 = await req.text();
  if (body2.length > 2e4) return json({ code: 413, message: "Trop volumineux." }, 413);
  if (!await verifySvix(env.RESEND_WEBHOOK_SECRET, req.headers, body2)) return json({ code: 401, message: "Signature invalide." }, 401);
  let ev = {};
  try {
    ev = JSON.parse(body2);
  } catch {
    return json({ code: 400, message: "JSON invalide." }, 400);
  }
  const type = String(ev?.type || "").slice(0, 60);
  const d = ev?.data || {};
  const emailId = String(d.email_id || "").slice(0, 64);
  const to = (Array.isArray(d.to) ? d.to.join(",") : String(d.to || "")).slice(0, 200);
  if (!type || !emailId) return json({ code: 400, message: "\xC9v\xE9nement incomplet." }, 400);
  const id = (req.headers.get("svix-id") || req.headers.get("webhook-id") || `${emailId}:${type}:${Date.now()}`).slice(0, 120);
  await env.DB.prepare("INSERT OR IGNORE INTO email_events(id,email_id,type,recipient,created_at,received_at) VALUES(?,?,?,?,?,?)").bind(id, emailId, type, to, String(d.created_at || "").slice(0, 40), Date.now()).run();
  return json({ code: 100, stored: true });
}
async function lastWebhookEvent(env, emailId) {
  try {
    const rows = await env.DB.prepare("SELECT type, recipient, created_at FROM email_events WHERE email_id = ? ORDER BY received_at DESC LIMIT 5").bind(emailId).all();
    const types = (rows.results || []).map((r) => r.type);
    const rank = ["email.delivered", "email.delivery_delayed", "email.bounced", "email.complained", "email.sent"];
    return { last_event: rank.find((t) => types.includes(t)) || types[0] || null, events: types };
  } catch {
    return { last_event: null, events: [] };
  }
}

// src/report.ts
var DETAIL_URL = "https://ceofounder.github.io/liveavatar-office/fr/detail.html";
var DETAIL_PRICE = "83,30 \u20AC";
var ttlMs = (env) => Math.max(1e-3, Number(env.FR_DETAIL_TTL_HOURS ?? 24) || 24) * 3600 * 1e3;
var SYSTEM = "Vous \xEAtes un coach de recrutement pour cadres, form\xE9 sur 30 ans de direction en finance. R\xE9digez en fran\xE7ais, vouvoiement (m\xEAme si l'entretien s'est d\xE9roul\xE9 dans une autre langue), le compte rendu gratuit de cette pratique d'entretien d'embauche : bienveillant, direct et concret. N'\xE9voquez jamais l'\xE2ge, le sexe, la famille, l'origine, la sant\xE9, la religion ou toute donn\xE9e discriminante. Ce n'est pas une d\xE9cision de recrutement. Appuyez-vous sur les questions du recruteur ET les r\xE9ponses du candidat (lignes \xAB Recruteur : \xBB et \xAB Candidat : \xBB). Format Markdown, 140 mots maximum, aucun titre principal : 1) une phrase d'ensemble ; 2) la ligne \xAB **Vos 5 points prioritaires \xE0 travailler** \xBB suivie d'EXACTEMENT cinq lignes commen\xE7ant par \xAB - \xBB, une seule action concr\xE8te par ligne, chacune citant entre guillemets un court extrait d'une vraie r\xE9ponse du candidat (si la transcription est courte, compl\xE9tez avec les r\xE9flexes attendus au niveau vis\xE9) ; 3) une courte phrase finale d'encouragement, concr\xE8te et li\xE9e au point le plus important de l'entretien (jamais de formule g\xE9n\xE9rale comme \xAB Il est important de continuer \xE0 travailler sur ces points \xBB ni \xAB pour atteindre vos objectifs professionnels \xBB). Pas de notes, pas de tableau, pas d'autres sections.";
var SYSTEM_DETAIL = "Vous \xEAtes un coach de recrutement pour cadres, form\xE9 sur 30 ans de direction en finance. R\xE9digez en fran\xE7ais, vouvoiement (m\xEAme si l'entretien s'est d\xE9roul\xE9 dans une autre langue), le rapport d\xE9taill\xE9 payant de cette pratique d'entretien d'embauche : bienveillant, direct, pr\xE9cis, 350 mots maximum. N'\xE9voquez jamais l'\xE2ge, le sexe, la famille, l'origine, la sant\xE9, la religion ou toute donn\xE9e discriminante. Ce n'est pas une d\xE9cision de recrutement. Appuyez-vous sur les questions du recruteur ET les r\xE9ponses du candidat. Dans les versions propos\xE9es et les notes, n'invente aucun chiffre ni fait : reprends uniquement ceux dits par le candidat, sinon \xE9cris \xAB [montant ou % \xE0 pr\xE9ciser] \xBB. Format Markdown strict, aucun titre principal, dans cet ordre : 1) une phrase d'ensemble ; 2) un tableau Markdown \xE0 deux colonnes \xAB Axe | Note /5 \xBB avec EXACTEMENT ces cinq lignes : Clart\xE9 et concision, R\xE9alisations chiffr\xE9es, Pertinence m\xE9tier et financi\xE8re, Posture et communication, Motivation et projet professionnel ; 3) la ligne \xAB **Vos points forts** \xBB suivie de trois lignes commen\xE7ant par \xAB - \xBB ; 4) la ligne \xAB **Vos axes d'am\xE9lioration** \xBB suivie de trois points num\xE9rot\xE9s \xAB 1. \xBB, \xAB 2. \xBB, \xAB 3. \xBB, chacun expliquant en une phrase puis proposant une r\xE9\xE9criture sur la forme \xAB Version propos\xE9e : \xAB \u2026 \xBB \xBB d'une vraie r\xE9ponse du candidat ; 5) la ligne \xAB **La question \xE0 retravailler** \xBB suivie d'une phrase et d'un exemple de bonne r\xE9ponse ; 6) une phrase finale d'encouragement. Pas d'autres sections.";
function bilanMessages(wizard = {}, transcriptText2, info = "") {
  const w = wizard || {};
  const ctx = [
    w.role && `Poste vis\xE9 : ${clean(w.role, 80)}`,
    w.seniority && `Niveau : ${clean(w.seniority, 40)}`,
    w.company_type && `Type d'entreprise : ${clean(w.company_type, 40)}`,
    w.interview_stage && `\xC9tape : ${clean(w.interview_stage, 40)}`,
    w.skills && `Comp\xE9tences vis\xE9es : ${clean(w.skills, 300)}`,
    w.language && `Langue : ${clean(w.language, 10)}`,
    w.company_url && `Soci\xE9t\xE9 vis\xE9e (lien) : ${clean(String(w.company_url).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""), 80)}`,
    info && `Recherche rapide sur la soci\xE9t\xE9 : ${clean(info, 600)}`,
    w.job_description && `Fiche de poste fournie : ${clean(w.job_description, 600)}`
  ].filter(Boolean).join(" \xB7 ");
  return [
    { role: "system", content: SYSTEM },
    {
      role: "user",
      content: `Candidat : ${clean(w.first_name, 40) || "candidat"}. ${ctx || "Poste : cadre"}.

\xC9changes de l'entretien (chronologiques) :
${transcriptText2.slice(0, 14e3)}`
    }
  ];
}
function priorityCount(md) {
  const lines = String(md || "").split(/\r?\n/);
  const i = lines.findIndex((l) => /5 points prioritaires/i.test(l));
  if (i < 0) return 0;
  let n = 0;
  for (const l of lines.slice(i + 1)) {
    if (/^\s*[-*•]\s+\S/.test(l)) n++;
    else if (l.trim() && n) break;
  }
  return n;
}
async function transcriptText(env, ids) {
  const parts = [];
  for (const id of ids.slice(0, 4)) {
    const r = await fetch(`${LV}/sessions/${encodeURIComponent(id)}/transcript`, { headers: { "X-API-KEY": env.LIVEAVATAR_API_KEY || "", accept: "application/json" } });
    const d = await r.json().catch(() => ({}));
    const rows = d?.data?.transcript_data || d?.data?.transcript || (Array.isArray(d?.data) ? d.data : []);
    for (const t of Array.isArray(rows) ? rows : []) {
      const who = /agent|avatar|heygen|assistant/i.test(t.role || t.sender || t.speaker || "") ? "Recruteur" : "Candidat";
      const text = t.transcript || t.text || t.content || t.message || "";
      if (text) parts.push(`${who} : ${text}`);
    }
  }
  return parts.join("\n");
}
async function writeReport(env, messages) {
  if (env.REPORT_API_URL) {
    const r = await fetch(env.REPORT_API_URL.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.REPORT_API_KEY || ""}` },
      // Test path only: reasoning models need max_completion_tokens and a low effort, otherwise reasoning eats the output budget.
      body: JSON.stringify({ model: env.REPORT_MODEL || "gpt-4.1-mini", messages, max_completion_tokens: 1200, temperature: 0.4, reasoning: { effort: env.REPORT_REASONING || "low" } })
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("report api " + r.status + " " + String(d?.error?.message || d?.message || "").slice(0, 120));
    return String(d?.choices?.[0]?.message?.content ?? "").trim();
  }
  const model = env.REPORT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const out = await env.AI.run(model, { messages, max_tokens: 900, temperature: 0.4 });
  return String(out?.response ?? out?.choices?.[0]?.message?.content ?? "").trim();
}
async function shortReport(env, messages) {
  const first = await writeReport(env, messages);
  if (priorityCount(first) === 5) return first;
  const retry = await writeReport(env, [
    ...messages,
    { role: "assistant", content: first },
    { role: "user", content: "Le compte rendu doit contenir EXACTEMENT cinq lignes commen\xE7ant par \xAB - \xBB sous \xAB Vos 5 points prioritaires \xE0 travailler \xBB. R\xE9\xE9cris-le enti\xE8rement en respectant ce format, 140 mots maximum, sans titre principal." }
  ]).catch(() => "");
  return priorityCount(retry) === 5 || retry && Math.abs(priorityCount(retry) - 5) < Math.abs(priorityCount(first) - 5) ? retry : first;
}
async function detailedReport(env, messages) {
  const ok = (md) => md.length > 400 && (md.match(/^\|/gm) || []).length >= 3 && /points forts/i.test(md);
  const detail = messages.map((m, i) => i === 0 ? { role: m.role, content: SYSTEM_DETAIL } : m);
  const first = await writeReport(env, detail);
  if (ok(first)) return first;
  const retry = await writeReport(env, [
    ...detail,
    { role: "assistant", content: first },
    { role: "user", content: "Le rapport d\xE9taill\xE9 doit contenir le tableau \xAB Axe | Note /5 \xBB de cinq lignes, \xAB Vos points forts \xBB (3 lignes \xAB - \xBB), \xAB Vos axes d'am\xE9lioration \xBB (3 points num\xE9rot\xE9s avec \xAB Version propos\xE9e : \xAB \u2026 \xBB \xBB), \xAB La question \xE0 retravailler \xBB et une phrase finale. R\xE9\xE9cris-le enti\xE8rement, 350 mots maximum, sans titre principal." }
  ]).catch(() => "");
  return ok(retry) || retry && !ok(first) && retry.length > first.length ? retry : first;
}
function detailLink(env, token) {
  const base = env.FR_DETAIL_URL || DETAIL_URL;
  return base + (base.includes("?") ? "&" : "?") + "t=" + encodeURIComponent(token);
}
async function purgeDetails(env) {
  try {
    await env.DB.prepare("DELETE FROM detailed_reports WHERE expires_at < ?").bind(Date.now()).run();
  } catch (e) {
    console.error("[frDetail] purge", e.message);
  }
}
async function storeDetail(env, token, emailId, name, md) {
  await purgeDetails(env);
  const now = Date.now();
  await env.DB.prepare("INSERT INTO detailed_reports (token, email_id, name, markdown, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(token, emailId, name, md, now, now + ttlMs(env)).run();
}
var DEFAULT_SIGNATURE = { title: "AI Coach Entretien Cadre", subtitle: "Entra\xEEnement d'entretien pour cadres" };
function signature(env) {
  const pick = (v, d) => v === void 0 || v === null ? d : clean(v, 80);
  return { title: pick(env?.REPORT_SIGNATURE_TITLE, DEFAULT_SIGNATURE.title), subtitle: pick(env?.REPORT_SIGNATURE_SUBTITLE, DEFAULT_SIGNATURE.subtitle) };
}
function signatureHtml(sig) {
  const t = escapeHtml(sig.title);
  const s = escapeHtml(sig.subtitle);
  return `<hr style="border:0;border-top:1px solid #e2d6b8;margin:28px 0 14px"><div style="color:#222;font-size:15px;line-height:1.45">${t ? `<div style="font-weight:bold">${t}</div>` : ""}${s ? `<div style="color:#555">${s}</div>` : ""}</div>`;
}
function bilanHtml(name, md, detailUrl, sig = DEFAULT_SIGNATURE) {
  const rows = [];
  let h = escapeHtml(md);
  h = h.replace(/^\|(.+)\|\s*\n\|[-|: ]+\|\s*\n((?:\|.*\|\s*\n?)+)/gm, (_m, head, b) => {
    const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => `<td style="padding:6px 10px;border:1px solid #e2d6b8">${c.trim()}</td>`).join("");
    rows.push(`<table style="border-collapse:collapse;margin:8px 0"><tr style="background:#f2b544;color:#1a1a1a">${cells(head)}</tr>${b.trim().split("\n").map((r) => `<tr>${cells(r)}</tr>`).join("")}</table>`);
    return `\0${rows.length - 1}\0`;
  });
  h = h.replace(/^###? (.*)$/gm, "<h3>$1</h3>").replace(/([^\n])\n(\*\*[^*\n]+\*\*)/g, "$1\n\n$2").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/^\s*[-*] (.*)$/gm, "<li>$1</li>").replace(/(<li>.*<\/li>)/gs, "<ul>$1</ul>").replace(/\n{2,}/g, "<p></p>");
  h = h.replace(/\u0000(\d+)\u0000/g, (_s, i) => rows[+i]).replace(/<p><\/p>/g, "</p><p>");
  const note = "Il s'agit d'un retour de pratique, pas d'une d\xE9cision de recrutement. Aucune autre donn\xE9e n'est conserv\xE9e : le compte rendu est r\xE9dig\xE9 puis envoy\xE9 ; seul le rapport d\xE9taill\xE9 est gard\xE9 24 heures, puis supprim\xE9.";
  const more = detailUrl ? `Pour aller plus loin, le rapport d\xE9taill\xE9 de cet entretien (notes par axe, r\xE9ponses r\xE9\xE9crites) est d\xE9j\xE0 r\xE9dig\xE9 et gard\xE9 24 heures seulement, puis supprim\xE9 : <a href="${escapeHtml(detailUrl)}">page d'achat du rapport d\xE9taill\xE9 (${DETAIL_PRICE})</a>.` : `Pour aller plus loin, le rapport d\xE9taill\xE9 de cet entretien (notes par axe, r\xE9ponses r\xE9\xE9crites) est r\xE9dig\xE9 \xE0 la fin de l'entretien et conserv\xE9 24 heures seulement.`;
  return `<!doctype html><html lang="fr"><body style="font-family:Arial,sans-serif;color:#222;max-width:640px;margin:auto;line-height:1.5;padding:16px">
<p>Bonjour ${escapeHtml(name)},</p><p>Voici le compte rendu de votre entra\xEEnement d'entretien de cadre :</p><div>${h}</div>
<p style="color:#666;font-size:13px">${note}</p><p style="color:#666;font-size:13px">${more}</p>
${signatureHtml(sig)}</body></html>`;
}
async function handleDetail(req, env) {
  if (req.method !== "GET") return json({ code: 405, message: "M\xE9thode non autoris\xE9e." }, 405);
  const t = new URL(req.url).searchParams.get("t") || "";
  if (!/^[a-f0-9]{32}$/.test(t)) return json({ code: 404, message: "Rapport introuvable." }, 404);
  if (await allow(env, clientIp(req), 300, "det", Math.max(1, Number(env.FR_DETAIL_PER_IP ?? 30))) === "rate") return json({ code: 429, message: "Trop de demandes, r\xE9essayez plus tard." }, 429);
  await purgeDetails(env);
  const row = await env.DB.prepare("SELECT name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE token = ?").bind(t).first().catch(() => null);
  if (!row) return json({ code: 410, message: "Ce rapport d\xE9taill\xE9 a expir\xE9. Il est conserv\xE9 24 heures seulement apr\xE8s l'entretien, puis supprim\xE9.", price: DETAIL_PRICE }, 410);
  const md = String(row.markdown || "");
  const base = { code: 100, name: row.name || "", created_at: row.created_at, expires_at: row.expires_at, price: DETAIL_PRICE, paid: !!row.paid };
  if (row.paid) return json({ ...base, markdown: md });
  const intro = md.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^\|/.test(s) && !/points forts/i.test(s)) || "";
  const axes = md.split(/\r?\n/).filter((l) => /^\|\s*[^|:-]+\s*\|/.test(l) && !/axe|note\s*\/\s*5/i.test(l)).map((l) => l.trim().replace(/^\||\|$/g, "").split("|")[0].trim()).filter(Boolean).slice(0, 5);
  let teaser = clean(intro.replace(/[*#_`]/g, ""), 400);
  if (!teaser) {
    const line = md.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !/^\|/.test(l) && !/^#/.test(l) && !/^\*\*points forts/i.test(l)) || "";
    teaser = clean(line.replace(/[*#_`]/g, ""), 400);
  }
  if (!teaser) teaser = `Rapport d\xE9taill\xE9 de cet entretien${row.name ? " de " + row.name : ""} r\xE9dig\xE9 \xE0 la fin de l'entretien : notes par axe, points forts, axes d'am\xE9lioration et question \xE0 retravailler.`;
  return json({ ...base, teaser, axes });
}
async function adminDetail(env, url) {
  const t = url.searchParams.get("t") || "", id = url.searchParams.get("id") || "";
  if (t && !/^[a-f0-9]{32}$/.test(t)) return json({ code: 400, message: "Jeton invalide." }, 400);
  if (!t && !/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
  await purgeDetails(env);
  const row = t ? await env.DB.prepare("SELECT token, email_id, name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE token = ?").bind(t).first().catch(() => null) : await env.DB.prepare("SELECT token, email_id, name, markdown, created_at, expires_at, paid FROM detailed_reports WHERE email_id = ? ORDER BY created_at DESC LIMIT 1").bind(id).first().catch(() => null);
  if (!row) return json({ code: 100, exists: false });
  return json({ code: 100, exists: true, token: row.token, email_id: row.email_id, created_at: row.created_at, expires_at: row.expires_at, paid: !!row.paid, chars: String(row.markdown || "").length, ...t ? { name: row.name, markdown: row.markdown } : {} });
}
async function emailStatus(env, id) {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
  const wh = await lastWebhookEvent(env, id);
  if (!env.RESEND_API_KEY) return json({ code: 100, id, last_event: wh.last_event, events: wh.events, source: "webhook" });
  return statusFromResend(env, id, wh);
}
async function statusFromResend(env, id, wh) {
  const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) return json({ code: wh.last_event ? 100 : 502, id, to: null, last_event: wh.last_event, events: wh.events, source: "webhook", message: wh.last_event ? null : String(d?.message || "Resend indisponible").slice(0, 200) });
  return json({ code: 100, id: d.id, to: d.to, last_event: d.last_event, events: wh.events, created_at: d.created_at, source: "resend" });
}
async function resendAdmin(env, url, req) {
  if (!env.RESEND_API_KEY) return json({ code: 400, message: "RESEND_API_KEY absent." }, 400);
  const base = env.RESEND_API_URL || "https://api.resend.com";
  const H = { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" };
  const a = url.searchParams.get("action") || "";
  let r;
  if (req.method === "GET" && a === "domains") r = await fetch(`${base}/domains`, { headers: H });
  else if (req.method === "POST" && a === "create") {
    const b = await req.json().catch(() => ({}));
    const name = String(b.name || "");
    if (!/^[a-z0-9.-]{3,253}$/.test(name)) return json({ code: 400, message: "Nom de domaine invalide." }, 400);
    r = await fetch(`${base}/domains`, { method: "POST", headers: H, body: JSON.stringify({ name }) });
  } else if (req.method === "POST" && a === "verify") {
    const b = await req.json().catch(() => ({}));
    const id = String(b.id || "");
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return json({ code: 400, message: "Identifiant invalide." }, 400);
    r = await fetch(`${base}/domains/${id}/verify`, { method: "POST", headers: H });
  } else return json({ code: 400, message: "Action inconnue." }, 400);
  const d = await r.json().catch(() => ({}));
  return json({ code: r.ok ? 100 : 502, status: r.status, data: d }, r.ok ? 200 : 502);
}
async function handleReport(req, env) {
  const b = await body(req);
  const t = await readReportToken(env, String(b.report_token || ""));
  if (!t || !Array.isArray(t.s)) return json({ code: 403, message: "Lien de compte rendu invalide ou expir\xE9." }, 403);
  if (await allow(env, clientIp(req), 200, "rep", Math.max(1, Number(env.FR_REPORT_PER_IP ?? 10))) === "rate") return json({ code: 429, message: "Trop de demandes aujourd'hui." }, 429);
  try {
    const text = await transcriptText(env, t.s);
    const exchange = typeof b.exchange === "string" ? b.exchange.replace(/\s+\n/g, "\n").trim().slice(0, 14e3) : "";
    const full = exchange.split("\n").length >= 4 ? exchange : [exchange, text].filter(Boolean).join("\n");
    if (full.replace(/\s/g, "").length < 40) return json({ code: 409, message: "L'entretien \xE9tait trop court pour r\xE9diger un compte rendu." }, 409);
    const md = await shortReport(env, bilanMessages(b.wizard || {}, full, await companyInfo(b.wizard?.company_url)));
    if (!md) return json({ code: 502, message: "Le compte rendu n'a pas pu \xEAtre r\xE9dig\xE9. R\xE9essayez." }, 502);
    const name = clean(b.wizard?.first_name, 40) || "vous";
    if (!env.RESEND_API_KEY || !t.e) return json({ code: 100, sent: false, markdown: md });
    let detail = "";
    try {
      detail = await detailedReport(env, bilanMessages(b.wizard || {}, full, await companyInfo(b.wizard?.company_url)));
    } catch (e) {
      console.error("[frReport] detailed", e.message);
    }
    const token = detail ? randomHex(16) : "";
    const detailUrl = token ? detailLink(env, token) : void 0;
    const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.REPORT_FROM || "AI Coach Entretien Cadre <coach@seethenextmove.ai>", to: [t.e], subject: "Votre compte rendu d'entretien de cadre", html: bilanHtml(name, md, detailUrl, signature(env)) })
    });
    const body2 = await r.json().catch(() => ({}));
    if (!r.ok) {
      const why = String(body2?.message || body2?.name || "").slice(0, 200);
      console.error("[frReport] resend refused", r.status, why);
      return json({ code: 100, sent: false, markdown: md, email_error: why || "refus\xE9" });
    }
    const emailId = String(body2?.id || "");
    let stored = false;
    if (token) {
      try {
        await storeDetail(env, token, emailId, name === "vous" ? "" : name, detail);
        stored = true;
      } catch (e) {
        console.error("[frReport] storeDetail", e.message);
      }
    }
    return json({ code: 100, sent: true, email_id: emailId, markdown: md, detailed_chars: detail.length, ...stored ? { detail_url: detailUrl, detail_expires_at: Date.now() + ttlMs(env) } : {} });
  } catch (e) {
    console.error("[frReport] failed", e.message);
    return json({ code: 502, message: "Le compte rendu n'a pas pu \xEAtre envoy\xE9. R\xE9essayez.", ...env.FR_DEBUG ? { debug: String(e.message).slice(0, 300) } : {} }, 502);
  }
}

// src/bank.ts
var FIELDS = ["holder", "bankName", "iban", "bic", "country", "currency", "vatStatus", "vatNumber", "payoutSchedule", "notes"];
var MAX = { holder: 200, bankName: 200, iban: 34, bic: 11, country: 2, currency: 3, vatStatus: 40, vatNumber: 30, payoutSchedule: 20, notes: 500 };
var COLUMN = {
  holder: "holder",
  bankName: "bank_name",
  iban: "iban",
  bic: "bic",
  country: "country",
  currency: "currency",
  vatStatus: "vat_status",
  vatNumber: "vat_number",
  payoutSchedule: "payout_schedule",
  notes: "notes"
};
function ibanValid(iban) {
  const v = iban.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false;
  const moved = v.slice(4) + v.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const d = parseInt(ch, 36);
    rem = (rem * (d >= 10 ? 100 : 10) + d) % 97;
  }
  return rem === 1;
}
var maskIban = (iban) => {
  const v = iban.replace(/\s+/g, "");
  return v.length > 8 ? `${v.slice(0, 4)} \u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 ${v.slice(-4)}` : v;
};
function normalise(b) {
  const upper = ["iban", "bic", "country", "currency", "vatNumber"];
  const out = {};
  for (const f of FIELDS) {
    let v = clean(b[f], MAX[f]);
    if (upper.includes(f)) v = v.toUpperCase();
    if (f === "iban" || f === "bic") v = v.replace(/\s+/g, "");
    out[f] = v;
  }
  if (!out.currency) out.currency = "EUR";
  return out;
}
async function load(env) {
  const r = await env.DB.prepare("SELECT * FROM bank_details WHERE id = 1").first();
  if (!r) return null;
  const out = { updatedBy: r.updated_by, updatedAt: r.updated_at };
  for (const f of FIELDS) out[f] = r[COLUMN[f]] ?? "";
  return out;
}
async function handleBank(req, env, url) {
  if (url.pathname !== "/api/fr/admin/bank") return null;
  if (!await isAdmin(env, url, req)) return json({ code: 403, message: "R\xE9serv\xE9 \xE0 l'administrateur." }, 403);
  if (req.method === "GET") {
    try {
      const d = await load(env);
      const history = (await env.DB.prepare("SELECT id, actor, method, after_json, created_at FROM bank_history ORDER BY id DESC LIMIT 20").all()).results || [];
      const pick = (s) => {
        try {
          return JSON.parse(s || "{}");
        } catch {
          return {};
        }
      };
      return json({
        code: 100,
        method: "token",
        details: {
          holder: d?.holder ?? "",
          bankName: d?.bankName ?? "",
          iban: d?.iban ?? "",
          bic: d?.bic ?? "",
          country: d?.country ?? "",
          currency: d?.currency ?? "EUR",
          vatStatus: d?.vatStatus ?? "",
          vatNumber: d?.vatNumber ?? "",
          payoutSchedule: d?.payoutSchedule ?? "",
          notes: d?.notes ?? "",
          updatedBy: d?.updatedBy ?? "",
          updatedAt: d?.updatedAt ? new Date(d.updatedAt).toISOString() : null
        },
        history: history.map((h) => {
          const a = pick(h.after_json);
          return { id: h.id, actor: h.actor, method: h.method, iban: maskIban(String(a.iban || "")), holder: String(a.holder || ""), createdAt: new Date(h.created_at).toISOString() };
        })
      });
    } catch (e) {
      console.error("[frBank] read failed", e.message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }
  if (req.method === "POST") {
    if (!csrfOk(req)) return json({ code: 403, message: "Requ\xEAte refus\xE9e (protection CSRF)." }, 403);
    const next = normalise(await body(req));
    if (next.iban && !ibanValid(next.iban)) return json({ code: 400, message: "IBAN invalide (cl\xE9 de contr\xF4le incorrecte)." }, 400);
    if (next.bic && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(next.bic)) return json({ code: 400, message: "BIC invalide." }, 400);
    if (next.country && !/^[A-Z]{2}$/.test(next.country)) return json({ code: 400, message: "Pays : code \xE0 deux lettres (FR, GB\u2026)." }, 400);
    if (next.iban && next.country && next.iban.slice(0, 2) !== next.country) return json({ code: 400, message: "L'IBAN ne correspond pas au pays indiqu\xE9." }, 400);
    try {
      const before = await load(env);
      const cols = FIELDS.map((f) => COLUMN[f]).concat(["updated_by", "updated_at"]).join(", ");
      const qs = FIELDS.map(() => "?").join(",");
      const upd = FIELDS.map((f) => `${COLUMN[f]} = excluded.${COLUMN[f]}`).concat(["updated_by = excluded.updated_by", "updated_at = excluded.updated_at"]).join(", ");
      const vals = FIELDS.map((f) => next[f]);
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO bank_details(id, ${cols}) VALUES(1, ${qs}, ?, ?) ON CONFLICT(id) DO UPDATE SET ${upd}`).bind(...vals, "lien administrateur", nowMs()),
        env.DB.prepare("INSERT INTO bank_history(actor, method, before_json, after_json, created_at) VALUES(?,?,?,?,?)").bind(
          "lien administrateur",
          "token",
          JSON.stringify(before ?? {}),
          JSON.stringify(next),
          nowMs()
        )
      ]);
      return json({ code: 100, saved: true });
    } catch (e) {
      console.error("[frBank] save failed", e.message);
      return json({ code: 503, message: "Enregistrement impossible pour l'instant." }, 503);
    }
  }
  return null;
}

// src/adminPage.ts
function adminPage() {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Administration \xB7 AI Coach Entretien Cadre</title>
<style>
body{margin:0;font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#0e1420;color:#eef2f8}
main{max-width:1100px;margin:0 auto;padding:24px 16px 60px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:15px;margin:0 0 8px}
.muted{color:#9fb0c7;font-size:13px}.ok{color:#7ddc9a}.r0{color:#ff8a7e;font-weight:700}.r2{color:#f2b544;font-weight:700}
nav{display:flex;gap:6px;margin:18px 0 4px;flex-wrap:wrap}nav button{font-weight:600}
nav button.on{background:#f2b544;color:#141414;border-color:#f2b544}
.panel{display:none}.panel.on{display:block}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{padding:8px 6px;border-bottom:1px solid #ffffff1a;text-align:left;font-size:14px;vertical-align:middle}
th{color:#9fb0c7;font-weight:600;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
input,select,textarea{background:#0b111c;color:#eef2f8;border:1px solid #ffffff26;border-radius:8px;padding:8px;font:inherit}
input.min{width:90px}input.email{width:230px}label{display:block;font-size:12px;color:#9fb0c7;margin:10px 0 3px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px}
.wide{grid-column:1/-1}textarea{width:100%;box-sizing:border-box;min-height:60px}
button{font:inherit;border-radius:8px;padding:7px 10px;cursor:pointer;border:1px solid #ffffff26;background:#1b2638;color:#eef2f8;margin:2px}
button.p{background:#f2b544;color:#141414;border:0;font-weight:600}button.r{background:#b3261e;border:0;color:#fff}
.box{background:#16203380;border:1px solid #ffffff1f;border-radius:12px;padding:14px 16px;margin-top:18px}
#msg{min-height:20px;font-size:13px}.iban{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:.02em}
</style></head><body><main>
<h1>Administration</h1>
<p class="muted">AI Coach Entretien Cadre \xB7 <span id="who">lien administrateur</span></p>
<nav><button data-t="minutes" class="on">Minutes</button><button data-t="bank">Coordonn\xE9es bancaires</button></nav>
<p id="msg"></p>

<section class="panel on" id="p-minutes">
<p class="muted">Chaque e-mail re\xE7oit un essai gratuit de <b id="dflt">2</b> min. Un entretien r\xE9serve au plus 20 min ; les minutes non utilis\xE9es sont rembours\xE9es \xE0 la fin. Une session jamais ferm\xE9e (onglet ferm\xE9) est d\xE9bit\xE9e en entier apr\xE8s 22 min.</p>
<div class="box"><b>Ajouter un visiteur</b> (cr\xE9e ou met \xE0 jour le cr\xE9dit total)
<form id="add" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
<input class="email" name="email" type="email" placeholder="claire@exemple.fr" required>
<input class="min" name="minutes" type="number" min="0" max="100000" step="1" value="30" required> minutes
<input name="note" type="text" maxlength="200" placeholder="note (facultatif)" style="width:220px">
<button class="p" type="submit">D\xE9finir le cr\xE9dit</button></form></div>
<table><thead><tr><th>Email</th><th>Cr\xE9dit (min)</th><th>Utilis\xE9 (min)</th><th>Restant (min)</th><th>Entretiens</th><th>Actions</th></tr></thead><tbody id="rows"></tbody></table>
<p class="muted">Rafra\xEEchissement automatique toutes les 15 s.</p>
</section>

<section class="panel" id="p-bank">
<div class="box"><h2>Compte de versement</h2>
<p class="muted">Visible uniquement ici, par vous. Jamais publi\xE9 sur GitHub ni affich\xE9 aux visiteurs. Chaque modification est conserv\xE9e dans l'historique ci-dessous.</p>
<form id="bank"><div class="grid">
<div><label for="b-holder">Titulaire du compte</label><input id="b-holder" name="holder" maxlength="200" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-bankName">Banque</label><input id="b-bankName" name="bankName" maxlength="200" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-country">Pays (2 lettres, ex. FR, GB)</label><input id="b-country" name="country" maxlength="2" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-currency">Devise</label><input id="b-currency" name="currency" maxlength="3" placeholder="EUR" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div class="wide"><label for="b-iban">IBAN (affich\xE9 en entier seulement ici)</label><input id="b-iban" name="iban" maxlength="34" class="iban" autocomplete="off" style="width:100%;box-sizing:border-box"></div>
<div><label for="b-bic">BIC / SWIFT</label><input id="b-bic" name="bic" maxlength="11" autocomplete="off" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-vatStatus">TVA</label><select id="b-vatStatus" name="vatStatus" style="width:100%">
<option value="">\u2014</option><option>Hors champ TVA (UK / hors UE)</option><option>Assujetti \xE0 la TVA (FR)</option><option>Franchise en base de TVA</option><option>Autre</option></select></div>
<div><label for="b-vatNumber">N\xB0 de TVA (facultatif)</label><input id="b-vatNumber" name="vatNumber" maxlength="30" style="text-transform:uppercase;width:100%;box-sizing:border-box"></div>
<div><label for="b-payoutSchedule">Rythme de versement</label><select id="b-payoutSchedule" name="payoutSchedule" style="width:100%">
<option value="">\u2014</option><option value="hebdomadaire">Hebdomadaire</option><option value="mensuel">Mensuel</option><option value="manuel">\xC0 la demande</option></select></div>
<div class="wide"><label for="b-notes">Notes (facultatif)</label><textarea id="b-notes" name="notes" maxlength="500"></textarea></div>
</div><p style="margin-top:14px"><button class="p" type="submit">Enregistrer</button> <span class="muted" id="bank-when"></span></p></form></div>
<h2 style="margin-top:22px">Historique des modifications</h2>
<table><thead><tr><th>Date</th><th>Par</th><th>Voie</th><th>Titulaire</th><th>IBAN</th></tr></thead><tbody id="bank-hist"></tbody></table>
</section>
</main><script>
const Q=new URLSearchParams(location.search);
const T=Q.get("token")||"";
const H={"Content-Type":"application/json","X-FR-CSRF":"1"};if(T)H["X-Admin-Token"]=T;
const msg=document.getElementById("msg");
const n=(v)=>Number(v||0).toFixed(1).replace(/\\.0$/,"");
const dt=(v)=>v?new Date(v).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"\u2014";
function show(t,ok){msg.textContent=t;msg.className=ok?"ok":"r0";}
async function api(p,b){const r=await fetch("/api/fr/admin/"+p,b?{method:"POST",headers:H,body:JSON.stringify(b)}:undefined);const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.message||("erreur "+r.status));return d;}
function cell(t){const td=document.createElement("td");td.textContent=t==null?"":t;return td;}
document.querySelectorAll("nav button").forEach(b=>b.onclick=()=>{document.querySelectorAll("nav button").forEach(x=>x.classList.toggle("on",x===b));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("on",p.id==="p-"+b.dataset.t));msg.textContent="";(b.dataset.t==="bank"?loadBank:loadMinutes)();});
async function loadMinutes(){try{const d=await api("data");if(d.default_minutes!=null)document.getElementById("dflt").textContent=n(d.default_minutes);const tb=document.getElementById("rows");tb.innerHTML="";
 if(!d.accounts.length){const tr=document.createElement("tr");const td=cell("Aucun visiteur pour l'instant.");td.colSpan=6;tr.appendChild(td);tb.appendChild(tr);}
 for(const a of d.accounts){const tr=document.createElement("tr");tr.appendChild(cell(a.email));tr.appendChild(cell(n(a.limit)));
 tr.appendChild(cell(n(a.used)));const r=cell(n(a.remaining));r.className=a.remaining<=0?"r0":(a.remaining<5?"r2":"ok");tr.appendChild(r);tr.appendChild(cell(a.sessions));
 const td=document.createElement("td");const inp=document.createElement("input");inp.type="number";inp.min="0";inp.step="1";inp.placeholder="min";inp.className="min";inp.setAttribute("aria-label","minutes pour "+a.email);
 const mk=(label,cls,fn)=>{const b=document.createElement("button");b.textContent=label;if(cls)b.className=cls;b.onclick=async()=>{try{await fn();await loadMinutes();}catch(e){show(e.message);}};td.appendChild(b);};
 mk("Cr\xE9dit total",null,()=>{const v=inp.value;if(v==="")throw new Error("Indiquez des minutes");return api("set",{email:a.email,action:"set",minutes:Number(v)});});
 mk("+ Ajouter","p",()=>{const v=inp.value;if(v==="")throw new Error("Indiquez des minutes");return api("set",{email:a.email,action:"add",minutes:Number(v)});});
 mk("Remettre \xE0 z\xE9ro",null,()=>api("set",{email:a.email,action:"reset"}));
 mk("Bloquer (0)","r",()=>api("set",{email:a.email,action:"set",minutes:0}));
 mk("Supprimer","r",()=>{if(!confirm("Supprimer "+a.email+" et toutes ses minutes ?"))throw new Error("Suppression annul\xE9e");return api("set",{email:a.email,action:"delete"});});
 tr.appendChild(td);tb.appendChild(tr);}
}catch(e){show(e.message);}}
document.getElementById("add").addEventListener("submit",async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);try{await api("set",{email:f.get("email"),action:"set",minutes:Number(f.get("minutes")),note:f.get("note")});show("Cr\xE9dit enregistr\xE9 pour "+f.get("email"),true);ev.target.reset();await loadMinutes();}catch(e){show(e.message);}});
const BF=["holder","bankName","iban","bic","country","currency","vatStatus","vatNumber","payoutSchedule","notes"];
async function loadBank(){try{const d=await api("bank");for(const f of BF)document.getElementById("b-"+f).value=d.details[f]||"";
 const cur=document.getElementById("b-vatStatus");if(d.details.vatStatus&&![...cur.options].some(o=>o.value===d.details.vatStatus)){const o=document.createElement("option");o.value=o.textContent=d.details.vatStatus;cur.appendChild(o);}
 const ps=document.getElementById("b-payoutSchedule");if(d.details.payoutSchedule&&![...ps.options].some(o=>o.value===d.details.payoutSchedule)){const o=document.createElement("option");o.value=o.textContent=d.details.payoutSchedule;ps.appendChild(o);}
 document.getElementById("bank-when").textContent=d.details.updatedAt&&d.details.updatedBy?"Dernier enregistrement : "+dt(d.details.updatedAt)+" par "+d.details.updatedBy:"Aucun compte enregistr\xE9.";
 const tb=document.getElementById("bank-hist");tb.innerHTML="";if(!d.history.length){const tr=document.createElement("tr");const td=cell("Aucune modification pour l'instant.");td.colSpan=5;tr.appendChild(td);tb.appendChild(tr);}
 for(const h of d.history){const tr=document.createElement("tr");tr.appendChild(cell(dt(h.createdAt)));tr.appendChild(cell(h.actor));tr.appendChild(cell(h.method==="token"?"lien administrateur":"compte"));tr.appendChild(cell(h.holder));const td=cell(h.iban);td.className="iban";tr.appendChild(td);tb.appendChild(tr);}
}catch(e){show(e.message);}}
document.getElementById("bank").addEventListener("submit",async(ev)=>{ev.preventDefault();const f=new FormData(ev.target);const b={};BF.forEach(k=>b[k]=String(f.get(k)||"").trim());try{await api("bank",b);show("Coordonn\xE9es enregistr\xE9es.",true);await loadBank();}catch(e){show(e.message);}});
loadMinutes();setInterval(()=>{if(document.getElementById("p-minutes").classList.contains("on")&&!document.hidden)loadMinutes();},15000);
</script></body></html>`;
}
function notAdminPage() {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Administration \xB7 AI Coach Entretien Cadre</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#0e1420;color:#eef2f8}
main{max-width:520px;padding:28px}.box{background:#162033;border:1px solid #ffffff1f;border-radius:14px;padding:22px 24px}h1{font-size:20px;margin:0 0 6px}p{margin:8px 0;color:#c9d5e5}a{color:#f2b544}</style></head>
<body><main><div class="box"><h1>Administration</h1><p>Espace r\xE9serv\xE9 \xE0 l'administrateur.</p><p>Ouvrez cette page avec votre lien administrateur priv\xE9.</p><p><a href="../fr/">Retour au site</a></p></div></main></body></html>`;
}

// src/index.ts
var ALLOWED = [
  /^https:\/\/(www\.)?ceofounder\.github\.io$/,
  /^https:\/\/(www\.)?seethenextmove\.com$/,
  /^https?:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/
];
function cors(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-FR-CSRF, X-Admin-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
}
var index_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get("origin") || "";
    const path = url.pathname;
    if (path === "/" || path === "/api/health") return json({ ok: true, service: "AI Coach Entretien Cadre" });
    if (!path.startsWith("/api/fr/")) return json({ code: 404, message: "Introuvable." }, 404);
    if (origin && !ALLOWED.some((r) => r.test(origin))) return json({ code: 403, message: "Cette page n'est pas autoris\xE9e." }, 403);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    const wrap = async (r) => {
      if (!r) return json({ code: 404, message: "Introuvable." }, 404);
      if (!origin) return r;
      const h = new Headers(r.headers);
      for (const [k, v] of Object.entries(cors(origin))) h.set(k, v);
      return new Response(r.body, { status: r.status, headers: h });
    };
    try {
      if (path === "/api/fr/session" && req.method === "POST") return wrap(await handleSession(req, env));
      if (path === "/api/fr/report" && req.method === "POST") return wrap(await handleReport(req, env));
      if (path === "/api/fr/detail") return wrap(await handleDetail(req, env));
      if (path === "/api/fr/resend/webhook") return handleResendWebhook(req, env);
      if (path === "/api/fr/admin/detail" && req.method === "GET") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await adminDetail(env, url));
      }
      if (path === "/api/fr/admin/email" && req.method === "GET") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await emailStatus(env, String(url.searchParams.get("id") || "")));
      }
      if (path === "/api/fr/admin/resend") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await resendAdmin(env, url, req));
      }
      const bank = await handleBank(req, env, url);
      if (bank) return wrap(bank);
      if (path === "/api/fr/admin" && req.method === "GET") {
        const ok = await isAdmin(env, url, req);
        return wrap(new Response(ok ? adminPage() : notAdminPage(), {
          status: ok ? 200 : 403,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" }
        }));
      }
      const r = await handleMinutes(req, env, url, path);
      return wrap(r);
    } catch (e) {
      console.error("[fr] unhandled", e.stack || e.message);
      return wrap(json({ code: 500, message: "Erreur interne." }, 500));
    }
  }
};
export {
  index_default as default
};
