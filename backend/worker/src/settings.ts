/**
 * Sender and contact address of the service, editable in D1 by the admin (no Resend setting change).
 *
 * Resend sends only from a domain verified in the account. Any local part on a verified domain
 * (coach@, contact@, entretien@...) needs no Resend change. The admin form checks the domain
 * against GET https://api.resend.com/domains and reports whether it is verified; a new domain
 * still needs its DNS records added in Resend (that is a Resend setting).
 */
import type { Env } from "./util";
import { json, csrfOk } from "./util";

const DDL = "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL DEFAULT '')";
const DEFAULT_EMAIL = "coach@seethenextmove.ai";
const DEFAULT_NAME = "AI Coach Entretien Cadre";
const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export interface Sender { name: string; email: string }

let cache: { at: number; v: Sender } | null = null;

/** Current sender: D1 settings, else the REPORT_FROM binding ("Name <email>"), else the default. */
export async function sender(env: Env): Promise<Sender> {
  if (cache && Date.now() - cache.at < 30000) return cache.v;
  let v: Sender | null = null;
  try {
    await env.DB.prepare(DDL).run();
    const rows = (await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('from_email', 'from_name')").all<{ key: string; value: string }>()).results || [];
    const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    if (m.from_email && EMAIL_RE.test(m.from_email)) v = { email: m.from_email, name: m.from_name || DEFAULT_NAME };
  } catch {}
  if (!v) {
    const b = String(env.REPORT_FROM || "").trim();
    const m = b.match(/^\s*(.*?)\s*<\s*([^>\s]+)\s*>\s*$/);
    if (m && EMAIL_RE.test(m[2])) v = { email: m[2], name: m[1] || DEFAULT_NAME };
    else if (EMAIL_RE.test(b)) v = { email: b, name: DEFAULT_NAME };
    else v = { email: DEFAULT_EMAIL, name: DEFAULT_NAME };
  }
  cache = { at: Date.now(), v };
  return v;
}

/** Value of the Resend "from" field: Name <email>. */
export async function senderHeader(env: Env): Promise<string> {
  const s = await sender(env);
  return `${s.name} <${s.email}>`;
}

/** Resend domain status for an address (null when the API cannot be reached). */
async function domainStatus(env: Env, email: string): Promise<{ domain: string; verified: boolean | null; domains: { name: string; status: string }[]; limited: boolean }> {
  const domain = email.split("@")[1].toLowerCase();
  if (!env.RESEND_API_KEY) return { domain, verified: null, domains: [], limited: false };
  try {
    const r = await fetch(`${env.RESEND_API_URL || "https://api.resend.com"}/domains`, { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
    if (r.status === 401 || r.status === 403) return { domain, verified: null, domains: [], limited: true };
    if (!r.ok) return { domain, verified: null, domains: [], limited: false };
    const d: any = await r.json();
    const domains = (Array.isArray(d?.data) ? d.data : []).map((x: any) => ({ name: String(x?.name || ""), status: String(x?.status || "") }));
    return { domain, verified: domains.some((x) => x.name.toLowerCase() === domain && x.status === "verified"), domains, limited: false };
  } catch { return { domain, verified: null, domains: [], limited: false }; }
}

export async function handleSettings(env: Env, url: URL, req: Request): Promise<Response> {
  const cur = await sender(env);
  if (req.method === "GET") {
    const ds = await domainStatus(env, cur.email);
    return json({ code: 100, from_email: cur.email, from_name: cur.name, binding: env.REPORT_FROM || null, default_email: DEFAULT_EMAIL, domain: ds.domain, domain_verified: ds.verified, resend_domains: ds.domains, limited: ds.limited });
  }
  if (req.method !== "POST") return json({ code: 405, message: "Méthode non autorisée." }, 405);
  if (!csrfOk(req)) return json({ code: 403, message: "Requête refusée (protection CSRF)." }, 403);
  const b: any = await req.json().catch(() => ({}));
  const email = String(b?.email || "").trim().toLowerCase();
  const name = String(b?.name ?? cur.name).replace(/[\r\n<>"]+/g, " ").trim().slice(0, 80) || DEFAULT_NAME;
  if (!EMAIL_RE.test(email)) return json({ code: 400, message: "Adresse email invalide." }, 400);
  const ds = await domainStatus(env, email);
  await env.DB.prepare(DDL).run();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('from_email', ?, ?, 'admin')").bind(email, now),
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('from_name', ?, ?, 'admin')").bind(name, now),
  ]);
  cache = null;
  const warn = ds.verified === false ? `Le domaine ${ds.domain} n'est pas vérifié dans Resend : l'envoi sera refusé tant qu'il ne l'est pas (ajout des enregistrements DNS dans Resend). Un autre nom sur un domaine déjà vérifié fonctionne sans rien changer.` : ds.verified === null ? (ds.limited ? "Clé Resend limitée à l'envoi : domaine non contrôlé ici. Toute adresse d'un domaine vérifié dans Resend fonctionne." : "Statut du domaine non disponible (API Resend injoignable).") : null;
  return json({ code: 100, from_email: email, from_name: name, domain: ds.domain, domain_verified: ds.verified, limited: ds.limited, warning: warn });
}

/** Public, minimal: the contact address shown on the privacy page. */
export async function handleContact(env: Env): Promise<Response> {
  const s = await sender(env);
  return new Response(JSON.stringify({ email: s.email, name: s.name }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
