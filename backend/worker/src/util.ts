/** Shared helpers for the AI Coach Entretien Cadre worker. */
export interface Env {
  DB: D1Database;
  AI: Ai;
  LIVEAVATAR_API_KEY: string;
  RESEND_API_KEY?: string;
  REPORT_FROM?: string;
  /** E-mail signature (defaults: "AI Coach Entretien Cadre" / "Entraînement d'entretien pour cadres"). */
  REPORT_SIGNATURE_TITLE?: string;
  REPORT_SIGNATURE_SUBTITLE?: string;
  REPORT_MODEL?: string;
  REPORT_API_URL?: string;
  REPORT_API_KEY?: string;
  FR_SESSION_PER_IP?: string;
  FR_REPORT_PER_IP?: string;
  REPORT_SECRET?: string;
  REPORT_REASONING?: string;
  RESEND_API_URL?: string;
  RESEND_WEBHOOK_SECRET?: string;
  FR_CADRES_AGENT?: string;
  FR_DEFAULT_MINUTES?: string;
  FR_TRIAL_MINUTES?: string;
  FR_DEMO_DAILY_CAP?: string;
  FR_DETAIL_URL?: string;
  FR_DETAIL_TTL_HOURS?: string;
  FR_DETAIL_PER_IP?: string;
  FR_FONT_BASE?: string;
  ADMIN_TOKEN?: string;
  SUPPORT_EMAIL?: string;
  AVATAR_ID?: string;
}

export const LV = "https://api.liveavatar.com/v1";
export const DEFAULT_AGENT = "88861439-8322-4cee-a9ad-cb56c42c84c6";
export const DEFAULT_AVATAR = "ac68b98f-a2e8-45e2-b5a5-0867256b9695";

export const clean = (v: unknown, n = 1000) =>
  String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
export const cleanEmail = (v: unknown) => {
  const e = String(v ?? "").trim().toLowerCase().slice(0, 120);
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(e) ? e : "";
};
export const firstName = (v: unknown) =>
  clean(v, 40).replace(/[^\p{L}\s'-]/gu, "").split(" ")[0] || "";

export const toMin = (s: number) => Math.round((s / 60) * 10) / 10;
export const nowMs = () => Date.now();

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
  });
}

export function hex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function b64urlFromBytes(bytes: Uint8Array | ArrayBuffer) {
  const b = typeof bytes === "string" ? bytes : String.fromCharCode(...new Uint8Array(bytes as ArrayBuffer));
  return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64urlEncode(text: string) {
  return b64urlFromBytes(new TextEncoder().encode(text));
}
export function b64urlDecode(text: string) {
  const b = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}
export async function hmac(secret: string, text: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
}
/** Length-safe, constant-time-ish string comparison. */
export function sameText(a: string, b: string) {
  if (a.length !== b.length || !a) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
export function randomHex(n = 12) {
  return hex(crypto.getRandomValues(new Uint8Array(n)).buffer);
}
export function clientIp(req: Request) {
  return String(req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
}
export const csrfOk = (req: Request) => req.headers.get("x-fr-csrf") === "1";
export async function body(req: Request): Promise<any> {
  try {
    const t = await req.text();
    return t ? JSON.parse(t) : {};
  } catch {
    return {};
  }
}
export const escapeHtml = (t: unknown) =>
  String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
