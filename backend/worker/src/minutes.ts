/**
 * Manual minutes control (phase 1: no payment), on Cloudflare D1.
 *
 * Every visitor e-mail gets FR_DEFAULT_MINUTES (default 3 min, 2 of them free) when the account is created. Gilles tops up paying clients.
 * Deleting an account (admin action `delete`) also deletes its minutes; the next visit recreates it with the creation credit.
 * A session reserves min(20 min, remaining) minutes; unused minutes are refunded when the session closes.
 * A reservation never closed (tab closed, crash) is settled in full after STALE_MS.
 *
 * D1 has no interactive transactions: each step is one atomic statement (or one atomic batch).
 */
import type { Env } from "./util";
import { clean, cleanEmail, json, csrfOk, toMin, randomHex, nowMs, body, sameText } from "./util";

export const MAX_GRANT_S = 1200; // LiveAvatar caps a session at 20 min
export const MIN_GRANT_S = 120; // an interview needs at least 2 min; a smaller leftover is carried over to the next top-up
export const STALE_MS = 22 * 60_000;

export function defaultSeconds(env: Env) {
  const v = Number(env.FR_DEFAULT_MINUTES ?? 3);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 60) : 0;
}

/** Free part of the creation credit: the trial session(s) cannot use more than this many seconds in total. */
export function trialSeconds(env: Env) {
  const v = Number(env.FR_TRIAL_MINUTES ?? 2);
  return Number.isFinite(v) && v > 0 ? Math.round(v * 60) : 0;
}

const OPEN = (alias: string) =>
  `(SELECT COALESCE(SUM(g.grant_seconds),0) FROM grants g WHERE g.email = ${alias}.email AND g.used_seconds = -1)`;
const LEFT = `(a.limit_seconds - a.used_seconds - ${OPEN("a")})`;

async function ensureAccount(env: Env, email: string) {
  const t = nowMs();
  await env.DB.prepare(
    "INSERT INTO accounts(email,limit_seconds,used_seconds,sessions,created_at,updated_at) VALUES(?,?,0,0,?,?) ON CONFLICT(email) DO NOTHING",
  ).bind(email, defaultSeconds(env), t, t).run();
}

/** Charges reservations abandoned for more than STALE_MS in full. Returns the number of stale grants. */
async function settleStale(env: Env, email: string) {
  const cutoff = nowMs() - STALE_MS;
  const r = await env.DB.batch([
    env.DB.prepare(
      `UPDATE accounts SET used_seconds = used_seconds + (SELECT COALESCE(SUM(g.grant_seconds),0) FROM grants g WHERE g.email = accounts.email AND g.used_seconds = -1 AND g.created_at < ?), updated_at = ?
       WHERE email = ? AND EXISTS (SELECT 1 FROM grants g WHERE g.email = accounts.email AND g.used_seconds = -1 AND g.created_at < ?)`,
    ).bind(cutoff, nowMs(), email, cutoff),
    env.DB.prepare("UPDATE grants SET used_seconds = grant_seconds, closed_at = ? WHERE email = ? AND used_seconds = -1 AND created_at < ?").bind(nowMs(), email, cutoff),
  ]);
  return r[1]?.meta?.changes ?? 0;
}

async function readAccount(env: Env, email: string) {
  return env.DB.prepare(`SELECT a.limit_seconds l, a.used_seconds u, a.sessions s, ${OPEN("a")} h FROM accounts a WHERE a.email = ?`).bind(email).first<{ l: number; u: number; s: number; h: number }>();
}

export async function remainingSeconds(env: Env, email: string, create = true) {
  if (create) await ensureAccount(env, email);
  await settleStale(env, email);
  const a = await readAccount(env, email);
  if (!a) return { found: false, remaining: 0, limit: 0, used: 0 };
  return { found: true, remaining: Math.max(0, a.l - a.u - a.h), limit: a.l, used: a.u };
}

