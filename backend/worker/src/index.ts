/**
 * AI Coach Entretien Cadre: backend for fr/index.html on GitHub Pages.
 * Deployed from https://github.com/CEOFOUNDER/liveavatar-office (backend/worker) to Cloudflare Workers.
 * Routes: /api/fr/allowance, /api/fr/session, /api/fr/session/close, /api/fr/report, /api/fr/admin[...].
 */
import type { Env } from "./util";
import { json } from "./util";
import { handleSession } from "./session";
import { handleResendWebhook } from "./resendwh";
import { handleReport, handleDetail, adminDetail, emailStatus, resendAdmin, handleDetailPdf, adminReportPreview, adminReportQueue, adminReportPlanPut, adminSrcUpdate, runPdfJobs, purgeExpired } from "./report";
import { handleMinutes, isAdmin } from "./minutes";
import { handleBank } from "./bank";
import { handleSettings, handleContact } from "./settings";
import { adminPage, notAdminPage } from "./adminPage";

const ALLOWED = [
  /^https:\/\/(www\.)?ceofounder\.github\.io$/,
  /^https:\/\/(www\.)?seethenextmove\.com$/,
  /^https?:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];

function cors(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-FR-CSRF, X-Admin-Token",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export default {
  /** Cron trigger (every minute, wrangler.toml [triggers]): builds the queued detailed-report PDFs. */
  async scheduled(_c: any, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(purgeExpired(env).catch((e) => console.error("[frCron] purge", (e as Error).message)));
    ctx.waitUntil(runPdfJobs(env, 60000).then((s) => { if (s) console.log("[frPdf] cron", s); }));
  },
  async fetch(req: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const origin = req.headers.get("origin") || "";
    const path = url.pathname;

    if (path === "/" || path === "/api/health") return json({ ok: true, service: "AI Coach Entretien Cadre" });

    if (!path.startsWith("/api/fr/")) return json({ code: 404, message: "Introuvable." }, 404);
    if (origin && !ALLOWED.some((r) => r.test(origin))) return json({ code: 403, message: "Cette page n'est pas autorisée." }, 403);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });

    const wrap = async (r: Response | null) => {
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
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await adminReportPreview(req, env));
      }
      if (path === "/api/fr/admin/report/queue" && req.method === "POST") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await adminReportQueue(req, env));
      }
      if (path === "/api/fr/admin/src" && req.method === "GET") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await adminSrcUpdate(req, env, url));
      }
      if (path === "/api/fr/admin/report/plan" && req.method === "POST") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await adminReportPlanPut(req, env));
      }
      if (path === "/api/fr/resend/webhook") return handleResendWebhook(req, env);
      if (path === "/api/fr/contact" && req.method === "GET") return wrap(await handleContact(env));
      if (path === "/api/fr/admin/settings" && (req.method === "GET" || req.method === "POST")) {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await handleSettings(env, url, req));
      }
      if (path === "/api/fr/admin/detail" && req.method === "GET") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await adminDetail(env, url));
      }
      if (path === "/api/fr/admin/email" && req.method === "GET") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await emailStatus(env, String(url.searchParams.get("id") || "")));
      }
      if (path === "/api/fr/admin/resend") {
        if (!(await isAdmin(env, url, req))) return json({ code: 403, message: "Accès refusé." }, 403);
        return wrap(await resendAdmin(env, url, req));
      }
      const bank = await handleBank(req, env, url);
      if (bank) return wrap(bank);
      if (path === "/api/fr/admin" && req.method === "GET") {
        const ok = await isAdmin(env, url, req);
        return wrap(new Response(ok ? adminPage() : notAdminPage(), {
          status: ok ? 200 : 403,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" },
        }));
      }
      const r = await handleMinutes(req, env, url, path);
      return wrap(r);
    } catch (e) {
      console.error("[fr] unhandled", (e as Error).stack || (e as Error).message);
      return wrap(json({ code: 500, message: "Erreur interne." }, 500));
    }
  },
};
