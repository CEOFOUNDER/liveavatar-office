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

// src/reportplan.ts
var FORBID = /(expérience enrichissante|moment agréable|belle expérience|bonne prestation dans l'ensemble|n'hésitez pas)/i;
var RULES = "R\xE8gles : fran\xE7ais, vouvoiement ; jamais l'\xE2ge, le sexe, la famille, l'origine, la sant\xE9, la religion ni aucune donn\xE9e discriminante ; ce n'est pas une d\xE9cision de recrutement. Rien de g\xE9n\xE9rique : chaque affirmation renvoie \xE0 une question pos\xE9e, une r\xE9ponse du candidat, la fiche de poste ou l'entreprise. Aucun compliment sans preuve tir\xE9e de la transcription. N'invente aucun chiffre ni fait : ceux du candidat seulement ; sinon \xE9cris un rep\xE8re entre crochets, par exemple [X jours de d\xE9lai]. Tu ne mets ni titre principal, ni Markdown, ni emoji : du texte simple. \xC9tiquettes \xE0 la fin d'une phrase quand l'information le demande : [[fiche]] (vient de la fiche de poste), [[typique]] (usage courant du m\xE9tier), [[hypoth\xE8se]] (reconstitution). Phrases interdites : \xAB exp\xE9rience enrichissante \xBB, \xAB n'h\xE9sitez pas \xBB.";
var SYS = "Vous \xEAtes un coach de recrutement pour cadres, form\xE9 sur 30 ans de direction en finance et d'entrepreneuriat. Vous r\xE9digez, pour le candidat, un rapport d'entretien d\xE9taill\xE9 de niveau cabinet de recrutement : direct, pr\xE9cis, utile. R\xE9ponds uniquement par un objet JSON valide, sans commentaire. " + RULES;
function ctxText(c) {
  const w = c.wizard || {};
  return [
    `Candidat : ${clean(w.first_name, 40) || "candidat"}`,
    w.role && `Poste vis\xE9 : ${clean(w.role, 120)}`,
    w.job_title && `Intitul\xE9 de la fiche : ${clean(w.job_title, 160)}`,
    w.seniority && `Niveau : ${clean(w.seniority, 60)}`,
    w.company_type && `Type d'entreprise : ${clean(w.company_type, 60)}`,
    w.interview_stage && `\xC9tape : ${clean(w.interview_stage, 60)}`,
    w.skills && `Comp\xE9tences \xE0 valoriser : ${clean(w.skills, 300)}`,
    w.weak && `Point \xE0 travailler : ${clean(w.weak, 200)}`,
    w.company_url && `Soci\xE9t\xE9 vis\xE9e : ${clean(String(w.company_url).replace(/^https?:\/\//i, "").replace(/\/.*$/, ""), 80)}`,
    c.info && `Recherche rapide sur la soci\xE9t\xE9 (source : site officiel) : ${clean(c.info, 1200)}`,
    c.meta.jdText && `Fiche de poste fournie (texte brut, peut \xEAtre incomplet) : ${c.meta.jdText.slice(0, 3500)}`,
    `Date de l'entretien : ${c.meta.date} \xB7 Dur\xE9e : ${c.meta.duration} \xB7 Langue : ${c.meta.language}`
  ].filter(Boolean).join("\n");
}
var SCHEMA_A1 = `{"meta":{"role":"intitul\xE9 du poste pr\xE9par\xE9","company":"nom de la soci\xE9t\xE9","location":"soci\xE9t\xE9, lieu ou \xAB poste \xE0 distance \xBB","candidate":"pr\xE9nom","seniority":"...","company_type":"...","stage":"...","skills":"...","focus":"...","interview_date":"...","duration":"...","language":"...","reference":"..."},
"summary":{"level":"phrase de niveau, 6 mots max","sentence":"3 phrases : niveau atteint et preuve","demands":["3 exigences du poste, 1 ligne"],"strengths":["3 forces, 1 ligne, avec preuve"],"priorities":["3 priorit\xE9s, 1 ligne"],"axes":[{"name":"Clart\xE9 et concision","score":2.0},{"name":"Preuves chiffr\xE9es","score":2.0},{"name":"Pertinence m\xE9tier","score":2.0},{"name":"R\xF4le personnel et diff\xE9renciation","score":2.0},{"name":"Alignement avec l'entreprise","score":2.0}],"message":"40 mots max, le conseil cl\xE9 \xE0 appliquer"}}`;
var SCHEMA_A2 = `{"role_data":{"company_synthesis":"2 paragraphes (220 mots) sur l'entreprise et le poste vus de l'ext\xE9rieur, [[fiche]]/[[typique]]/[[hypoth\xE8se]]","jd_summary":"la fiche reformul\xE9e en 180 \xE0 260 mots (missions, responsabilit\xE9s, profil) ; si absente : 120 mots sur le poste type","jd_note":"une phrase si la fiche est incompl\xE8te ou absente, sinon cha\xEEne vide","cross":["3 points de lecture crois\xE9e fiche + entretien + soci\xE9t\xE9, 30 mots chacun"]},
"context":{"wants":"2 paragraphes, 280 mots : ce que l'entreprise recherche et la valeur qu'elle accorde au poste","kpis":[{"kpi":"indicateur","why":"pourquoi l'entreprise le suit, 20 mots"}],"stakes":[{"stake":"enjeu","happening":"ce qui se passe sur le march\xE9, 20 mots","imposed":"ce que cela impose au poste, 20 mots"}]},
"pitfalls":[{"pitfall":"pi\xE8ge observ\xE9 dans cet entretien","instead":"ce qu'il faut faire \xE0 la place, 20 mots"}]}`;
var SCHEMA_PREPARE = `{"prepare":[{"question":"question probable non pos\xE9e pendant l'entretien","why":"pourquoi elle sera pos\xE9e, 45 mots","base_answer":"r\xE9ponse de base, 110 mots","strong_answer":"r\xE9ponse qui diff\xE9rencie, 160 mots reli\xE9s aux enjeux"}]}`;
var SCHEMA_CLOSE = `{"conclusion":{"synthesis":"2 paragraphes, 230 mots : niveau atteint, ce qui change la donne","strengths":["3 forces \xE0 valoriser, 1 ligne avec preuve"],"actions":["3 actions concr\xE8tes avant l'entretien r\xE9el, 35 mots chacune"],"plan":[{"day":"J1","action":"action concr\xE8te, 25 mots","result":"r\xE9sultat attendu, 15 mots"}],"message":"60 mots max, le conseil cl\xE9 \xE0 appliquer"}}`;
var SCHEMA_QUESTION = `{"q":{"kind":"real" ou "implicit","title":"Question 1 \u2014 intitul\xE9 court de la question","time":"mm:ss","quote":"la question telle que le recruteur l'a formul\xE9e (pour un sujet implicite : la phrase du candidat qui l'a ouvert)","why":"pourquoi cette question est pos\xE9e, 4 phrases (90 mots)","base_answer":"exemple de r\xE9ponse de base, 90 mots","strong_answer":"exemple de r\xE9ponse qui diff\xE9rencie, 150 mots, reli\xE9 aux enjeux de l'entreprise","your_answer":"ce que le candidat a r\xE9pondu, nettoy\xE9, 60 \xE0 110 mots","analysis":"lecture de la r\xE9ponse, 4 phrases (100 mots)","scores":[0],"reasons":["justification 1 ligne"],"if_returns":["4 conseils pour la r\xE9ponse si la question revient, 25 mots chacun"]}}`;
function runLimited(fns) {
  const out = new Array(fns.length);
  let i = 0;
  const worker = async () => {
    while (i < fns.length) {
      const k = i++;
      out[k] = await fns[k]();
    }
  };
  return Promise.all(Array.from({ length: Math.min(3, fns.length) }, worker)).then(() => out);
}
async function llmOnce(env, messages, maxTokens, json2) {
  if (env.REPORT_API_URL) {
    const r = await fetch(env.REPORT_API_URL.replace(/\/+$/, "") + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.REPORT_API_KEY || ""}` },
      body: JSON.stringify({ model: env.REPORT_MODEL || "gpt-4.1-mini", messages, max_completion_tokens: maxTokens, temperature: 0.45, reasoning: { effort: env.REPORT_REASONING || "low" }, ...json2 ? { response_format: { type: "json_object" } } : {} })
    });
    const raw = await r.text();
    let d = {};
    try {
      d = JSON.parse(raw);
    } catch {
    }
    if (globalThis.__DBG) console.log("HTTP", r.status, raw.slice(0, 300));
    if (!r.ok) throw new Error("plan api " + r.status + " " + String(d?.error?.message || raw).slice(0, 120));
    const ch = d?.choices?.[0];
    return { text: String(ch?.message?.content ?? ""), finish: String(ch?.finish_reason || "") };
  }
  const model = env.REPORT_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  let out;
  try {
    out = await env.AI.run(model, { messages, max_tokens: maxTokens, temperature: 0.45, ...json2 ? { response_format: { type: "json_object" } } : {} });
  } catch (e) {
    const m = String(e.message || e);
    if (/\b4006\b|used up your daily free allocation/.test(m)) throw new Error("Quota Workers AI du plan gratuit \xE9puis\xE9 (10 000 neurons/jour) : passer le compte Cloudflare au plan Workers Paid (5 $/mois) ou configurer REPORT_API_URL + REPORT_API_KEY (fournisseur compatible OpenAI).");
    throw e;
  }
  const resp = out?.response;
  return { text: typeof resp === "string" ? resp : resp && typeof resp === "object" ? JSON.stringify(resp) : String(out?.choices?.[0]?.message?.content ?? ""), finish: String(out?.finish_reason ?? out?.choices?.[0]?.finish_reason ?? "") };
}
async function llm(env, sys, user, maxTokens, json2 = true) {
  let messages = [{ role: "system", content: sys }, { role: "user", content: user }];
  let last = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await llmOnce(env, messages, Math.min(4e3, maxTokens + attempt * 400), json2);
    last = r.text;
    const s = last.indexOf("{"), e = last.lastIndexOf("}");
    if (s >= 0 && e > s) {
      try {
        return JSON.parse(last.slice(s, e + 1));
      } catch {
      }
    }
    messages = [...messages, { role: "assistant", content: last.slice(0, 2e3) }, { role: "user", content: "Ta r\xE9ponse JSON \xE9tait invalide ou tronqu\xE9e. Renvoie UNIQUEMENT un objet JSON complet et valide au m\xEAme sch\xE9ma, environ 20 % plus court (textes plus concis, m\xEAmes cl\xE9s)." }];
  }
  throw new Error("plan: JSON absent (" + last.slice(0, 60).replace(/\s+/g, " ") + ")");
}
var arr = (v, n) => (Array.isArray(v) ? v : []).map((x) => clean(typeof x === "string" ? x : x?.text ?? "", 600)).filter(Boolean).slice(0, n);
var txt = (v, n = 1500) => clean(typeof v === "string" ? v : "", n);
var score = (v) => {
  const n = Number(String(v).replace(",", "."));
  return Math.max(1, Math.min(5, Number.isFinite(n) ? Math.round(n * 2) / 2 : 2.5));
};
function normalizeQuestion(q, i) {
  if (!q || typeof q !== "object") return null;
  const quote = txt(q.quote, 500);
  if (!quote) return null;
  const sc = Array.isArray(q.scores) ? q.scores.slice(0, 5).map(score) : [];
  while (sc.length < 5) sc.push(2.5);
  const reasons = Array.isArray(q.reasons) ? q.reasons.slice(0, 5).map((r) => txt(r, 200)) : [];
  while (reasons.length < 5) reasons.push("");
  return {
    kind: q.kind === "implicit" ? "implicit" : "real",
    title: txt(q.title, 110) || `Question ${i + 1}`,
    time: txt(q.time, 12) || "0:00",
    quote,
    why: txt(q.why, 1200),
    base_answer: txt(q.base_answer, 1200),
    strong_answer: txt(q.strong_answer, 1600),
    your_answer: txt(q.your_answer, 1500),
    analysis: txt(q.analysis, 1200),
    scores: sc,
    reasons,
    if_returns: Array.isArray(q.if_returns) ? q.if_returns.slice(0, 4).map((x) => txt(x, 300)) : []
  };
}
function paragraphs(t) {
  return t.split(/\n\s*\n/).map((s) => clean(s, 4e3)).filter(Boolean);
}
async function generatePlan(env, c) {
  const ctx = ctxText(c);
  const tr = c.transcript.slice(0, 16e3);
  const base = `${ctx}

\xC9changes de l'entretien (chronologiques, horodat\xE9s) :
${tr}`;
  const pA = () => llm(env, SYS, `${base}

T\xE2che A1. M\xE9ta-donn\xE9es et r\xE9sum\xE9 d'une page du rapport. Sch\xE9ma (cl\xE9s exactes, texte simple) :
${SCHEMA_A1}
summary.axes reprend les 5 axes dans l'ordre, notes coh\xE9rentes avec les questions (niveau r\xE9ellement observ\xE9, de 1 \xE0 5 par pas de 0,5). ${c.wizard?.first_name ? "Pr\xE9nom du candidat : " + clean(c.wizard.first_name, 40) + "." : ""}`, 1600);
  const pA2 = () => llm(env, SYS, `${base}

T\xE2che A2. Description du poste et donn\xE9es partag\xE9es, contexte de l'entreprise. Sch\xE9ma (cl\xE9s exactes, texte simple) :
${SCHEMA_A2}
Exigences de volume : role_data.company_synthesis 220 mots ; context.wants 280 mots ; context.kpis 4 \xE0 6 lignes ; context.stakes 4 \xE0 6 lignes ; pitfalls 4 \xE0 6 lignes.`, 2600);
  const pD = () => llm(env, SYS, `${base}

T\xE2che D. 4 questions probables pour ce poste qui n'ont PAS \xE9t\xE9 pos\xE9es pendant l'entretien (max 70 mots par champ \xAB why \xBB, 100 mots \xAB base_answer \xBB, 140 mots \xAB strong_answer \xBB). Sch\xE9ma :
${SCHEMA_PREPARE}`, 3200);
  const pE = () => llm(env, SYS, `${base}

T\xE2che E. Conclusion du rapport. Sch\xE9ma :
${SCHEMA_CLOSE}
Exigences : plan sur 7 jours, J1 \xE0 J7.`, 2e3);
  const idx = await llm(env, SYS, `${base}

T\xE2che B. Liste d'abord, sans analyse, les questions \xE0 analyser : {"real":[{"title":"Question 1 \u2014 intitul\xE9 court","time":"mm:ss","quote":"question exacte du recruteur"}],"implicit":[{"title":"Sujet implicite \u2014 intitul\xE9 court","time":"mm:ss","quote":"phrase exacte du candidat qui ouvre le sujet"}]}. \xAB real \xBB = questions r\xE9ellement pos\xE9es par le recruteur (au plus 3, y compris l'ouverture) ; \xAB implicit \xBB = jusqu'\xE0 4 sujets importants trait\xE9s par le candidat sans question, un par sujet : pr\xE9sentation ou parcours, r\xE9alisation chiffr\xE9e, \xE9chec ou apprentissage, projet ou motivation. Horodatage mm:ss depuis le d\xE9but de l'entretien.`, 1200);
  const list = [
    ...(Array.isArray(idx?.real) ? idx.real.slice(0, 3) : []).map((q) => ({ kind: "real", title: txt(q?.title, 110), time: txt(q?.time, 10), quote: txt(q?.quote, 400) })),
    ...(Array.isArray(idx?.implicit) ? idx.implicit.slice(0, 4) : []).map((q) => ({ kind: "implicit", title: txt(q?.title, 110), time: txt(q?.time, 10), quote: txt(q?.quote, 400) }))
  ].filter((q) => q.quote.length > 5);
  if (!list.length) throw new Error("plan: aucune question");
  const qreq = (q) => `Sch\xE9ma :
${SCHEMA_QUESTION}
kind \xAB ${q.kind} \xBB, title \xAB ${q.title} \xBB, time \xAB ${q.time} \xBB, quote = \xAB ${q.quote} \xBB. Exigences : 430 \xE0 560 mots au total ; scores = 5 notes de 1 \xE0 5 par pas de 0,5 dans l'ordre : Clart\xE9 et concision, Preuves chiffr\xE9es, Pertinence m\xE9tier, R\xF4le personnel et diff\xE9renciation, Alignement avec l'entreprise ; sois exigeant et coh\xE9rent (une r\xE9ponse sans chiffre ne d\xE9passe pas 2,5 en Preuves chiffr\xE9es).`;
  const [a, d, e, ...rest] = await runLimited([pA, pD, pE, pA2, ...list.map((q) => () => llm(env, SYS, `${base}

T\xE2che C. Analyse UNIQUEMENT ${q.kind === "real" ? "la question pos\xE9e par le recruteur" : "le sujet implicite ouvert par cette phrase du candidat"} : \xAB ${q.quote} \xBB. ${qreq(q)}`, 1800))]);
  const a2 = rest[0] || {};
  const rawQ = rest.slice(1);
  const qs = rawQ.map((r, i) => normalizeQuestion({ ...r?.q || {}, kind: list[i].kind, title: txt(r?.q?.title, 110) || list[i].title, time: txt(r?.q?.time, 12) || list[i].time, quote: txt(r?.q?.quote, 500) || list[i].quote }, i)).filter(Boolean);
  if (!qs.length) throw new Error("plan: questions illisibles");
  const m = a?.meta || {};
  const w = c.wizard || {};
  const plan = {
    meta: {
      role: txt(m.role, 120) || clean(w.role, 80),
      company: txt(m.company, 80),
      location: txt(m.location, 120),
      candidate: txt(m.candidate, 40) || clean(w.first_name, 40),
      seniority: txt(m.seniority, 80),
      company_type: txt(m.company_type, 80),
      stage: txt(m.stage, 80),
      skills: txt(m.skills, 200),
      focus: txt(m.focus, 120),
      interview_date: txt(m.interview_date, 80) || c.meta.date,
      duration: txt(m.duration, 60) || c.meta.duration,
      language: txt(m.language, 40) || c.meta.language,
      reference: c.meta.reference
    },
    summary: {
      overall: 0,
      level: txt(a?.summary?.level, 80),
      sentence: txt(a?.summary?.sentence, 700),
      demands: arr(a?.summary?.demands, 3),
      strengths: arr(a?.summary?.strengths, 3),
      priorities: arr(a?.summary?.priorities, 3),
      axes: ["Clart\xE9 et concision", "Preuves chiffr\xE9es", "Pertinence m\xE9tier", "R\xF4le personnel et diff\xE9renciation", "Alignement avec l'entreprise"].map((n, i) => ({ name: n, score: score(a?.summary?.axes?.[i]?.score ?? qs.reduce((s, q) => s + q.scores[i], 0) / qs.length) })),
      message: txt(a?.summary?.message, 450)
    },
    role_data: { company_synthesis: paragraphs(txt(a2?.role_data?.company_synthesis, 2500)).join("\n\n"), jd_summary: txt(a2?.role_data?.jd_summary, 2e3), jd_note: txt(a2?.role_data?.jd_note, 300), cross: arr(a2?.role_data?.cross, 3) },
    context: {
      wants: paragraphs(txt(a2?.context?.wants, 2500)).join("\n\n"),
      kpis: (Array.isArray(a2?.context?.kpis) ? a2.context.kpis : []).slice(0, 6).map((k) => ({ kpi: txt(k?.kpi, 160), why: txt(k?.why, 300) })).filter((k) => k.kpi),
      stakes: (Array.isArray(a2?.context?.stakes) ? a2.context.stakes : []).slice(0, 6).map((k) => ({ stake: txt(k?.stake, 160), happening: txt(k?.happening, 300), imposed: txt(k?.imposed, 300) })).filter((k) => k.stake),
      fit: txt(a2?.context?.fit, 700)
    },
    reading_guide: "La note globale est la moyenne des notes obtenues sur chaque question analys\xE9e. Les 5 parties suivent l'ordre de l'entretien : donn\xE9es partag\xE9es, contexte de l'entreprise, questions analys\xE9es une par une, pr\xE9paration de l'entretien r\xE9el, puis conclusion et plan d'action. Les \xE9tiquettes [fiche], [typique] et [hypoth\xE8se] indiquent l'origine de chaque information.",
    questions: qs.slice(0, 5),
    prepare: (Array.isArray(d?.prepare) ? d.prepare : []).slice(0, 5).map((p) => ({ question: txt(p?.question, 200), why: txt(p?.why, 600), base_answer: txt(p?.base_answer, 900), strong_answer: txt(p?.strong_answer, 1200) })).filter((p) => p.question),
    pitfalls: (Array.isArray(a2?.pitfalls) ? a2.pitfalls : []).slice(0, 6).map((p) => ({ pitfall: txt(p?.pitfall, 300), instead: txt(p?.instead, 300) })).filter((p) => p.pitfall),
    conclusion: {
      synthesis: paragraphs(txt(e?.conclusion?.synthesis, 2500)).join("\n\n"),
      strengths: arr(e?.conclusion?.strengths, 3),
      actions: arr(e?.conclusion?.actions, 3),
      plan: (Array.isArray(e?.conclusion?.plan) ? e.conclusion.plan : []).slice(0, 7).map((x) => ({ day: txt(x?.day, 20), action: txt(x?.action, 300), result: txt(x?.result, 200) })).filter((x) => x.action),
      message: txt(e?.conclusion?.message, 450)
    },
    annex: annexOf(c.transcript)
  };
  if (!plan.summary.sentence || !plan.questions.length) throw new Error("plan: incomplet");
  plan.summary.sentence = plan.summary.sentence.replace(FORBID, "").trim() || plan.summary.sentence;
  plan.conclusion.message = plan.conclusion.message.replace(FORBID, "").trim() || plan.conclusion.message;
  return plan;
}
function annexOf(t) {
  return t.split(/\r?\n/).map((l) => {
    const m = /^\[?(\d{1,2}:\d{2})\]?\s*(Recruteur|Candidat)\s*:\s*(.+)$/.exec(l.trim());
    if (m) return { time: m[1], who: m[2], text: clean(m[3], 1500) };
    const m2 = /^(Recruteur|Candidat)\s*:\s*(.+)$/.exec(l.trim());
    return m2 ? { time: "\u2014", who: m2[1], text: clean(m2[2], 1500) } : null;
  }).filter(Boolean).slice(0, 80);
}

// src/pdf/ttf.ts
var dv = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength);
function parseTtf(data) {
  const v = dv(data);
  const n = v.getUint16(4);
  const tables = {};
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    let tag = "";
    for (let k = 0; k < 4; k++) tag += String.fromCharCode(v.getUint8(p + k));
    tables[tag] = { off: v.getUint32(p + 8), len: v.getUint32(p + 12) };
  }
  const need = ["head", "hhea", "maxp", "hmtx", "cmap", "glyf", "loca"];
  for (const t of need) if (!tables[t]) throw new Error("font: table " + t + " missing");
  const head = tables.head.off, hhea = tables.hhea.off, maxp = tables.maxp.off;
  const upem = v.getUint16(head + 18);
  const bbox = [v.getInt16(head + 36), v.getInt16(head + 38), v.getInt16(head + 40), v.getInt16(head + 42)];
  const longLoca = v.getInt16(head + 50) === 1;
  const ascent = v.getInt16(hhea + 4), descent = v.getInt16(hhea + 6), lineGap = v.getInt16(hhea + 8);
  const numberOfHMetrics = v.getUint16(hhea + 34);
  const numGlyphs = v.getUint16(maxp + 4);
  let capHeight = 0;
  if (tables["OS/2"]) {
    const os2 = tables["OS/2"].off;
    const ver = v.getUint16(os2);
    if (ver >= 2) capHeight = v.getInt16(os2 + 88);
  }
  if (!capHeight) capHeight = Math.round(ascent * 0.7);
  const loca = (g) => longLoca ? v.getUint32(tables.loca.off + g * 4) : v.getUint16(tables.loca.off + g * 2) * 2;
  const cm = tables.cmap.off, nt = v.getUint16(cm + 2);
  let best = 0, bestScore = -1;
  for (let i = 0; i < nt; i++) {
    const p = cm + 4 + i * 8, pid = v.getUint16(p), eid = v.getUint16(p + 2), off = cm + v.getUint32(p + 4);
    const fmt2 = v.getUint16(off);
    const score2 = (fmt2 === 12 ? 10 : fmt2 === 4 ? 5 : 0) + (pid === 3 ? 1 : 0);
    if (score2 > bestScore) {
      bestScore = score2;
      best = off;
    }
  }
  const cmap = /* @__PURE__ */ new Map();
  const fmt = v.getUint16(best);
  if (fmt === 4) {
    const segX2 = v.getUint16(best + 6), seg = segX2 / 2;
    const endO = best + 14, startO = endO + segX2 + 2, deltaO = startO + segX2, rangeO = deltaO + segX2;
    for (let s = 0; s < seg; s++) {
      const end = v.getUint16(endO + s * 2), start = v.getUint16(startO + s * 2), delta = v.getInt16(deltaO + s * 2), ro = v.getUint16(rangeO + s * 2);
      if (start === 65535) continue;
      for (let c = start; c <= end && c < 65535; c++) {
        let g;
        if (ro === 0) g = c + delta & 65535;
        else {
          const gi = rangeO + s * 2 + ro + (c - start) * 2;
          if (gi + 1 >= data.length) continue;
          g = v.getUint16(gi);
          if (g) g = g + delta & 65535;
        }
        if (g && !cmap.has(c)) cmap.set(c, g);
      }
    }
  } else if (fmt === 12) {
    const ng = v.getUint32(best + 12);
    for (let i = 0; i < ng; i++) {
      const p = best + 16 + i * 12, sc = v.getUint32(p), ec = v.getUint32(p + 4), sg = v.getUint32(p + 8);
      for (let c = sc; c <= ec && c < 196608; c++) if (!cmap.has(c)) cmap.set(c, sg + (c - sc));
    }
  }
  const hm = tables.hmtx.off;
  const advance = (g) => g < numberOfHMetrics ? v.getUint16(hm + g * 4) : v.getUint16(hm + (numberOfHMetrics - 1) * 4);
  return { data, tables, upem, ascent, descent, lineGap, bbox, capHeight, numberOfHMetrics, numGlyphs, longLoca, cmap, advance, loca };
}
function gidOf(f, cp) {
  return f.cmap.get(cp) ?? f.cmap.get(63) ?? 0;
}
var pad4 = (n) => n + 3 & ~3;
function checksum(b, start = 0, end = b.length) {
  let sum = 0;
  for (let i = start; i < end; i += 4) {
    const w = (b[i] || 0) << 24 | (b[i + 1] || 0) << 16 | (b[i + 2] || 0) << 8 | (b[i + 3] || 0);
    sum = sum + (w >>> 0) >>> 0;
  }
  return sum >>> 0;
}
function compositeComponents(f, g) {
  const v = dv(f.data);
  const g0 = f.loca(g), g1 = f.loca(g + 1);
  if (g1 <= g0) return [];
  let p = f.tables.glyf.off + g0 + 10;
  const nContours = v.getInt16(f.tables.glyf.off + g0);
  if (nContours >= 0) return [];
  const out = [];
  for (; ; ) {
    const flags = v.getUint16(p);
    const gIdx = v.getUint16(p + 2);
    out.push(gIdx);
    p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0);
    if (!(flags & 32)) break;
  }
  return out;
}
function remapComposite(f, g, map) {
  const v = dv(f.data);
  const g0 = f.loca(g), g1 = f.loca(g + 1);
  const src = f.data.subarray(f.tables.glyf.off + g0, f.tables.glyf.off + g1);
  const out = new Uint8Array(src.length);
  out.set(src);
  const o = dv(out);
  let p = 10;
  for (; ; ) {
    const flags = o.getUint16(p);
    const gIdx = o.getUint16(p + 2);
    const m = map.get(gIdx);
    if (m !== void 0) o.setUint16(p + 2, m);
    p += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0);
    if (!(flags & 32)) break;
  }
  void v;
  return out;
}
function subsetTtf(f, text) {
  const chars = [];
  const seen = /* @__PURE__ */ new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (!seen.has(cp)) {
      seen.add(cp);
      chars.push(cp);
    }
  }
  const gids = [0];
  const cpOf = /* @__PURE__ */ new Map();
  const oldToNew = /* @__PURE__ */ new Map([[0, 0]]);
  for (const cp of chars) {
    const g = gidOf(f, cp);
    if (oldToNew.has(g)) {
      cpOf.set(cp, oldToNew.get(g));
      continue;
    }
    oldToNew.set(g, gids.length);
    gids.push(g);
    cpOf.set(cp, oldToNew.get(g));
    for (const c of compositeComponents(f, g)) {
      if (!oldToNew.has(c)) {
        oldToNew.set(c, gids.length);
        gids.push(c);
      }
    }
  }
  const n = gids.length;
  const glyfOff = f.tables.glyf.off;
  const glyphData = gids.map((g) => {
    const a = f.loca(g), b = f.loca(g + 1);
    if (b <= a) return new Uint8Array(0);
    const g0 = f.loca(g);
    const nContours = dv(f.data).getInt16(glyfOff + g0);
    return nContours < 0 ? remapComposite(f, g, oldToNew) : f.data.subarray(glyfOff + a, glyfOff + b);
  });
  let total = 0;
  for (const g of glyphData) total += pad4(g.length);
  const glyf = new Uint8Array(total);
  const loca = new Uint8Array((n + 1) * 2);
  {
    const lv = new DataView(loca.buffer);
    let p = 0;
    for (let i = 0; i < n; i++) {
      lv.setUint16(i * 2, p / 2);
      glyf.set(glyphData[i], p);
      p += pad4(glyphData[i].length);
    }
    lv.setUint16(n * 2, p / 2);
  }
  const hmtx = new Uint8Array(n * 4);
  {
    const hv = new DataView(hmtx.buffer);
    gids.forEach((g, i) => {
      hv.setUint16(i * 4, f.advance(g));
      hv.setUint16(i * 4 + 2, 0);
    });
  }
  const maxp = new Uint8Array(f.tables.maxp.len);
  maxp.set(f.data.subarray(f.tables.maxp.off, f.tables.maxp.off + f.tables.maxp.len));
  new DataView(maxp.buffer).setUint16(4, n);
  const hhea = new Uint8Array(f.tables.hhea.len);
  hhea.set(f.data.subarray(f.tables.hhea.off, f.tables.hhea.off + f.tables.hhea.len));
  new DataView(hhea.buffer).setUint16(34, n);
  const head = new Uint8Array(54);
  head.set(f.data.subarray(f.tables.head.off, f.tables.head.off + 54));
  new DataView(head.buffer).setInt16(50, 0);
  new DataView(head.buffer).setUint32(8, 0);
  const os2 = f.tables["OS/2"] ? f.data.slice(f.tables["OS/2"].off, f.tables["OS/2"].off + f.tables["OS/2"].len) : new Uint8Array(0);
  const post = new Uint8Array(32);
  {
    const pv = new DataView(post.buffer);
    pv.setUint32(0, 196608);
    pv.setInt32(4, 0);
    pv.setInt16(8, -100);
    pv.setInt16(10, 50);
  }
  const name = new Uint8Array([0, 0, 0, 0, 0, 6]);
  const cmapEntries = [...cpOf.entries()].filter(([cp]) => cp < 65535).sort((a, b) => a[0] - b[0]);
  const segs = [];
  for (const [cp, g] of cmapEntries) {
    const last = segs[segs.length - 1];
    if (last && cp === last[1] + 1 && (g - cp & 65535) === last[2]) last[1] = cp;
    else segs.push([cp, cp, g - cp & 65535]);
  }
  segs.push([65535, 65535, 1]);
  const segX2 = segs.length * 2;
  const cmapLen = 28 + segX2 * 4;
  const cmap = new Uint8Array(cmapLen);
  {
    const cv = new DataView(cmap.buffer);
    cv.setUint16(0, 0);
    cv.setUint16(2, 1);
    cv.setUint16(4, 3);
    cv.setUint16(6, 1);
    cv.setUint32(8, 12);
    cv.setUint16(12, 4);
    cv.setUint16(14, cmapLen - 12);
    cv.setUint16(16, 0);
    cv.setUint16(18, segX2);
    cv.setUint16(20, 0);
    cv.setUint16(22, 0);
    cv.setUint16(24, 0);
    const endO = 26, startO = 28 + segX2, deltaO = 28 + 2 * segX2, rangeO = 28 + 3 * segX2;
    segs.forEach(([a, b, d], i) => {
      cv.setUint16(endO + i * 2, b);
      cv.setUint16(startO + i * 2, a);
      cv.setUint16(deltaO + i * 2, d);
      cv.setUint16(rangeO + i * 2, 0);
    });
  }
  const tabs = [["OS/2", os2], ["cmap", cmap], ["glyf", glyf], ["head", head], ["hhea", hhea], ["hmtx", hmtx], ["loca", loca], ["maxp", maxp], ["name", name], ["post", post]].filter(([, b]) => b.length);
  tabs.sort((a, b) => a[0] < b[0] ? -1 : 1);
  const numTables = tabs.length;
  const es = Math.floor(Math.log2(numTables));
  const sr = (1 << es) * 16;
  let size = 12 + numTables * 16;
  for (const [, b] of tabs) size += pad4(b.length);
  const out = new Uint8Array(size);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 65536);
  ov.setUint16(4, numTables);
  ov.setUint16(6, sr * 16);
  ov.setUint16(8, es);
  ov.setUint16(10, numTables * 16 - sr);
  let off = 12 + numTables * 16;
  let headOff = 0;
  tabs.forEach(([tag, b], i) => {
    const p = 12 + i * 16;
    for (let k = 0; k < 4; k++) out[p + k] = tag.charCodeAt(k);
    if (tag === "head") headOff = off;
    ov.setUint32(p + 4, checksum(b));
    ov.setUint32(p + 8, off);
    ov.setUint32(p + 12, b.length);
    out.set(b, off);
    off += pad4(b.length);
  });
  const adj = 2981146554 - checksum(out) >>> 0;
  ov.setUint32(headOff + 8, adj);
  return {
    font: out,
    gid: (cp) => cpOf.get(cp) ?? cpOf.get(63) ?? 0,
    width: (cp) => f.advance(gidOf(f, cp)),
    gwidths: gids.map((g) => f.advance(g)),
    chars,
    upem: f.upem,
    ascent: f.ascent,
    descent: f.descent,
    lineGap: f.lineGap,
    capHeight: f.capHeight,
    bbox: f.bbox
  };
}