export async function reserveMinutes(env: Env, email: string, cap = MAX_GRANT_S, want = 0) {
  await ensureAccount(env, email);
  await settleStale(env, email);
  const a0 = await readAccount(env, email);
  const left0 = a0 ? Math.max(0, a0.l - a0.u - a0.h) : 0;
  const creation = !!a0 && a0.l <= defaultSeconds(env); // never topped up: only the free part of the creation credit
  if (want > 0) {
    // The visitor chose a duration: the balance must cover it (the leftover creation minute cannot be used alone).
    const covered = creation ? want <= trialSeconds(env) : left0 >= want;
    if (!covered) return { ok: false as const, remaining: left0, limit: a0?.l ?? 0, trialDone: creation && (a0?.u ?? 0) >= trialSeconds(env), short: true };
  }
  const reservation = "res-" + randomHex(12);
  const cap0 = want > 0 ? Math.min(cap, want) : cap;
  // Accounts still inside the creation credit (never topped up) only get the free part (FR_TRIAL_MINUTES, default 2 of 3 min).
  const free = `(a.limit_seconds <= ? AND a.used_seconds < ?)`;
  const capExpr = `MIN(?, CASE WHEN ${free} THEN ? - a.used_seconds ELSE ${MAX_GRANT_S} END, ${LEFT})`;
  await env.DB.prepare(
    `INSERT INTO grants(session_id,email,grant_seconds,used_seconds,created_at)
     SELECT ?, email, g, -1, ? FROM (SELECT a.email, ${capExpr} AS g FROM accounts a WHERE a.email = ?) WHERE g >= ?`,
  ).bind(reservation, nowMs(), cap0, defaultSeconds(env), trialSeconds(env), trialSeconds(env), email, MIN_GRANT_S).run();
  const g = await env.DB.prepare("SELECT grant_seconds FROM grants WHERE session_id = ?").bind(reservation).first<{ grant_seconds: number }>();
  const a = await readAccount(env, email);
  const remaining = a ? Math.max(0, a.l - a.u - a.h) : 0;
  const trialDone = !!a && a.l <= defaultSeconds(env) && a.u >= trialSeconds(env);
  if (!g) return { ok: false as const, remaining, limit: a?.l ?? 0, trialDone, short: false };
  return { ok: true as const, grant: g.grant_seconds, remaining, limit: a?.l ?? 0, email, reservation };
}

export async function attachSession(env: Env, reservation: string, sessionId: string) {
  await env.DB.prepare("UPDATE grants SET session_id = ? WHERE session_id = ? AND used_seconds = -1").bind(sessionId, reservation).run();
}

export async function releaseReservation(env: Env, reservation: string) {
  await env.DB.prepare("DELETE FROM grants WHERE session_id = ? AND used_seconds = -1").bind(reservation).run();
}

/** Settles a reservation: charges the elapsed time, capped at the grant. */
export async function settleGrant(env: Env, sessionId: string, elapsedSeconds: number, status = "closed") {
  const g = await env.DB.prepare("SELECT email, grant_seconds, used_seconds, created_at FROM grants WHERE session_id = ?").bind(sessionId).first<{ email: string; grant_seconds: number; used_seconds: number; created_at: number }>();
  if (!g) return { ok: false as const };
  if (g.used_seconds !== -1) {
    const r = await remainingSeconds(env, g.email, false);
    return { ok: true as const, already: true, remaining: r.remaining };
  }
  let sec = Math.round(Number(elapsedSeconds) || 0);
  if (status !== "start_failed" && sec <= 0) sec = Math.max(0, Math.round((nowMs() - Number(g.created_at || nowMs())) / 1000)); // never trust a zero elapsed time
  const used = status === "start_failed" ? 0 : Math.max(0, Math.min(g.grant_seconds, sec));
  const marker = nowMs() * 1000 + Math.floor(Math.random() * 1000); // unique: a grant is charged once
  await env.DB.batch([
    env.DB.prepare("UPDATE grants SET used_seconds = ?, closed_at = ? WHERE session_id = ? AND used_seconds = -1").bind(used, marker, sessionId),
    env.DB.prepare(
      `UPDATE accounts SET used_seconds = used_seconds + ?, sessions = sessions + ?, updated_at = ?
       WHERE email = ? AND EXISTS (SELECT 1 FROM grants WHERE session_id = ? AND closed_at = ?)`,
    ).bind(used, status === "start_failed" ? 0 : 1, nowMs(), g.email, sessionId, marker),
  ]);
  const a = await readAccount(env, g.email);
  return { ok: true as const, used, remaining: a ? Math.max(0, a.l - a.u - a.h) : 0 };
}

