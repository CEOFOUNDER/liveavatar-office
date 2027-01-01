/** Payout / bank details: admin link only. Every save is kept in bank_history. Values never go to GitHub. */
import type { Env } from "./util";
import { clean, json, csrfOk, nowMs, body } from "./util";
import { isAdmin } from "./minutes";

const FIELDS = ["holder", "bankName", "iban", "bic", "country", "currency", "vatStatus", "vatNumber", "payoutSchedule", "notes"] as const;
type Field = (typeof FIELDS)[number];
const MAX: Record<Field, number> = { holder: 200, bankName: 200, iban: 34, bic: 11, country: 2, currency: 3, vatStatus: 40, vatNumber: 30, payoutSchedule: 20, notes: 500 };
const COLUMN: Record<Field, string> = {
  holder: "holder", bankName: "bank_name", iban: "iban", bic: "bic", country: "country", currency: "currency",
  vatStatus: "vat_status", vatNumber: "vat_number", payoutSchedule: "payout_schedule", notes: "notes",
};

export function ibanValid(iban: string) {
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
export const maskIban = (iban: string) => {
  const v = iban.replace(/\s+/g, "");
  return v.length > 8 ? `${v.slice(0, 4)} •••• •••• ${v.slice(-4)}` : v;
};

function normalise(b: Record<string, unknown>) {
  const upper = ["iban", "bic", "country", "currency", "vatNumber"];
  const out = {} as Record<Field, string>;
  for (const f of FIELDS) {
    let v = clean(b[f], MAX[f]);
    if (upper.includes(f)) v = v.toUpperCase();
    if (f === "iban" || f === "bic") v = v.replace(/\s+/g, "");
    out[f] = v;
  }
  if (!out.currency) out.currency = "EUR";
  return out;
}

type Row = Record<Field, string> & { updatedBy: string; updatedAt: number };
async function load(env: Env): Promise<Row | null> {
  const r = await env.DB.prepare("SELECT * FROM bank_details WHERE id = 1").first<any>();
  if (!r) return null;
  const out: any = { updatedBy: r.updated_by, updatedAt: r.updated_at };
  for (const f of FIELDS) out[f] = r[COLUMN[f]] ?? "";
  return out as Row;
}

export async function handleBank(req: Request, env: Env, url: URL): Promise<Response | null> {
  if (url.pathname !== "/api/fr/admin/bank") return null;
  if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Réservé à l'administrateur." }, 403);

  if (req.method === "GET") {
    try {
      const d = await load(env);
      const history = (await env.DB.prepare("SELECT id, actor, method, after_json, created_at FROM bank_history ORDER BY id DESC LIMIT 20").all<any>()).results || [];
      const pick = (s: string) => {
        try { return JSON.parse(s || "{}"); } catch { return {}; }
      };
      return json({
        code: 100, method: "token",
        details: {
          holder: d?.holder ?? "", bankName: d?.bankName ?? "", iban: d?.iban ?? "", bic: d?.bic ?? "", country: d?.country ?? "", currency: d?.currency ?? "EUR",
          vatStatus: d?.vatStatus ?? "", vatNumber: d?.vatNumber ?? "", payoutSchedule: d?.payoutSchedule ?? "", notes: d?.notes ?? "",
          updatedBy: d?.updatedBy ?? "", updatedAt: d?.updatedAt ? new Date(d.updatedAt).toISOString() : null,
        },
        history: history.map((h) => {
          const a = pick(h.after_json);
          return { id: h.id, actor: h.actor, method: h.method, iban: maskIban(String(a.iban || "")), holder: String(a.holder || ""), createdAt: new Date(h.created_at).toISOString() };
        }),
      });
    } catch (e) {
      console.error("[frBank] read failed", (e as Error).message);
      return json({ code: 503, message: "Base indisponible." }, 503);
    }
  }

  if (req.method === "POST") {
    if (!csrfOk(req)) return json({ code: 403, message: "Requête refusée (protection CSRF)." }, 403);
    const next = normalise(await body(req));
    if (next.iban && !ibanValid(next.iban)) return json({ code: 400, message: "IBAN invalide (clé de contrôle incorrecte)." }, 400);
    if (next.bic && !/^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(next.bic)) return json({ code: 400, message: "BIC invalide." }, 400);
    if (next.country && !/^[A-Z]{2}$/.test(next.country)) return json({ code: 400, message: "Pays : code à deux lettres (FR, GB…)." }, 400);
    if (next.iban && next.country && next.iban.slice(0, 2) !== next.country) return json({ code: 400, message: "L'IBAN ne correspond pas au pays indiqué." }, 400);
    try {
      const before = await load(env);
      const cols = FIELDS.map((f) => COLUMN[f]).concat(["updated_by", "updated_at"]).join(", ");
      const qs = FIELDS.map(() => "?").join(",");
      const upd = FIELDS.map((f) => `${COLUMN[f]} = excluded.${COLUMN[f]}`).concat(["updated_by = excluded.updated_by", "updated_at = excluded.updated_at"]).join(", ");
      const vals = FIELDS.map((f) => next[f]);
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO bank_details(id, ${cols}) VALUES(1, ${qs}, ?, ?) ON CONFLICT(id) DO UPDATE SET ${upd}`).bind(...vals, "lien administrateur", nowMs()),
        env.DB.prepare("INSERT INTO bank_history(actor, method, before_json, after_json, created_at) VALUES(?,?,?,?,?)").bind(
          "lien administrateur", "token", JSON.stringify(before ?? {}), JSON.stringify(next), nowMs(),
        ),
      ]);
      return json({ code: 100, saved: true });
    } catch (e) {
      console.error("[frBank] save failed", (e as Error).message);
      return json({ code: 503, message: "Enregistrement impossible pour l'instant." }, 503);
    }
  }
  return null;
}
