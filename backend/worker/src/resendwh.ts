/** Resend delivery webhook (Resend dashboard > Webhooks, secret `whsec_…` in RESEND_WEBHOOK_SECRET).
 * Resend signs with Svix: svix-id, svix-timestamp, svix-signature "v1,<base64 HMAC-SHA256 of id.timestamp.body>".
 * Events are stored in D1 `email_events` (identifier, event type, recipient, time) so delivery can be checked
 * with a "Sending access" key, which cannot read Resend's GET /emails/{id}. No interview content is stored. */
import { json } from "./util";

const TOLERANCE_S = 5 * 60;

function b64ToBytes(s: string): Uint8Array {
  const b = atob(s);
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
function b64urlToBytes(s: string): Uint8Array {
  return b64ToBytes(s.replace(/-/g, "+").replace(/_/g, "/"));
}
function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function sameText(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function verifySvix(secret: string, headers: Headers, body: string): Promise<boolean> {
  const id = headers.get("svix-id") || headers.get("webhook-id") || "";
  const ts = headers.get("svix-timestamp") || headers.get("webhook-timestamp") || "";
  const sig = headers.get("svix-signature") || headers.get("webhook-signature") || "";
  if (!id || !ts || !sig) return false;
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > TOLERANCE_S) return false;
  const key = b64ToBytes(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  const expected = bytesToB64(mac);
  return sig.split(" ").some((part) => {
    const [v, s] = part.split(",");
    return v === "v1" && !!s && sameText(s, expected);
  });
}

export async function handleResendWebhook(req: Request, env: { DB: D1Database; RESEND_WEBHOOK_SECRET?: string }) {
  if (!env.RESEND_WEBHOOK_SECRET) return json({ code: 503, message: "Webhook non configuré (RESEND_WEBHOOK_SECRET)." }, 503);
  if (req.method !== "POST") return json({ code: 405, message: "Méthode non autorisée." }, 405);
  const body = await req.text();
  if (body.length > 20000) return json({ code: 413, message: "Trop volumineux." }, 413);
  if (!(await verifySvix(env.RESEND_WEBHOOK_SECRET, req.headers, body))) return json({ code: 401, message: "Signature invalide." }, 401);
  let ev: any = {};
  try { ev = JSON.parse(body); } catch { return json({ code: 400, message: "JSON invalide." }, 400); }
  const type = String(ev?.type || "").slice(0, 60);
  const d = ev?.data || {};
  const emailId = String(d.email_id || "").slice(0, 64);
  const to = (Array.isArray(d.to) ? d.to.join(",") : String(d.to || "")).slice(0, 200);
  if (!type || !emailId) return json({ code: 400, message: "Événement incomplet." }, 400);
  const id = (req.headers.get("svix-id") || req.headers.get("webhook-id") || `${emailId}:${type}:${Date.now()}`).slice(0, 120);
  await env.DB.prepare("INSERT OR IGNORE INTO email_events(id,email_id,type,recipient,created_at,received_at) VALUES(?,?,?,?,?,?)")
    .bind(id, emailId, type, to, String(d.created_at || "").slice(0, 40), Date.now()).run();
  return json({ code: 100, stored: true });
}

/** Latest stored webhook event for an e-mail id (admin only, called by emailStatus). */
export async function lastWebhookEvent(env: { DB: D1Database }, emailId: string) {
  try {
    const rows = await env.DB.prepare("SELECT type, recipient, created_at FROM email_events WHERE email_id = ? ORDER BY received_at DESC LIMIT 5").bind(emailId).all<{ type: string; recipient: string; created_at: string }>();
    const types = (rows.results || []).map((r) => r.type);
    const rank = ["email.delivered", "email.delivery_delayed", "email.bounced", "email.complained", "email.sent"];
    return { last_event: rank.find((t) => types.includes(t)) || types[0] || null, events: types };
  } catch {
    return { last_event: null, events: [] };
  }
}