// src/pdf/pdf.ts
var A4 = { w: 595.28, h: 841.89 };
function hex2(c) {
  const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(c || "#000000");
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map((x) => x.toFixed(4));
}
function utf16hex(s) {
  let h = "";
  for (const ch of s) {
    const cp = ch.codePointAt(0);
    if (cp > 65535) {
      const v = cp - 65536;
      h += ((v >> 10) + 55296 | 0).toString(16).padStart(4, "0") + ((v & 1023) + 56320).toString(16).padStart(4, "0");
    } else h += cp.toString(16).toUpperCase().padStart(4, "0");
  }
  return h;
}
function toUnicodeCMap(sub) {
  let s = "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
  const pairs = [];
  for (const cp of sub.chars) pairs.push([sub.gid(cp), cp]);
  for (let i = 0; i < pairs.length; i += 100) {
    const part = pairs.slice(i, i + 100);
    s += `${part.length} beginbfchar
` + part.map(([g, cp]) => `<${g.toString(16).toUpperCase().padStart(4, "0")}> <${utf16hex(String.fromCodePoint(cp))}>`).join("\n") + "\nendbfchar\n";
  }
  s += "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n";
  return s;
}
async function deflate(b) {
  const cs = new CompressionStream("deflate");
  const w = cs.writable.getWriter();
  w.write(b);
  w.close();
  const buf = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return buf;
}
var enc = (s) => new TextEncoder().encode(s);
async function buildPdf(fontBytes, pages, meta) {
  const reg = parseTtf(fontBytes.regular), bold = parseTtf(fontBytes.bold);
  const all = pages.map((p) => p.ops.filter((o2) => o2.k === "t").map((o2) => o2.text).join(" ")).join(" ");
  const text = all + " 0123456789/\xB7\u2014\u2013\u2019\xAB\xBB\u20AC:.,()xX%/+-";
  const sR = subsetTtf(reg, text), sB = subsetTtf(bold, text);
  const subs = [sR, sB];
  const sizes = /* @__PURE__ */ new Set();
  const fonts = /* @__PURE__ */ new Set(["Liberation Sans"]);
  const gidHex = (sub, s) => {
    let h = "";
    for (const ch of s) h += sub.gid(ch.codePointAt(0)).toString(16).padStart(4, "0");
    return h;
  };
  const streams = [];
  for (const p of pages) {
    const out = [];
    for (const o2 of p.ops) {
      if (o2.k === "t") {
        sizes.add(o2.size);
        const sub = o2.bold ? sB : sR;
        const [r, g, b] = hex2(o2.color || "#111111");
        const y = A4.h - o2.y;
        let cmd = `BT /${o2.bold ? "F2" : "F1"} ${o2.size} Tf ${r} ${g} ${b} rg `;
        if (o2.tracking) cmd += `${o2.tracking} Tc `;
        cmd += `1 0 0 1 ${o2.x.toFixed(2)} ${y.toFixed(2)} Tm <${gidHex(sub, o2.text)}> Tj${o2.tracking ? " 0 Tc" : ""} ET
`;
        out.push(cmd);
      } else if (o2.k === "r") {
        const [r, g, b] = hex2(o2.fill || "#000000");
        const parts = [`q`];
        if (o2.radius && o2.radius > 0) {
          const k = 0.5523 * o2.radius, x = o2.x, yy = A4.h - o2.y - o2.h, w = o2.w, h = o2.h, rd = o2.radius;
          parts.push(`${r} ${g} ${b} rg ${x + rd} ${yy} m ${x + w - rd} ${yy} l ${x + w - rd + k} ${yy} ${x + w} ${yy + rd - k} ${x + w} ${yy + rd} c ${x + w} ${yy + h - rd} l ${x + w} ${yy + h - rd + k} ${x + w - rd + k} ${yy + h} ${x + w - rd} ${yy + h} c ${x + rd} ${yy + h} l ${x + rd - k} ${yy + h} ${x} ${yy + h - rd + k} ${x} ${yy + h - rd} c ${x} ${yy + rd} l ${x} ${yy + rd - k} ${x + rd - k} ${yy} ${x + rd} ${yy} c f`);
        } else parts.push(`${r} ${g} ${b} rg ${o2.x} ${(A4.h - o2.y - o2.h).toFixed(2)} ${o2.w.toFixed(2)} ${o2.h.toFixed(2)} re f`);
        if (o2.stroke) {
          const [sr, sg, sb] = hex2(o2.stroke);
          parts.push(`${sr} ${sg} ${sb} RG ${o2.lw || 0.5} w`);
          if (o2.radius) {
            const x = o2.x, yy = A4.h - o2.y - o2.h, w = o2.w, h = o2.h, rd = o2.radius, k = 0.5523 * rd;
            parts.push(`${x + rd} ${yy} m ${x + w - rd} ${yy} l ${x + w - rd + k} ${yy} ${x + w} ${yy + rd - k} ${x + w} ${yy + rd} c ${x + w} ${yy + h - rd} l ${x + w} ${yy + h - rd + k} ${x + w - rd + k} ${yy + h} ${x + w - rd} ${yy + h} c ${x + rd} ${yy + h} l ${x + rd - k} ${yy + h} ${x} ${yy + h - rd + k} ${x} ${yy + h - rd} c ${x} ${yy + rd} l ${x} ${yy + rd - k} ${x + rd - k} ${yy} ${x + rd} ${yy} c S`);
          } else parts.push(`${o2.x} ${(A4.h - o2.y - o2.h).toFixed(2)} ${o2.w.toFixed(2)} ${o2.h.toFixed(2)} re S`);
        }
        parts.push("Q");
        out.push(parts.join(" ") + "\n");
      } else {
        const [r, g, b] = hex2(o2.color);
        out.push(`q ${r} ${g} ${b} RG ${o2.lw || 0.5} w ${o2.x1} ${(A4.h - o2.y1).toFixed(2)} m ${o2.x2} ${(A4.h - o2.y2).toFixed(2)} l S Q
`);
      }
    }
    streams.push(await deflate(enc(out.join(""))));
  }
  const fontStreams = await Promise.all(subs.map((s) => deflate(s.font)));
  const chunks = [];
  let pos = 0;
  const offsets = [];
  const push = (b) => {
    const u = typeof b === "string" ? enc(b) : b;
    chunks.push(u);
    pos += u.length;
  };
  const obj = (n, body2) => {
    offsets[n] = pos;
    push(`${n} 0 obj
${body2}
endobj
`);
  };
  const objS = (n, dict, data) => {
    offsets[n] = pos;
    push(`${n} 0 obj
<< ${dict} /Length ${data.length} >>
stream
`);
    push(data);
    push("\nendstream\nendobj\n");
  };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const nPages = pages.length;
  const F = { F1: { d: 3, ff: 6, tu: 7 }, F2: { d: 4, ff: 9, tu: 10 } };
  const firstPage = 11;
  const pid = (i) => firstPage + i * 2;
  const total = firstPage + nPages * 2 + 1;
  obj(1, `<< /Type /Catalog /Pages 2 0 R >>`);
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${pid(i)} 0 R`).join(" ")}] /Count ${nPages} >>`);
  for (const [key, f, sub, stream] of [["F1", F.F1, sR, fontStreams[0]], ["F2", F.F2, sB, fontStreams[1]]]) {
    const scale = 1e3 / sub.upem;
    const cap = Math.round(sub.capHeight * scale), asc = Math.round(sub.ascent * scale), desc = Math.round(sub.descent * scale);
    obj(f.d, `<< /Type /Font /Subtype /Type0 /BaseFont /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /Encoding /Identity-H /DescendantFonts [<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${f.ff - 1 + 0} 0 R /DW 500 /W [${widthArray(sub)}] >>] /ToUnicode ${f.tu} 0 R >>`);
    obj(f.ff - 1 + 0, `<< /Type /FontDescriptor /FontName /${key === "F1" ? "LiberationSans" : "LiberationSans-Bold"} /Flags 32 /FontBBox [${sub.bbox.map((x) => Math.round(x * scale)).join(" ")}] /ItalicAngle 0 /Ascent ${asc} /Descent ${desc} /CapHeight ${cap} /StemV 80 /FontFile2 ${f.ff} 0 R >>`);
    objS(f.ff, `/Length1 ${sub.font.length} /Filter /FlateDecode`, stream);
    objS(f.tu, `/Filter /FlateDecode`, await deflate(enc(toUnicodeCMap(sub))));
  }
  for (let i = 0; i < nPages; i++) {
    const label = pages[i].label ? " /Label " + JSON.stringify(pages[i].label) : "";
    void label;
    obj(pid(i), `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] /Resources << /Font << /F1 ${F.F1.d} 0 R /F2 ${F.F2.d} 0 R >> >> /Contents ${pid(i) + 1} 0 R >>`);
    objS(pid(i) + 1, `/Filter /FlateDecode`, streams[i]);
  }
  obj(total - 1, `<< /Title <${utf16hex(meta.title)}> /Author <${utf16hex(meta.author)}> /Producer (AI Coach Entretien Cadre) /Subject <${utf16hex(meta.subject || "")}> >>`);
  const xrefPos = pos;
  let xref = `xref
0 ${total}
0000000000 65535 f 
`;
  for (let i = 1; i < total; i++) xref += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n 
