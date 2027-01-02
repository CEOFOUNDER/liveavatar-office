# Deploying the AI Coach Entretien Cadre backend from GitHub

The page `fr/index.html` is served by GitHub Pages. Its backend is the Cloudflare Worker `backend/worker/` (database D1 `frcoach`), live at **https://frcoach-api.gilles-bonelli.workers.dev**. Cloudflare only runs the code; source, schema and deployment live here.

## Path A: GitHub Actions

Repository → Settings → Secrets and variables → Actions:

| Secret | Value |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare → My Profile → API Tokens → Create Custom Token, no expiry. Account: Workers Scripts Edit, D1 Edit, Workers AI Read, Account Settings Read. Zone (`seethenextmove.com`): Workers Routes Edit, Zone Read |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Overview, right column « Account ID » |
| `LIVEAVATAR_API_KEY` | LiveAvatar key |
| `RESEND_API_KEY` | Optional: sends the free report by e-mail (otherwise it is shown on the page) |

Then Actions → deploy-worker → Run workflow. The workflow runs `backend/worker/deploy.sh` (creates D1 if missing, schema, seed, deploy), sets the Worker secret, and writes the Worker URL into `fr/index.html`.

## Path B: Cloudflare Workers Builds (secrets stay in Cloudflare)

Workers & Pages → Create → Import a repository → `CEOFOUNDER/liveavatar-office`. Root directory `backend/worker`, build command `npm install`, deploy command `bash deploy.sh`, build token with Workers Scripts Edit + D1 Edit. Worker settings → Variables and Secrets: `LIVEAVATAR_API_KEY` (and optionally `RESEND_API_KEY`). Every push to `main` in `backend/` deploys.

## Admin (Gilles only)

https://frcoach-api.gilles-bonelli.workers.dev/api/fr/admin?token=<token>. Token = `HMAC-SHA256(LIVEAVATAR_API_KEY, "fr-admin-v1")`, computed inside the Worker; no extra secret.
