# AI Coach Entretien Cadre — backend (Cloudflare Worker)

This folder is the backend of the French interview coach served by `fr/index.html` (GitHub Pages), live at https://frcoach-api.gilles-bonelli.workers.dev.
GitHub Pages cannot run a server, so the backend is a Cloudflare Worker whose source, schema and
deployment live here. Cloudflare only runs the code.

| Path | Purpose |
|---|---|
| `worker/src/` | Worker source (TypeScript): minutes balance, LiveAvatar session, report, admin, bank details |
| `worker/schema.sql` | D1 tables: `accounts` (minutes balance per e-mail), `grants` (per-session reservations), `bank_details`, `bank_history`, `daily` (rate counters), `email_events` (Resend webhook events), `detailed_reports` (€83.30 detailed report: token, first name, Markdown, created/expires; deleted after 24 h) |
| `seed.sql` | Initial balances, applied with `INSERT OR IGNORE` (never overwrites usage) |
| `worker/wrangler.toml` | Worker name `frcoach-api`, bindings `DB` (D1 `frcoach`) and `AI` (Workers AI, free report model), default variables (table below) |
| `worker/dist/` | Verified production bundle `frcoach-api.js` (+ `.gz`), uploaded after its SHA-256 check |
| `worker/deploy.sh` | Deploy command: installs, type-checks, creates D1 `frcoach` if missing, applies schema and seed, deploys |
| `ai-coach-entretien-cadre-source.tar.gz` | Same source packaged for reference |

## Minutes model

Every e-mail has one balance: `limit_seconds` = **free trial (2 min, `FR_DEFAULT_MINUTES`) + paid credits** (Stripe UK personal account, phase 2). A session reserves `min(20 min, remaining)`; when it closes, the Worker refunds the unused seconds, so the balance, the on-screen countdown and the debited minutes share one time origin (the LiveAvatar session start).

## Worker variables (Cloudflare → frcoach-api → Settings → Variables and Secrets)

| Name | Default | Use |
|---|---|---|
| `REPORT_FROM` | `AI Coach Entretien Cadre <coach@seethenextmove.ai>` | Sender (verified Resend domain `seethenextmove.ai`) |
| `REPORT_SIGNATURE_TITLE` | `AI Coach Entretien Cadre` | E-mail signature, bold line (empty = hidden) |
| `REPORT_SIGNATURE_SUBTITLE` | `Entraînement d'entretien pour cadres` | E-mail signature, grey line (empty = hidden) |
| `FR_DEFAULT_MINUTES` / `FR_TRIAL_MINUTES` | `3` / `2` | Creation credit and free trial |
| `FR_DEMO_DAILY_CAP` | `50` | Demo sessions per day, all visitors (raise temporarily for test campaigns) |
| `FR_SESSION_PER_IP` / `FR_REPORT_PER_IP` / `FR_DETAIL_PER_IP` | `10` / `10` / `30` per day | Per-IP limits |
| `FR_DETAIL_URL`, `FR_DETAIL_TTL_HOURS` | GitHub Pages `fr/detail.html`, `24` | Detailed report purchase page and retention |
| `FR_CADRES_AGENT` | persona context id | LiveAvatar agent |
| Secrets `LIVEAVATAR_API_KEY`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` | — | Never in the repository |

Any settings change must keep every plain binding (lesson L34): check the bindings list after each change.

## Deploy

Two equivalent paths, both started from GitHub:

**A. GitHub Actions (recommended).** Add the repository secrets below, then Actions → deploy-worker → Run workflow (or push any change in this folder). The workflow deploys, then writes the Worker address into `fr/index.html`.

**B. Cloudflare Workers Builds (secrets stay in Cloudflare).** Workers & Pages → frcoach-api → Settings → Builds → Connect to Git → `CEOFOUNDER/liveavatar-office`; root directory `backend/worker`; build command `npm install`; deploy command `bash deploy.sh`; build token with Workers Scripts:Edit and D1:Edit; add the Worker secret `LIVEAVATAR_API_KEY` in the Worker settings. Every GitHub push then deploys. The admin token is derived inside the Worker from `LIVEAVATAR_API_KEY`, so no admin secret is needed.


`.github/workflows/deploy-worker.yml` runs on every change in this folder: it installs, type-checks, creates the D1 database `frcoach` if missing, applies `schema.sql` and `seed.sql`, pushes the Worker secrets and deploys.

Repository secrets (Settings → Secrets and variables → Actions):

| Secret | Required | Use |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | yes | Workers Scripts:Edit, D1:Edit, Workers AI:Read, Account Settings:Read |
| `CLOUDFLARE_ACCOUNT_ID` | yes | Cloudflare account id |
| `LIVEAVATAR_API_KEY` | yes | LiveAvatar session tokens; the admin token is derived from it (`HMAC-SHA256(key, "fr-admin-v1")`) |
| `RESEND_API_KEY` | no | E-mails the free top-5 report from `REPORT_FROM`; without it the report stays on screen only |
| `RESEND_WEBHOOK_SECRET` | no | Resend webhook (`email.delivered`) → `/api/fr/resend/webhook`, used by the admin delivery check |

Admin: open `/api/fr/admin?token=<admin token>` (only Gilles). Everyone else uses the public page.

Production bundle (2 January 2027): `dist/frcoach-api.js` SHA-256 `84cb2fe9…c946` (gzip `76cd2639…27d4`, commit `bd57401`).