`;
  push(xref);
  push(`trailer
<< /Size ${total} /Root 1 0 R /Info ${total - 1} 0 R >>
startxref
${xrefPos}
%%EOF
`);
  const bytes = new Uint8Array(pos);
  let o = 0;
  for (const c of chunks) {
    bytes.set(c, o);
    o += c.length;
  }
  return { bytes, fonts: [...fonts], sizes: [...sizes].sort((a, b) => a - b) };
}
function widthArray(sub) {
  const scale = 1e3 / sub.upem;
  const ws = [];
  for (let g = 0; g < sub.gwidths.length; g++) ws[g] = Math.round(sub.gwidths[g] * scale);
  const parts = [];
  let i = 0;
  while (i < ws.length) {
    let j = i;
    while (j + 1 < ws.length && j - i < 1e3) j++;
    parts.push(`${i} [${ws.slice(i, j + 1).join(" ")}]`);
    i = j + 1;
  }
  return parts.join(" ");
}

// src/pdf/layout.ts
var C = { accent: "#1B2A4A", text: "#111111", sec: "#6B7280", rule: "#D1D5DB", boxGrey: "#F3F4F6", boxBlue: "#E8EDF6", actionBg: "#F3F7EF", actionBd: "#9DBF8F", actionTx: "#2E5D1F", tagFiche: "#1B2A4A", tagTyp: "#C77700", tagHyp: "#C62828", white: "#FFFFFF" };
var S = { h0: 21, h1: 16, h2: 12.5, body: 10.5, small: 9, big: 28 };
var CRITERIA = ["Clart\xE9 et concision", "Preuves chiffr\xE9es", "Pertinence m\xE9tier", "R\xF4le personnel et diff\xE9renciation", "Alignement avec l'entreprise"];
var M = 56.7;
var TOP = M;
var BOTTOM = A4.h - M;
var W = A4.w - 2 * M;
var LH = 1.42;
var scoreColor = (v) => v >= 3.5 ? "#2E7D32" : v >= 2.5 ? "#C77700" : "#C62828";
var fr1 = (v) => v.toFixed(1).replace(".", ",");
function parseInline(s) {
  const out = [];
  const re = /\[\[(fiche|typique|hypothèse)\]\]|\*\*([^*]+)\*\*/g;
  let last = 0;
  let m;
  const push = (t, bold = false) => {
    if (t) out.push({ text: t, bold });
  };
  while (m = re.exec(s)) {
    push(s.slice(last, m.index));
    if (m[1]) out.push({ text: m[1], bold: false, tag: m[1] });
    else push(m[2], true);
    last = m.index + m[0].length;
  }
  push(s.slice(last));
  return out;
}
var Eng = class {
  pages = [];
  y = TOP;
  maxY = [TOP];
  reg;
  bold;
  tocs = [];
  pendingToc = [];
  firstPage = 1;
  // 1-based page number shown to the reader
  dry = false;
  lastTableHeadPage = -1;
  annexPages = [];
  noHeader = /* @__PURE__ */ new Set();
  constructor(reg, boldF) {
    this.reg = parseTtf(reg);
    this.bold = parseTtf(boldF);
    this.newPage();
  }
  get page() {
    return this.pages.length - 1;
  }
  op(o) {
    if (!this.dry) this.pages[this.page].ops.push(o);
    if (o.k === "r" || o.k === "t") {
      const b = o.k === "r" ? o.y + o.h : o.y + o.size;
      if (b > this.maxY[this.page]) this.maxY[this.page] = b;
    }
  }
  newPage() {
    if (this.pages.length && this.y <= TOP + 1) {
      this.y = TOP;
      return;
    }
    this.pages.push({ ops: [] });
    this.maxY.push(TOP);
    this.y = TOP;
  }
  get fill() {
    return (this.maxY[this.page] - TOP) / (BOTTOM - TOP);
  }
  width(s, size, bold = false) {
    const f = bold ? this.bold : this.reg;
    let w = 0;
    for (const ch of s) w += f.advance(f.cmap.get(ch.codePointAt(0)) ?? f.cmap.get(63) ?? 0);
    return w * size / f.upem;
  }
  wrap(s, size, width = W) {
    const lines = [];
    let cur = [];
    let cw = 0;
    const tagW = (t) => this.width(t, S.small) + 10;
    for (const run of parseInline(s)) {
      if (run.tag) {
        const w = tagW(run.tag) + 3;
        if (cw + w > width && cur.length) {
          lines.push(cur);
          cur = [];
          cw = 0;
        }
        cur.push(run);
        cw += w;
        continue;
      }
      const words = run.text.split(/(\s+)/).filter((x) => x.length);
      for (const wd of words) {
        const w = this.width(wd, size, run.bold);
        if (cw + w > width && cur.length && !/^\s+$/.test(wd)) {
          lines.push(cur);
          cur = [];
          cw = 0;
          if (/^\s+$/.test(wd)) continue;
        }
        const lastR = cur[cur.length - 1];
        if (lastR && lastR.bold === run.bold && !lastR.tag) lastR.text += wd;
        else cur.push({ text: wd, bold: run.bold });
        cw += w;
      }
    }
    if (cur.length) lines.push(cur);
    return lines;
  }
  line(il, x, y, size, color = C.text) {
    let cx = x;
    for (const r of il) {
      if (r.tag) {
        const w = this.width(r.tag, S.small) + 10, col = r.tag === "fiche" ? C.tagFiche : r.tag === "typique" ? C.tagTyp : C.tagHyp;
        this.op({ k: "r", x: cx, y: y - size + 1.5, w, h: S.small + 3.5, fill: r.tag === "fiche" ? "#E6EAF2" : r.tag === "typique" ? "#FDF3E6" : "#FBE9E9", stroke: col, lw: 0.5, radius: 2 });
        this.op({ k: "t", x: cx + 5, y: y - size + 2 + S.small * 0.86, size: S.small, color: col, text: r.tag });
        cx += w + 3;
        continue;
      }
      const t = r.text.replace(/^\s+$/, " ");
      this.op({ k: "t", x: cx, y, size, bold: r.bold, color, text: t });
      cx += this.width(r.text, size, r.bold);
    }
  }
  /** Paragraph; returns height used. gap = space before. */
  para(s, o = {}) {
    const size = o.size ?? S.body, lh = (o.lh ?? LH) * size, x = o.x ?? M, w = o.w ?? W;
    const lines = this.wrap(s, size, w);
    const gap = o.gap ?? 0, after = o.after ?? 0;
    if (gap) this.ensure(gap + lh);
    this.y += gap;
    for (const l of lines) {
      if (this.y + lh > BOTTOM + 0.01) {
        this.newPage();
      }
      this.y += lh * 0.78;
      const il = o.bold ? l.map((r) => ({ ...r, bold: true })) : l;
      this.line(il, x, this.y, size, o.color ?? C.text);
      this.y += lh * 0.22;
    }
    this.y += after;
    return lines.length * lh + gap + after;
  }
  /** Ensure h pt available on current page (break otherwise). */
  ensure(h) {
    if (this.y + h > BOTTOM + 0.01) this.newPage();
  }
  /** Measure-only run of fn (same layout state, dry). */
  measure(fn) {
    const y = this.y, np = this.pages.length, nm = this.maxY.length, nt = this.tocs.length, dry = this.dry, th = this.lastTableHeadPage;
    this.dry = true;
    fn();
    this.dry = dry;
    const h = this.y + (this.pages.length - np) * (BOTTOM - TOP) - y;
    this.pages.length = np;
    this.maxY.length = nm;
    this.tocs.length = nt;
    this.y = y;
    this.lastTableHeadPage = th;
    return h;
  }
  breakPage() {
    this.newPage();
  }
  rule(gap = 6) {
    this.ensure(gap + 1);
    this.y += gap;
    this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.6 });
    this.y += 1;
  }
  h1(num, title) {
    const label = `${num}  ${title}`;
    this.pendingToc.push({ label: num ? label : title, id: `${this.page}:${this.y}` });
    const h = 10 + S.h1 * 1.25 + 6 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 4;
    this.op({ k: "t", x: M, y: this.y + S.h1 * 0.95, size: S.h1, bold: true, color: C.accent, text: label });
    this.y += S.h1 * 1.25 + 2;
    this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.accent, lw: 1 });
    this.y += 6;
    this.tocAt(label, this.page);
  }
  h2(title) {
    const lines = this.wrap(title, S.h2, W).map((l) => l.map((r) => r.text).join(""));
    const h = 8 + lines.length * S.h2 * 1.35 + 3 + 3 * S.body * LH;
    this.ensure(h);
    this.y += 6;
    for (const l of lines) {
      this.y += S.h2 * 1.2;
      this.op({ k: "t", x: M, y: this.y, size: S.h2, bold: true, color: C.accent, text: l });
    }
    this.y += S.h2 * 0.15 + 3;
    this.tocAt(title, this.page);
  }
  tocAt(label, p) {
    this.tocs.push({ level: 0, label, page: p });
  }
  label(s, gap = 8) {
    this.ensure(gap + 3 * S.body * LH);
    this.y += gap;
    this.op({ k: "t", x: M, y: this.y + S.small * 0.95, size: S.small, bold: true, color: C.accent, text: s.toUpperCase() });
    this.y += S.small * 1.5;
  }
  bullets(items, gap = 0) {
    if (gap) {
      this.ensure(gap + S.body * LH);
      this.y += gap;
    }
    for (const it of items) {
      const x = M + 12, w = W - 12;
      const lines = this.wrap(it, S.body, w);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "r", x: M + 2, y: this.y - 2.2, w: 3, h: 3, fill: C.accent, radius: 1.5 });
      lines.forEach((l, i) => {
        if (i) this.y += S.body * LH;
        this.line(l, x, this.y, S.body);
      });
      this.y += S.body * LH * 0.22 + 1.5;
    }
  }
  numbered(items, gap = 0) {
    if (gap) {
      this.ensure(gap + S.body * LH);
      this.y += gap;
    }
    items.forEach((it, n) => {
      const x = M + 16, w = W - 16;
      const lines = this.wrap(it, S.body, w);
      if (this.y + lines.length * S.body * LH > BOTTOM + 0.01) this.newPage();
      this.y += S.body * LH * 0.78;
      this.op({ k: "t", x: M, y: this.y, size: S.body, bold: true, color: C.accent, text: `${n + 1}.` });
      lines.forEach((l, i) => {
        if (i) this.y += S.body * LH;
        this.line(l, x, this.y, S.body);
      });
      this.y += S.body * LH * 0.22 + 1.5;
    });
  }
  /** One of the 3 box styles: quote (label + text), info, action. */
  box(kind, label, text, gap = 8) {
    const pad = 10, size = S.body;
    const inner = W - pad * 2 - (kind === "quote" ? 3 : 0);
    const lines = this.wrap(text, size, inner);
    const h = pad * 2 + S.small * 1.45 + 3 + lines.length * size * LH;
    if (this.y + h > BOTTOM && h < (BOTTOM - TOP) * 0.6) this.newPage();
    this.y += gap;
    let yy = this.y;
    const drawBox = (hAt) => {
      if (kind === "quote") {
        this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.boxBlue });
        this.op({ k: "r", x: M, y: yy, w: 3, h: hAt, fill: C.accent });
      } else if (kind === "info") this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.boxGrey, stroke: C.rule, lw: 0.5, radius: 4 });
      else this.op({ k: "r", x: M, y: yy, w: W, h: hAt, fill: C.actionBg, stroke: C.actionBd, lw: 0.6, radius: 4 });
    };
    drawBox(h);
    let cy = yy + pad + S.small * 0.95;
    this.op({ k: "t", x: M + pad + (kind === "quote" ? 3 : 0), y: cy, size: S.small, bold: true, color: kind === "action" ? C.actionTx : kind === "quote" ? C.accent : C.sec, text: label });
    cy += S.small * 1.45 + 3 - S.small * 0.22;
    const lx = M + pad + (kind === "quote" ? 3 : 0);
    lines.forEach((l, i) => {
      if (i) cy += size * LH;
      this.line(l, lx, cy + size * 0.78, size);
    });
    this.y = yy + h + gap * 0.6;
  }
  /** Table with header row, repeated on page breaks; cols in pt. Cells may contain **bold** and [[tag]]. */
  table(cols, header, rows, o = {}) {
    const size = o.size ?? S.small, padX = 5, padY = 4.5;
    const rowH = (r) => Math.max(...r.map((c, i) => this.wrap(typeof c === "string" ? c : c.text, size, cols[i] - padX * 2).length * size * 1.32)) + padY * 2;
    const hh = header.length ? rowH(header.map((h) => `**${h}**`)) : 0;
    const hs = rows.map(rowH);
    if (o.gap) {
      this.ensure(o.gap + hh + (hs[0] || 0));
      this.y += o.gap;
    }
    const room = () => BOTTOM - this.y;
    if (hh + hs.slice(0, 3).reduce((a, b) => a + b, 0) > room() && hh + hs.reduce((a, b) => a + b, 0) <= BOTTOM - TOP) this.newPage();
    let onPage = 0;
    const drawHead = () => {
      if (!header.length) return;
      this.op({ k: "r", x: M, y: this.y, w: W, h: hh, fill: C.accent });
      let x = M;
      header.forEach((h, i) => {
        this.op({ k: "t", x: x + padX, y: this.y + padY + size * 0.95, size, bold: true, color: C.white, text: h });
        x += cols[i];
      });
      this.y += hh;
    };
    if (hh) drawHead();
    rows.forEach((r, ri) => {
      const h = hs[ri];
      if (this.y + h > BOTTOM + 0.01) {
        if (onPage >= 2 && onPage < 3 && ri >= 3) {
        }
        this.newPage();
        if (hh) drawHead();
        onPage = 0;
        if (ri + 2 < rows.length && hs.slice(ri, ri + 2).reduce((a, b) => a + b, 0) > room()) {
        }
      }
      if (ri % 2 === 1) this.op({ k: "r", x: M, y: this.y, w: W, h, fill: "#F8F9FB" });
      let x = M;
      r.forEach((c, i) => {
        const v = typeof c === "string" ? { text: c } : c;
        const lines = this.wrap(o.firstColBold && i === 0 && !v.text.startsWith("**") ? `**${v.text}**` : v.text, size, cols[i] - padX * 2);
        lines.forEach((l, li) => this.line(li === 0 && v.bold ? l.map((q) => ({ ...q, bold: true })) : l, x + padX, this.y + padY + size * 0.95 + li * size * 1.32, size, v.color ?? C.text));
        x += cols[i];
      });
      this.y += h;
      onPage++;
      this.op({ k: "l", x1: M, y1: this.y, x2: M + W, y2: this.y, color: C.rule, lw: 0.4 });
    });
  }
  /** Finishes: header (pages ≥ 2), footer with page numbers. */
  finish() {
    const n = this.pages.length;
    this.pages.forEach((p, i) => {
      const pn = i + 1;
      if (pn > this.firstPage) {
        p.ops.push({ k: "t", x: M, y: TOP - 24, size: S.small, color: C.sec, text: this.headerLeft });
        const r = this.headerRight;
        p.ops.push({ k: "t", x: M + W - this.width(r, S.small), y: TOP - 24, size: S.small, color: C.sec, text: r });
        p.ops.push({ k: "l", x1: M, y1: TOP - 16, x2: M + W, y2: TOP - 16, color: C.rule, lw: 0.5 });
      }
      if (pn >= this.firstPage) {
        const t = `Page ${pn - this.firstPage + 1} sur ${n - this.firstPage + 1}`;
        p.ops.push({ k: "t", x: M + (W - this.width(t, S.small)) / 2, y: BOTTOM + 26, size: S.small, color: C.sec, text: t });
      }
    });
    void this.noHeader;
  }
  headerLeft = "";
  headerRight = "";
  fills() {
    return this.maxY.map((m) => (m - TOP) / (BOTTOM - TOP));
  }
};
async function renderPdf(eng, fonts, meta) {
  const r = await buildPdf(fonts, eng.pages, meta);
  return r;
}

// src/pdf/compose.ts
var qMean = (q) => q.scores.reduce((a, b) => a + b, 0) / Math.max(1, q.scores.length);
var overall = (p) => {
  const qs = p.questions.filter((q) => q.scores.length === 5);
  return qs.length ? qs.reduce((a, q) => a + qMean(q), 0) / qs.length : p.summary.overall;
};
function tocLabels(p) {
  const l = [
    { level: 0, label: "R\xE9sum\xE9" },
    { level: 0, label: "1  Rappel du poste et donn\xE9es partag\xE9es" },
    { level: 0, label: "2  Le contexte vu par l'entreprise" },
    { level: 0, label: "3  Analyse de l'entretien, question par question" },
    ...p.questions.map((q) => ({ level: 1, label: q.title })),
    { level: 0, label: "4  Questions \xE0 pr\xE9parer pour l'entretien r\xE9el" },
    { level: 0, label: "5  Pi\xE8ges \xE0 \xE9viter" },
    { level: 0, label: "6  Conclusion" },
    { level: 0, label: "Annexe : transcription de l'entretien" }
  ];
  return l;
}
function compose(e, p, tocPages) {
  const m = p.meta;
  e.headerLeft = `Rapport d'entretien \xB7 ${m.company}`;
  e.headerRight = "AI Coach Entretien Cadre";
  e.firstPage = 1;
  e.y += 60;
  e.op({ k: "t", x: M, y: e.y, size: S.small, color: C.sec, tracking: 1.2, text: "AI COACH ENTRETIEN CADRE \xB7 RAPPORT D'ENTRETIEN" });
  e.y += 46;
  e.op({ k: "t", x: M, y: e.y, size: S.body, color: C.sec, text: "Pr\xE9paration au poste de" });
  e.y += 30;
  {
    const lines = e.wrap(m.role, S.h0, W);
    for (const l of lines) {
      e.y += S.h0 * 1.2;
      e.op({ k: "t", x: M, y: e.y, size: S.h0, bold: true, color: C.accent, text: l.map((r) => r.text).join("") });
    }
    e.y -= S.h0 * 1.2;
  }
  e.para(m.location ? `${m.company} \u2014 ${m.location}` : m.company, { size: S.body, color: C.sec, gap: 6 });
  e.y += 18;
  e.op({ k: "l", x1: M, y1: e.y, x2: M + W, y2: e.y, color: C.rule, lw: 0.6 });
  e.y += 18;
  const rows = [["Candidat", m.candidate], ["S\xE9niorit\xE9 vis\xE9e", m.seniority], ["Type d'entreprise", m.company_type], ["\xC9tape de recrutement", m.stage], ["Comp\xE9tences \xE0 valoriser", m.skills], ["Point \xE0 travailler", m.focus], ["Date de l'entretien", m.interview_date], ["Dur\xE9e", m.duration], ["Langue", m.language], ["R\xE9f\xE9rence", m.reference]].filter((r) => r[1]);
  e.table([150, W - 150], [], rows, { size: S.body, firstColBold: true });
  const bottomBlock = () => {
    e.box("info", "Retour de pratique", "Ce document ne constitue pas une d\xE9cision de recrutement. Il est construit \xE0 partir de la transcription de l'entretien, des informations partag\xE9es et de la fiche de poste. Il est conserv\xE9 24 heures, puis supprim\xE9.", 10);
    e.label("Comment lire ce rapport", 12);
    e.para(p.reading_guide, { size: S.body, color: C.text });
  };
  const need = e.measure(bottomBlock);
  e.y = Math.min(BOTTOM - need, Math.max(e.y + 60, TOP + 560));
  bottomBlock();
  e.breakPage();
  e.h1("", "R\xE9sum\xE9");
  const ov = overall(p);
  e.y += 10;
  e.op({ k: "t", x: M, y: e.y + S.big * 0.95, size: S.big, bold: true, color: scoreColor(ov), text: fr1(ov) });
  const nw = e.width(fr1(ov), S.big, true);
  e.op({ k: "t", x: M + nw + 4, y: e.y + S.big * 0.95, size: S.body, color: C.sec, text: "/ 5" });
  e.op({ k: "t", x: M + nw + 60, y: e.y + S.h2 * 0.95, size: S.h2, bold: true, color: C.accent, text: p.summary.level || "Niveau atteint" });
  e.y += S.big * 1.15 + 6;
  e.para(p.summary.sentence, { size: S.body });
  e.label("Ce que le poste exige", 12);
  e.bullets(p.summary.demands.slice(0, 3));
  e.label("Vos 3 forces", 12);
  e.bullets(p.summary.strengths.slice(0, 3));
  e.label("Vos 3 priorit\xE9s", 12);
  e.numbered(p.summary.priorities.slice(0, 3));
  e.label("Notes par axe", 12);
  e.table([W / 6, W / 6, W / 6, W / 6, W / 6, W / 6], ["Clart\xE9", "Preuves", "Pertinence", "R\xF4le pers.", "Alignement"].slice(0, p.summary.axes.length), [p.summary.axes.map((a) => ({ text: fr1(a.score) + " / 5", color: scoreColor(a.score), bold: true }))]);
  e.box("action", "Le message cl\xE9", p.summary.message, 16);
  e.breakPage();
  e.h1("", "Table des mati\xE8res");
  e.y += 8;
  const labels = tocLabels(p);
  labels.forEach((t, i) => {
    const pg = tocPages ? tocPages[i] : 0;
    const size = t.level ? S.body : S.body;
    const x = M + t.level * 16;
    const label = t.label.length > 72 ? t.label.slice(0, 71) + "\u2026" : t.label;
    e.ensure(S.body * 2.45);
    e.y += S.body * 2.45 * 0.78;
    e.op({ k: "t", x, y: e.y, size, bold: !t.level, color: !t.level ? C.accent : C.text, text: label });
    const lw = e.width(label, size, !t.level), pw = e.width(String(pg), size);
    const x1 = x + lw + 6, x2 = M + W - pw - 6;
    if (x2 > x1 + 10) e.op({ k: "l", x1, y1: e.y + 2, x2, y2: e.y + 2, color: C.rule, lw: 0.5 });
    e.op({ k: "t", x: M + W - pw, y: e.y, size, color: t.level ? C.sec : C.accent, text: String(pg) });
    e.y += S.body * 2.45 * 0.22;
  });
  e.breakPage();
  e.h1("1", "Rappel du poste et donn\xE9es partag\xE9es");
  e.label("Informations saisies avant l'entretien", 4);
  e.table([150, W - 150], [], [["Poste vis\xE9", m.role], ["S\xE9niorit\xE9 vis\xE9e", m.seniority], ["Type d'entreprise", m.company_type], ["\xC9tape de recrutement", m.stage], ["Comp\xE9tences \xE0 valoriser", m.skills], ["Point \xE0 travailler", m.focus], ["Soci\xE9t\xE9 vis\xE9e", m.company], ["Langue de l'entretien", m.language]].filter((r) => r[1]), { size: S.body, firstColBold: true });
  e.label("Synth\xE8se de l'entreprise", 12);
  e.para(p.role_data.company_synthesis);
  e.label("Fiche de poste fournie", 12);
  e.para(p.role_data.jd_summary || "Aucune fiche de poste n'a \xE9t\xE9 fournie.");
  if (p.role_data.jd_note) e.box("info", "Note sur la fiche", p.role_data.jd_note, 10);
  e.label("Lecture crois\xE9e", 12);
  e.numbered(p.role_data.cross.slice(0, 3));
  e.h1("2", "Le contexte vu par l'entreprise");
  e.label("Ce que l'entreprise recherche et la valeur du poste", 4);
  e.para(p.context.wants);
  e.label("Comment la performance est mesur\xE9e, et pourquoi", 12);
  e.table([W * 0.34, W * 0.66], ["Indicateur", "Pourquoi l'entreprise le suit"], p.context.kpis.map((k) => [k.kpi, k.why]), { size: S.small });
  e.label("Les enjeux de l'entreprise et ce qu'ils imposent au poste", 14);
  e.table([W * 0.28, W * 0.36, W * 0.36], ["Enjeu", "Ce qui se passe", "Ce que cela impose au poste"], p.context.stakes.map((s) => [s.stake, s.happening, s.imposed]), { size: S.small, firstColBold: true });
  e.box("info", "Rapport avec le r\xE9cit du candidat", p.context.fit, 14);
  e.h1("3", "Analyse de l'entretien, question par question");
  e.para("Chaque question r\xE9ellement pos\xE9e est reprise telle que le recruteur l'a formul\xE9e. Les sujets que vous avez abord\xE9s de vous-m\xEAme sont analys\xE9s comme des questions implicites. Chaque analyse suit le m\xEAme plan : pourquoi la question est pos\xE9e, une r\xE9ponse de base, une r\xE9ponse qui diff\xE9rencie, votre r\xE9ponse, la lecture de votre r\xE9ponse, la grille de notes et, si la question revient, la mani\xE8re d'y r\xE9pondre.");
  e.label("Comment lire vos notes", 12);
  e.table([W * 0.3, W * 0.7], ["Crit\xE8re", "Niveau attendu pour ce poste"], CRITERIA.map((c, i) => [c, ["R\xE9ponse structur\xE9e, 60 \xE0 90 secondes, sans d\xE9tour", "Chiffres r\xE9els, contexte, r\xE9sultat, dur\xE9e", "Vocabulaire m\xE9tier de l'entreprise, cas comparable", "Votre contribution pr\xE9cise, ce qui vous distingue", "Lien explicite avec les enjeux de l'entreprise"][i]]), { size: S.small, firstColBold: true });
  p.questions.forEach((q, qi) => {
    const draw = () => {
      e.h2(q.title);
      e.box("quote", `${q.kind === "implicit" ? "Sujet abord\xE9 de vous-m\xEAme" : "Recruteur"} \xB7 ${q.time}`, q.quote);
      e.label("Pourquoi cette question est pos\xE9e", 6);
      e.para(q.why);
      e.label("Exemple de r\xE9ponse de base", 10);
      e.para(q.base_answer);
      e.label("Exemple de r\xE9ponse qui diff\xE9rencie", 10);
      e.para(q.strong_answer);
      e.label("Votre r\xE9ponse", 10);
      e.box("quote", `Candidat \xB7 ${q.time}`, q.your_answer, 2);
      e.label("Lecture de votre r\xE9ponse", 10);
      e.para(q.analysis);
      e.label("Grille de notes", 10);
      const rows2 = CRITERIA.map((c, i) => [c, { text: `${fr1(q.scores[i] ?? 0)} / 5`, color: scoreColor(q.scores[i] ?? 0), bold: true }, q.reasons[i] || ""]);
      rows2.push([{ text: "**Note de la question**", bold: true }, { text: `**${fr1(qMean(q))} / 5**`, color: scoreColor(qMean(q)) }, "Moyenne des crit\xE8res"]);
      e.table([W * 0.28, 52, W * 0.72 - 52], ["Crit\xE8re", "Note", "Justification"], rows2, { size: S.small });
      e.label("Si la question revient, comment r\xE9pondre", 12);
      e.bullets(q.if_returns.slice(0, 4));
    };
    const h = e.measure(draw);
    const remaining = BOTTOM - e.y;
    if (remaining < h && e.fill >= 0.4) e.newPage();
    draw();
    void qi;
  });
  e.h1("4", "Questions \xE0 pr\xE9parer pour l'entretien r\xE9el");
  e.para("Ces questions sont probables pour ce poste sans avoir \xE9t\xE9 pos\xE9es pendant l'entretien. Pr\xE9parez-les avec les m\xEAmes crit\xE8res que la grille de notes.");
  p.prepare.slice(0, 5).forEach((q) => {
    e.h2(q.question);
    e.label("Pourquoi elle est pos\xE9e", 4);
    e.para(q.why);
    e.label("R\xE9ponse de base", 8);
    e.para(q.base_answer);
    e.label("R\xE9ponse qui diff\xE9rencie", 8);
    e.para(q.strong_answer);
  });
  e.h1("5", "Pi\xE8ges \xE0 \xE9viter");
  e.table([W * 0.4, W * 0.6], ["Pi\xE8ge observ\xE9", "\xC0 faire \xE0 la place"], p.pitfalls.slice(0, 6).map((x) => [x.pitfall, x.instead]), { size: S.small, firstColBold: true });
  e.h1("6", "Conclusion");
  e.label("Synth\xE8se", 4);
  e.para(p.conclusion.synthesis);
  e.label("Notes de l'entretien", 12);
  e.table([W * 0.5, 56, W * 0.5 - 56], ["Question", "Note", "Crit\xE8re le plus faible"], [
    ...p.questions.map((q) => [q.title, { text: fr1(qMean(q)) + " / 5", color: scoreColor(qMean(q)), bold: true }, CRITERIA[q.scores.indexOf(Math.min(...q.scores))] || ""]),
    [{ text: "**Note globale**", bold: true }, { text: `**${fr1(ov)} / 5**`, color: scoreColor(ov) }, `Niveau attendu : ${p.summary.level || "\u2014"}`]
  ], { size: S.small });
  e.label("Vos 3 forces \xE0 valoriser", 12);
  e.bullets(p.conclusion.strengths.slice(0, 3));
  e.label("Vos 3 actions prioritaires avant l'entretien", 12);
  e.numbered(p.conclusion.actions.slice(0, 3));
  e.label("Plan d'action sur 7 jours", 12);
  e.table([58, W * 0.56 - 58, W * 0.44], ["Jour", "Action", "R\xE9sultat attendu"], p.conclusion.plan.slice(0, 8).map((x) => [x.day, x.action, x.result]), { size: S.small, firstColBold: true });
  e.box("action", "Le message cl\xE9", p.conclusion.message, 14);
  e.para("Il s'agit d'un retour de pratique, pas d'une d\xE9cision de recrutement. Ce rapport est conserv\xE9 24 heures seulement apr\xE8s l'entretien, puis supprim\xE9. Le compte rendu gratuit re\xE7u par e-mail ne conserve aucune autre donn\xE9e.", { size: S.small, color: C.sec, gap: 12 });
  e.para(`${SIG.title}${SIG.subtitle ? " \u2014 " + SIG.subtitle : ""}`, { size: S.small, color: C.text, gap: 4 });
  e.breakPage();
  e.h1("", "Annexe : transcription de l'entretien");
  e.y += 6;
  const colW = (W - 18) / 2;
  let col = 0, colTop = 0;
  const colX = () => M + col * (colW + 18);
  e.op({ k: "l", x1: M + colW + 9, y1: TOP, x2: M + colW + 9, y2: BOTTOM, color: C.rule, lw: 0.5 });
  const blocks = p.annex.map((a) => {
    const who = a.who === "Candidat" ? "Candidat" : "Recruteur";
    const lines = e.wrap(a.text, S.small, colW);
    return { a, who, lines, h: S.small * 1.45 + lines.length * S.small * 1.32 + 7 };
  });
  const total = blocks.reduce((s2, x) => s2 + x.h, 0);
  const CAP = BOTTOM - TOP;
  const target = total <= 2 * CAP ? total / 2 : Infinity;
  e.annexPages.push(e.page);
  colTop = e.y;
  let acc = 0;
  for (const bk of blocks) {
    if (acc >= target && col === 0) {
      col = 1;
      e.y = colTop;
    }
    if (e.y + bk.h > BOTTOM) {
      if (col === 0) {
        col = 1;
        e.y = colTop;
      } else {
        e.newPage();
        e.annexPages.push(e.page);
        colTop = TOP;
        col = 0;
        e.op({ k: "l", x1: M + colW + 9, y1: TOP, x2: M + colW + 9, y2: BOTTOM, color: C.rule, lw: 0.5 });
      }
    }
    e.y += S.small * 1.45 * 0.78;
    e.op({ k: "t", x: colX(), y: e.y, size: S.small, bold: true, color: bk.who === "Recruteur" ? C.accent : C.sec, text: `${bk.who} \xB7 ${bk.a.time}` });
    e.y += S.small * 1.45 * 0.22 + 1;
    bk.lines.forEach((l, i) => {
      if (i) e.y += S.small * 1.32;
      e.line(l, colX(), e.y + S.small * 0.8, S.small);
    });
    e.y += 6;
    acc += bk.h;
  }
  return e.tocs;
}
var SIG = { title: "AI Coach Entretien Cadre", subtitle: "Entra\xEEnement d'entretien pour cadres" };
function fixFills(e, minFill = 0.65, maxShift = 6) {
  const H = BOTTOM - TOP;
  const fixed = [];
  const firstAnnex = e.annexPages.length ? Math.min(...e.annexPages) : e.pages.length;
  e.pages.forEach((pg, i) => {
    if (i === 0 || i >= e.pages.length - 1 || e.annexPages.includes(i)) return;
    const shift0 = i === firstAnnex - 1 ? 15 : maxShift;
    const used = e.maxY[i] - TOP;
    const f = used / H;
    if (f >= minFill || used <= 0) return;
    const delta = Math.min((minFill - f) * H, shift0 * Math.max(1, used / (S.body * 1.42)));
    for (const op of pg.ops) {
      const shift = (y) => delta * Math.max(0, Math.min(1, (y - TOP) / used));
      if (op.k === "t") op.y += shift(op.y);
      else if (op.k === "r") op.y += shift(op.y);
      else {
        const a = shift(op.y1), b = shift(op.y2);
        op.y1 += a;
        op.y2 += b;
      }
    }
    e.maxY[i] += delta;
    fixed.push(i + 1);
  });
  return fixed;
}
function checkPdf(e, sizes, fonts) {
  const fills = e.fills();
  const skip = /* @__PURE__ */ new Set([0, fills.length - 1, ...e.annexPages]);
  const short = fills.map((f, i) => ({ page: i + 1, fill: Math.round(f * 100) })).filter((x) => !skip.has(x.page - 1) && x.fill < 65);
  return {
    pages: e.pages.length,
    fonts: fonts.length === 1 ? ["Liberation Sans"] : fonts,
    sizes: sizes.length,
    maxSizes: sizes.length <= 6,
    minFillOk: short.length === 0,
    shortPages: short,
    fills: fills.map((f) => Math.round(f * 100))
  };
}

