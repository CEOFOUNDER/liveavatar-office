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

const dom = (e: string) => String(e).split("@")[1].toLowerCase();

export interface Sender { name: string; email: string; replyTo?: string }

let cache: { at: number; v: Sender } | null = null;

/** Current sender (Envoi): D1 settings, else the REPORT_FROM binding ("Name <email>"), else the default.
 *  Current reception (Réception, Reply-To and privacy contact): D1 settings, else the same default. */
export async function sender(env: Env): Promise<Sender> {
  if (cache && Date.now() - cache.at < 30000) return cache.v;
  let v: Sender | null = null;
  let stored = false;
  try {
    await env.DB.prepare(DDL).run();
    const rows = (await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('from_email', 'from_name', 'reply_to')").all<{ key: string; value: string }>()).results || [];
    const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    if (m.from_email && EMAIL_RE.test(m.from_email)) { v = { email: m.from_email, name: m.from_name || DEFAULT_NAME, replyTo: m.reply_to && EMAIL_RE.test(m.reply_to) ? m.reply_to : DEFAULT_EMAIL }; stored = true; }
  } catch {}
  if (!v) {
    const b = String(env.REPORT_FROM || "").trim();
    const m = b.match(/^\s*(.*?)\s*<\s*([^>\s]+)\s*>\s*$/);
    if (m && EMAIL_RE.test(m[2])) v = { email: m[2], name: m[1] || DEFAULT_NAME };
    else if (EMAIL_RE.test(b)) v = { email: b, name: DEFAULT_NAME };
    else v = { email: DEFAULT_EMAIL, name: DEFAULT_NAME };
  }
  if (!v.replyTo) v.replyTo = stored ? DEFAULT_EMAIL : v.email;
  cache = { at: Date.now(), v };
  return v;
}

/** Value of the Resend "from" field: Name <email>. */
export async function senderHeader(env: Env): Promise<string> {
  const s = await sender(env);
  return `${s.name} <${s.email}>`;
}

const FREE_MAIL = ["gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "hotmail.fr", "live.com", "live.fr", "msn.com", "icloud.com", "me.com", "orange.fr", "wanadoo.fr", "free.fr", "laposte.net", "sfr.fr", "yahoo.fr", "yahoo.com", "proton.me", "protonmail.com", "hey.com", "pm.me"];

/** What the administrator still has to do for the sending and receiving addresses (French, shown in admin). */
function advice(cur: Sender, email: string, replyTo: string, ds: { domain: string; verified: boolean | null; limited: boolean }, mxs: { name: string; provider: string }[]): string[] {
  const a: string[] = [];
  if (email !== cur.email) {
    if (dom(email) !== dom(cur.email)) {
      a.push(ds.verified === true ? `Envoi : le domaine ${ds.domain} est déjà vérifié dans Resend, aucun réglage à faire.`
        : ds.verified === false ? `Envoi : à faire avant tout envoi. Ajoutez ${ds.domain} dans Resend → Domains → Add domain, puis copiez les enregistrements (SPF, DKIM, MX de Resend) chez le registrar DNS de ${ds.domain}. La vérification prend quelques minutes à quelques heures ; tant qu'elle n'est pas terminée, Resend refuse les envois.`
        : `Envoi : si ${ds.domain} n'est pas déjà vérifié dans Resend, ajoutez-le dans Resend → Domains et copiez ses enregistrements DNS chez le registrar du domaine. Un domaine déjà vérifié ne demande rien.`);
    } else {
      a.push(`Envoi : même domaine que l'adresse précédente (${ds.domain}, déjà en usage), aucun réglage Resend à faire.`);
    }
    if (replyTo === cur.replyTo) a.push(`Envoi : les réponses iront toujours à ${replyTo} (champ Réception). Vérifiez que cette adresse existe, ou mettez le champ Réception à jour.`);
  }
  if (replyTo !== cur.replyTo) {
    const rd = dom(replyTo);
    if (FREE_MAIL.includes(rd)) a.push(`Réception : rien à configurer du côté du domaine : ${replyTo} est une boîte externe chez ${mxs.map((m) => m.provider)[0] || rd}. C'est l'adresse que les visiteurs utiliseront pour leurs droits RGPD (page Confidentialité).`);
    else a.push(`Réception : rien à faire dans Resend. Resend n'envoie que. Pour recevoir sur ${replyTo} : chez le fournisseur de messagerie de ${rd} (${mxs.map((m) => m.provider).filter((x, i, l) => l.indexOf(x) === i).join(", ") || "celui des enregistrements MX"}), créez l'adresse ou un transfert ${replyTo} → votre boîte, puis envoyez-vous un email de test. Une adresse non déclarée est rejetée par ce fournisseur.`);
  }
  if (!a.length) a.push("Envoi et Réception : rien à faire, aucune valeur modifiée.");
  return a;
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
    return json({ code: 100, from_email: cur.email, from_name: cur.name, reply_to: cur.replyTo || "", binding: env.REPORT_FROM || null, default_email: DEFAULT_EMAIL, domain: ds.domain, domain_verified: ds.verified, resend_domains: ds.domains, limited: ds.limited });
  }
  if (req.method !== "POST") return json({ code: 405, message: "Méthode non autorisée." }, 405);
  if (!csrfOk(req)) return json({ code: 403, message: "Requête refusée (protection CSRF)." }, 403);
  const b: any = await req.json().catch(() => ({}));
  const email = String(b?.email || "").trim().toLowerCase();
  const name = String(b?.name ?? cur.name).replace(/[\r\n<>"]+/g, " ").trim().slice(0, 80) || DEFAULT_NAME;
  const replyTo = String(b?.reply_to ?? cur.replyTo ?? DEFAULT_EMAIL).trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ code: 400, message: "Adresse d'envoi (email) invalide." }, 400);
  if (!EMAIL_RE.test(replyTo)) return json({ code: 400, message: "Adresse de réception (email) invalide." }, 400);
  const ds = await domainStatus(env, email);
  const mxs = await mxOf(dom(replyTo));
  const acts = advice(cur, email, replyTo, ds, mxs);
  await env.DB.prepare(DDL).run();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('from_email', ?, ?, 'admin')").bind(email, now),
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('from_name', ?, ?, 'admin')").bind(name, now),
    env.DB.prepare("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('reply_to', ?, ?, 'admin')").bind(replyTo, now),
  ]);
  cache = null;
  const warn = ds.verified === false ? `Attention : le domaine d'envoi ${ds.domain} n'est pas vérifié dans Resend, l'envoi sera refusé tant qu'il ne l'est pas.` : null;
  return json({ code: 100, from_email: email, from_name: name, reply_to: replyTo, domain: ds.domain, domain_verified: ds.verified, limited: ds.limited, warning: warn, advice: acts, mxs });
}

/** MX records of a domain (public DNS over HTTPS), to name the provider that handles reception. */
async function mxOf(domain: string): Promise<{ name: string; provider: string }[]> {
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, { headers: { Accept: "application/dns-json" } });
    const d: any = await r.json();
    return (Array.isArray(d?.Answer) ? d.Answer : []).filter((x: any) => x.type === 15).map((x: any) => {
      const name = String(x.data || "").split(" ").pop().replace(/\.$/, "");
      const provider = /registrar-servers\.com$/i.test(name) ? "Namecheap" : /google\.com$/i.test(name) ? "Google" : /outlook\.com$/i.test(name) ? "Microsoft" : name;
      return { name, provider };
    });
  } catch { return []; }
}

/** Public, minimal: the reception address (contact) shown on the privacy page. */
export async function handleContact(env: Env): Promise<Response> {
  const s = await sender(env);
  return new Response(JSON.stringify({ email: s.replyTo || s.email, name: s.name }), { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}
