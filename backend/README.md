# AI Coach Entretien Cadre — backend (Cloudflare Worker)

This folder is the backend of the French interview coach served by `fr/index.html` (GitHub Pages), live at https://frcoach-api.gilles-bonelli.workers.dev.
GitHub Pages cannot run a server, so the backend is a Cloudflare Worker whose source, schema and
deployment live here. Cloudflare only runs the code.

| Path | Purpose |
|---|---|
| `worker/src/` | Worker source (TypeScript): minutes balance, LiveAvatar session, report, admin, bank details |
| `worker/schema.sql` | D1 tables (accounts = minutes balance per e-mail, grants = per-session reservations, bank details and history, daily counters) |
| `seed.sql` | Initial balances, applied with `INSERT OR IGNORE` (never overwrites usage) |
| `worker/wrangler.toml` | Worker name `frcoach-api`, bindings `DB` (D1 `frcoach`) and `AI` (Workers AI, free report model) |
| `worker/deploy.sh` | Deploy command: installs, type-checks, creates D1 `frcoach` if missing, applies schema and seed, deploys |
| `ai-coach-entretien-cadre-source.tar.gz` | Same source packaged for reference |

## Minutes model

Every e-mail has one balance: `limit_seconds` = **free trial (2 min, `FR_DEFAULT_MINUTES`) + paid credits** (Stripe UK personal account, phase 2). A session reserves `min(20 min, remaining)`; when it closes, the Worker refunds the unused seconds, so the balance, the on-screen countdown and the debited minutes share one time origin (the LiveAvatar session start).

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
| `RESEND_API_KEY` | no | E-mails the free top-5 report; without it the report stays on screen only |

Admin: open `/api/fr/admin?token=<admin token>` (only Gilles). Everyone else uses the public page.