// src/reportpdf.ts
var FONT_BASE = "https://ceofounder.github.io/liveavatar-office/fr/fonts/";
var fontCache = null;
async function getFonts(env) {
  if (fontCache) return fontCache;
  const base = env.FR_FONT_BASE || FONT_BASE;
  const get = async (f) => {
    const c = caches.default;
    const key = new Request(base + f);
    const hit = await c.match(key);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
    const r = await fetch(key);
    if (!r.ok) throw new Error("font " + f + " " + r.status);
    const b = new Uint8Array(await r.arrayBuffer());
    if (b.length < 1e5 || b[0] !== 0 || b[1] !== 1) throw new Error("font " + f + " invalide");
    await c.put(key, new Response(b, { headers: { "Cache-Control": "public, max-age=604800" } }));
    return b;
  };
  const [regular, bold] = await Promise.all([get("LiberationSans-Regular.ttf"), get("LiberationSans-Bold.ttf")]);
  fontCache = { regular, bold };
  return fontCache;
}
async function pdfFromPlan(env, plan, title) {
  const fonts = await getFonts(env);
  const dry = new Eng(fonts.regular, fonts.bold);
  dry.dry = true;
  compose(dry, plan, null);
  const eng = new Eng(fonts.regular, fonts.bold);
  compose(eng, plan, dry.tocs.map((t) => t.page + 1));
  fixFills(eng);
  eng.finish();
  const r = await renderPdf(eng, fonts, { title: "Rapport d'entretien " + (plan?.meta?.company || ""), author: "AI Coach Entretien Cadre", subject: title });
  return { bytes: r.bytes, pages: eng.pages.length, checks: checkPdf(eng, r.sizes, r.fonts), fonts: r.fonts, sizes: r.sizes };
}
async function buildReportPdf(env, ctx) {
  const plan = await generatePlan(env, ctx);
  const out = await pdfFromPlan(env, plan, plan.meta.role);
  return { ...out, plan };
}
async function storePdf(env, token, out, ttlMs2) {
  const now = Date.now();
  try {
    await env.DB.prepare("DELETE FROM report_pdfs WHERE expires_at < ?").bind(now).run();
  } catch (e) {
    console.error("[frPdf] purge", e.message);
  }
  const info = JSON.stringify({ pages: out.pages, minFillOk: out.checks.minFillOk, sizes: out.checks.sizes, fonts: out.checks.fonts, shortPages: out.checks.shortPages }).slice(0, 1e3);
  await env.DB.prepare("INSERT OR REPLACE INTO report_pdfs (token, bytes, pages, info, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(token, out.bytes, out.pages, info, now, now + ttlMs2).run();
}

// src/report.ts
var DETAIL_URL = "https://ceofounder.github.io/liveavatar-office/fr/detail.html";
var DETAIL_PRICE = "83,30 \u20AC";
var DETAIL_PAGES = "20";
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
var MONTHS = ["janvier", "f\xE9vrier", "mars", "avril", "mai", "juin", "juillet", "ao\xFBt", "septembre", "octobre", "novembre", "d\xE9cembre"];
var DAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
function interviewMeta(meta, wizard, token) {
  const started = Number(meta?.started_at) || Date.now();
  const sec = Number(meta?.seconds) || 0;
  const d = new Date(started);
  const hh = (n) => String(n).padStart(2, "0");
  const date = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh(d.getUTCHours())}:${hh(d.getUTCMinutes())} UTC`;
  const duration = sec >= 60 ? `${Math.max(1, Math.round(sec / 60))} minutes` : sec ? `${sec} secondes` : "entretien court";
  const exp = new Date(Date.now() + 24 * 36e5);
  const reference = `R\xE9f. ${token.slice(0, 8).toUpperCase()} \xB7 valable jusqu'au ${exp.getUTCDate()} ${MONTHS[exp.getUTCMonth()]}, ${hh(exp.getUTCHours())}:${hh(exp.getUTCMinutes())} UTC`;
  const language = /^(en|es|de|it|pt)/i.test(String(wizard?.language || wizard?.lang || "fr")) ? "Fran\xE7ais (rapport)" : "Fran\xE7ais";
  return { date, duration, language, reference };
}
function toBytes(v) {
  if (v instanceof ArrayBuffer) return v;
  if (ArrayBuffer.isView(v)) return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength);
  if (Array.isArray(v)) return Uint8Array.from(v).buffer;
  if (v && typeof v === "object" && Array.isArray(v.data)) return Uint8Array.from(v.data).buffer;
  return new ArrayBuffer(0);
}
async function handleDetailPdf(req, env) {
  try {
    return await detailPdf(req, env);
  } catch (e) {
    console.error("[frPdf] download", e.stack || e.message);
    return json({ code: 500, message: "T\xE9l\xE9chargement impossible : " + String(e.message).slice(0, 160) }, 500);
  }
}
async function detailPdf(req, env) {
  const url = new URL(req.url);
  const t = url.searchParams.get("t") || "";
  if (req.method !== "GET") return json({ code: 405, message: "M\xE9thode non autoris\xE9e." }, 405);
  if (!/^[a-f0-9]{32}$/.test(t)) return json({ code: 404, message: "Rapport introuvable." }, 404);
  const admin = await isAdmin(env, url, req);
  const row = await env.DB.prepare("SELECT p.paid AS paid, d.name AS name FROM detailed_reports p WHERE p.token = ?").bind(t).first().catch(() => null);
  if (!admin && !row?.paid) return json({ code: 402, message: "Le PDF est disponible apr\xE8s l'achat du rapport d\xE9taill\xE9." }, 402);
  let pdf = await env.DB.prepare("SELECT bytes, pages FROM report_pdfs WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
  if (!pdf?.bytes) {
    try {
      await renderFromPlan(env, t);
    } catch (e) {
      console.error("[frPdf] on-demand", e.message);
    }
    pdf = await env.DB.prepare("SELECT bytes, pages FROM report_pdfs WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
  }
  if (!pdf?.bytes) {
    const pending = await env.DB.prepare("SELECT 1 FROM report_plans WHERE token = ? AND expires_at > ?").bind(t, Date.now()).first().catch(() => null) || await env.DB.prepare("SELECT 1 FROM pdf_jobs WHERE token = ? AND status IN ('pending', 'running') AND expires_at > ?").bind(t, Date.now()).first().catch(() => null);
    if (pending) return new Response(JSON.stringify({ code: 202, message: "Le rapport d\xE9taill\xE9 est en cours de pr\xE9paration, r\xE9essayez dans une minute." }), { status: 202, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60", "X-Robots-Tag": "noindex" } });
    return json({ code: 410, message: "Le PDF de ce rapport n'est plus disponible (conserv\xE9 24 heures)." }, 410);
  }
  const bytes = toBytes(pdf.bytes);
  if (!bytes.byteLength) return json({ code: 410, message: "Le PDF de ce rapport n'est plus disponible (conserv\xE9 24 heures)." }, 410);
  const safe = String(row?.name || "candidat").normalize("NFD").replace(/[^A-Za-z0-9]/g, "") || "candidat";
  return new Response(bytes, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Rapport_Entretien_${safe}.pdf"`, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
async function adminReportPreview(req, env) {
  const b = await req.json().catch(() => ({}));
  const exchange = String(b.exchange || "").slice(0, 16e3);
  if (exchange.length < 40) return json({ code: 400, message: "Transcription trop courte." }, 400);
  const wizard = b.wizard && typeof b.wizard === "object" ? b.wizard : {};
  const t0 = Date.now();
  try {
    const info = typeof b.info === "string" ? b.info : await companyInfo(wizard.company_url);
    const out = b.plan ? await pdfFromPlan(env, b.plan, "Rapport") : await buildReportPdf(env, { wizard, transcript: exchange, info, meta: { ...interviewMeta(b.meta, wizard, randomHex(16)), jdText: String(wizard.job_description || b.jd || "").slice(0, 4e3) } });
    let bin = "";
    const u = new Uint8Array(out.bytes);
    for (let i = 0; i < u.length; i += 8192) bin += String.fromCharCode(...u.subarray(i, i + 8192));
    const b64 = btoa(bin);
    return json({ code: 100, ms: Date.now() - t0, pages: out.pages, checks: out.checks, pdf_base64: b64 });
  } catch (e) {
    return json({ code: 502, ms: Date.now() - t0, message: String(e.message).slice(0, 300) }, 502);
  }
}
async function adminReportPlanPut(req, env) {
  const b = await req.json().catch(() => ({}));
  const plan = b.plan && typeof b.plan === "object" ? b.plan : null;
  if (!plan || !plan.meta || !Array.isArray(plan.questions)) return json({ code: 400, message: "plan invalide (meta, questions)." }, 400);
  const token = /^[0-9a-f]{32}$/.test(String(b.token || "")) ? String(b.token) : randomHex(16);
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_plans (token TEXT PRIMARY KEY, plan TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)").run();
    await env.DB.prepare("INSERT OR REPLACE INTO report_plans (token, plan, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(token, JSON.stringify(plan), Date.now(), Date.now() + ttlMs(env)).run();
  } catch (e) {
    return json({ code: 500, message: String(e.message).slice(0, 160) }, 500);
  }
  try {
    await storeDetail(env, token, "preview", "", "");
  } catch (e) {
    return json({ code: 500, message: String(e.message).slice(0, 160) }, 500);
  }
  await enqueuePdf(env, token, { plan, wizard: {}, transcript: "", meta: {}, jdText: "" });
  return json({ code: 100, token });
}
async function adminSrcUpdate(req, env, url) {
  const u = String(url.searchParams.get("src") || "");
  if (!/^https:\/\/ceofounder\.github\.io\/liveavatar-office\/fr\/deploy\//.test(u)) return json({ code: 400, message: "src doit \xEAtre sous fr/deploy/." }, 400);
  const r = await fetch(u, { cf: { cacheEverything: false } });
  if (!r.ok) return json({ code: 502, message: "fetch " + r.status }, 502);
  const s = await r.text();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS _src(name TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  await env.DB.prepare("DELETE FROM _src").run();
  const rows = Math.ceil(s.length / 4e4);
  for (let i = 0; i < rows; i++) await env.DB.prepare("INSERT OR REPLACE INTO _src(name, v) VALUES (?, ?)").bind("i=" + i, s.slice(i * 4e4, (i + 1) * 4e4)).run();
  let sum = 0, wsum = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    sum = (sum + c) % 1000000007;
    wsum = (wsum + (i + 1) * c) % 1000000007;
  }
  return json({ code: 100, len: s.length, sum, wsum, rows });
}
function detailLink(env, token) {
  const base = env.FR_DETAIL_URL || DETAIL_URL;
  return base + (base.includes("?") ? "&" : "?") + "t=" + encodeURIComponent(token);
}
async function purgeDetails(env) {
  try {
    await env.DB.prepare("DELETE FROM detailed_reports WHERE expires_at < ?").bind(Date.now()).run();
    await env.DB.prepare("DELETE FROM report_plans WHERE expires_at < ?").bind(Date.now()).run().catch(() => null);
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
  const more = detailUrl ? `Pour aller plus loin, le rapport d\xE9taill\xE9 de cet entretien (${DETAIL_PAGES} pages au moins, r\xE9sum\xE9 d'une page, PDF t\xE9l\xE9chargeable) est d\xE9j\xE0 r\xE9dig\xE9 et gard\xE9 24 heures seulement, puis supprim\xE9 : <a href="${escapeHtml(detailUrl)}">page d'achat du rapport d\xE9taill\xE9 (${DETAIL_PRICE})</a>.` : `Pour aller plus loin, le rapport d\xE9taill\xE9 de cet entretien (${DETAIL_PAGES} pages au moins, r\xE9sum\xE9 d'une page, PDF t\xE9l\xE9chargeable) est r\xE9dig\xE9 \xE0 la fin de l'entretien et conserv\xE9 24 heures seulement.`;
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
async function handleReport(req, env, ctx) {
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
    if (token && stored) {
      await enqueuePdf(env, token, { wizard: b.wizard || {}, transcript: full, meta: { ...interviewMeta(b.meta, b.wizard || {}, token), jdText: String(b.wizard?.job_description || "") } });
    }
    return json({ code: 100, sent: true, email_id: emailId, markdown: md, detailed_chars: detail.length, ...stored ? { detail_url: detailUrl, detail_expires_at: Date.now() + ttlMs(env), pdf: { status: "pending" } } : {} });
  } catch (e) {
    console.error("[frReport] failed", e.message);
    return json({ code: 502, message: "Le compte rendu n'a pas pu \xEAtre envoy\xE9. R\xE9essayez.", ...env.FR_DEBUG ? { debug: String(e.message).slice(0, 300) } : {} }, 502);
  }
}
var JOBS_DDL = "CREATE TABLE IF NOT EXISTS pdf_jobs (token TEXT PRIMARY KEY, ctx TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', err TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)";
async function enqueuePdf(env, token, c) {
  try {
    await env.DB.prepare(JOBS_DDL).run();
    const now = Date.now();
    await env.DB.prepare("INSERT OR REPLACE INTO pdf_jobs (token, ctx, attempts, status, err, created_at, updated_at, expires_at) VALUES (?, ?, 0, 'pending', NULL, ?, ?, ?)").bind(token, JSON.stringify(c), now, now, now + ttlMs(env)).run();
  } catch (e) {
    console.error("[frReport] enqueue", e.message);
  }
}
async function runPdfJobs(env, budgetMs = 6e4) {
  const t0 = Date.now();
  const done = [];
  try {
    await env.DB.prepare(JOBS_DDL).run();
    const now = Date.now();
    await env.DB.prepare("UPDATE pdf_jobs SET status = 'pending' WHERE status = 'running' AND updated_at < ?").bind(now - 5 * 6e4).run();
    await env.DB.prepare("DELETE FROM pdf_jobs WHERE expires_at < ?").bind(now).run();
    while (Date.now() - t0 < budgetMs) {
      const j = await env.DB.prepare("SELECT token, ctx, attempts FROM pdf_jobs WHERE status = 'pending' AND attempts < 3 ORDER BY created_at LIMIT 1").first();
      if (!j) break;
      const lease = await env.DB.prepare("UPDATE pdf_jobs SET status = 'running', updated_at = ? WHERE token = ? AND status = 'pending'").bind(Date.now(), j.token).run();
      if (!lease?.meta?.changes) continue;
      try {
        await buildPdfBg(env, String(j.token), JSON.parse(String(j.ctx)));
        await env.DB.prepare("DELETE FROM pdf_jobs WHERE token = ?").bind(j.token).run();
        done.push(String(j.token).slice(0, 6) + " ok " + (Date.now() - t0) + "ms");
      } catch (e) {
        const err = String(e.message || e).slice(0, 300);
        await env.DB.prepare("UPDATE pdf_jobs SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= 3 THEN 'failed' ELSE 'pending' END, err = ?, updated_at = ? WHERE token = ?").bind(err, Date.now(), j.token).run();
        console.error("[frPdf] job", String(j.token).slice(0, 6), err);
        done.push(String(j.token).slice(0, 6) + " err " + err);
      }
    }
  } catch (e) {
    console.error("[frPdf] cron", e.message);
  }
  return done.join(" | ");
}
async function adminReportQueue(req, env) {
  const b = await req.json().catch(() => ({}));
  const exchange = String(b.exchange || "").slice(0, 16e3);
  if (exchange.length < 40) return json({ code: 400, message: "Transcription trop courte." }, 400);
  const wizard = b.wizard && typeof b.wizard === "object" ? b.wizard : {};
  const token = randomHex(16);
  try {
    await storeDetail(env, token, "preview", "", "");
  } catch (e) {
    return json({ code: 500, message: "Stockage impossible : " + String(e.message).slice(0, 120) }, 500);
  }
  await enqueuePdf(env, token, { wizard, transcript: exchange, meta: { ...interviewMeta(b.meta, wizard, token), jdText: String(wizard.job_description || b.jd || "").slice(0, 4e3) } });
  return json({ code: 100, token });
}
async function buildPdfBg(env, token, c) {
  const t0 = Date.now();
  const plan = c.plan || await generatePlan(env, { ...c, info: await companyInfo(c.wizard?.company_url) });
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS report_plans (token TEXT PRIMARY KEY, plan TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)").run();
    await env.DB.prepare("INSERT OR REPLACE INTO report_plans (token, plan, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(token, JSON.stringify(plan), Date.now(), Date.now() + ttlMs(env)).run();
  } catch (e) {
    console.error("[frPdf] plan store", e.message);
  }
  const out = await pdfFromPlan(env, plan, plan.meta.role);
  await storePdf(env, token, out, ttlMs(env));
  console.log("[frReport] pdf", token.slice(0, 6), out.pages, "pages", Date.now() - t0, "ms", JSON.stringify(out.checks).slice(0, 200));
}
async function renderFromPlan(env, token) {
  const row = await env.DB.prepare("SELECT plan FROM report_plans WHERE token = ? AND expires_at > ?").bind(token, Date.now()).first().catch(() => null);
  if (!row?.plan) return null;
  const plan = JSON.parse(String(row.plan));
  const out = await pdfFromPlan(env, plan, plan?.meta?.role || "Rapport");
  await storePdf(env, token, out, ttlMs(env));
  return out;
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
  /** Cron trigger (every minute, wrangler.toml [triggers]): builds the queued detailed-report PDFs. */
  async scheduled(_c, env, ctx) {
    ctx.waitUntil(runPdfJobs(env, 6e4).then((s) => {
      if (s) console.log("[frPdf] cron", s);
    }));
  },
  async fetch(req, env, ctx) {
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
      if (path === "/api/fr/report" && req.method === "POST") return wrap(await handleReport(req, env, ctx));
      if (path === "/api/fr/detail") return wrap(await handleDetail(req, env));
      if (path === "/api/fr/detail/pdf") return handleDetailPdf(req, env);
      if (path === "/api/fr/admin/report/preview" && req.method === "POST") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await adminReportPreview(req, env));
      }
      if (path === "/api/fr/admin/report/queue" && req.method === "POST") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await adminReportQueue(req, env));
      }
      if (path === "/api/fr/admin/src" && req.method === "GET") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await adminSrcUpdate(req, env, url));
      }
      if (path === "/api/fr/admin/report/plan" && req.method === "POST") {
        if (!await isAdmin(env, url, req)) return json({ code: 403, message: "Acc\xE8s refus\xE9." }, 403);
        return wrap(await adminReportPlanPut(req, env));
      }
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