let derived = "";
export async function isAdmin(env: Env, url: URL, req: Request) {
  let want = env.ADMIN_TOKEN && env.ADMIN_TOKEN.length >= 12 ? env.ADMIN_TOKEN : "";
  if (!want && env.LIVEAVATAR_API_KEY) {
    // Admin token: HMAC-SHA256(LiveAvatar key, "fr-admin-v1"); ADMIN_TOKEN overrides it.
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



// ---------- routes ----------
export async function handleMinutes(req: Request, env: Env, url: URL, path: string): Promise<Response | null> {
  if (path === "/api/fr/allowance" && req.method === "GET") {
    const email = cleanEmail(url.searchParams.get("email"));
    if (!email) return json({ code: 400, message: "Adresse email invalide." }, 400);
    try {
      const r = await remainingSeconds(env, email);
      return json({ code: 100, remaining_minutes: toMin(r.remaining), limit_minutes: toMin(r.limit), used_minutes: toMin(r.used) });
    } catch (e) {
      console.error("[frMinutes] allowance failed", (e as Error).message);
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
      console.error("[frMinutes] close failed", (e as Error).message);
      return json({ code: 503, message: "Le suivi des minutes est indisponible." }, 503);
    }
  }

  if (path === "/api/fr/admin/data" && req.method === "GET") {
    if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
    try {
      const accounts = (await env.DB.prepare("SELECT * FROM accounts ORDER BY updated_at DESC LIMIT 500").all<any>()).results || [];
      const open = (await env.DB.prepare("SELECT email, grant_seconds, created_at FROM grants WHERE used_seconds = -1").all<any>()).results || [];
      const out = accounts.map((a) => {
        const hold = open.filter((g) => g.email === a.email && nowMs() - g.created_at < STALE_MS).reduce((n, g) => n + g.grant_seconds, 0);
        return {
          email: a.email, limit: toMin(a.limit_seconds), used: toMin(a.used_seconds),
          remaining: toMin(Math.max(0, a.limit_seconds - a.used_seconds - hold)), sessions: a.sessions, note: a.note, updatedAt: new Date(a.updated_at).toISOString(),
        };
      });
      const totals = { accounts: out.length, limit: out.reduce((n, a) => n + a.limit, 0), used: out.reduce((n, a) => n + a.used, 0), sessions: out.reduce((n, a) => n + a.sessions, 0) };
      return json({ code: 100, accounts: out, totals, default_minutes: toMin(defaultSeconds(env)) });
    } catch (e) {
      console.error("[frMinutes] admin data failed", (e as Error).message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }

  if (path === "/api/fr/admin/set" && req.method === "POST") {
    if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
    if (!csrfOk(req)) return json({ code: 403, message: "Requête refusée (protection CSRF)." }, 403);
    const b = await body(req);
    const email = cleanEmail(b?.email);
    const action = String(b?.action || "set");
    const minutes = Number(b?.minutes);
    if (!email) return json({ code: 400, message: "Adresse email invalide." }, 400);
    if (action === "delete") {
      try {
        await env.DB.batch([
          env.DB.prepare("DELETE FROM grants WHERE email = ?").bind(email),
          env.DB.prepare("DELETE FROM accounts WHERE email = ?").bind(email),
        ]);
        return json({ code: 100, email, action, deleted: true });
      } catch (e) {
        console.error("[frMinutes] admin delete failed", (e as Error).message);
        return json({ code: 503, message: "Base indisponible." }, 503);
      }
    }
    if (action !== "reset" && (!Number.isFinite(minutes) || Math.abs(minutes) > 100000)) return json({ code: 400, message: "Nombre de minutes invalide." }, 400);
    try {
      await ensureAccount(env, email);
      const a = await env.DB.prepare("SELECT limit_seconds FROM accounts WHERE email = ?").bind(email).first<{ limit_seconds: number }>();
      const stmts: D1PreparedStatement[] = [];
      if (action === "set") stmts.push(env.DB.prepare("UPDATE accounts SET limit_seconds = ?, updated_at = ? WHERE email = ?").bind(Math.max(0, Math.round(minutes * 60)), nowMs(), email));
      if (action === "add") stmts.push(env.DB.prepare("UPDATE accounts SET limit_seconds = ?, updated_at = ? WHERE email = ?").bind(Math.max(0, (a?.limit_seconds ?? 0) + Math.round(minutes * 60)), nowMs(), email));
      if (action === "reset") {
        stmts.push(env.DB.prepare("DELETE FROM grants WHERE email = ?").bind(email));
        stmts.push(env.DB.prepare("UPDATE accounts SET used_seconds = 0, updated_at = ? WHERE email = ?").bind(nowMs(), email));
      }
      if (b?.note !== undefined) stmts.push(env.DB.prepare("UPDATE accounts SET note = ? WHERE email = ?").bind(clean(b.note, 200) || null, email));
      if (stmts.length) await env.DB.batch(stmts);
      return json({ code: 100, email, action });
    } catch (e) {
      console.error("[frMinutes] admin set failed", (e as Error).message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }
  return null;
}
