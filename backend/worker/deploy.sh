#!/usr/bin/env bash
# Deploy command for Cloudflare Workers Builds (Workers & Pages > frcoach-api > Settings > Builds > Connect to Git,
# repository CEOFOUNDER/liveavatar-office, root directory backend/worker, deploy command: bash deploy.sh).
# Also used by GitHub Actions. Needs CLOUDFLARE_API_TOKEN (or the build token) and CLOUDFLARE_ACCOUNT_ID.
set -euo pipefail
cd "$(dirname "$0")"
export CI="${CI:-1}"
npm install --no-audit --no-fund >/dev/null
npx tsc --noEmit
ID=$(npx wrangler d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s);const x=(a||[]).find(r=>r.name==="frcoach");if(x)console.log(x.uuid)})')
if [ -z "$ID" ]; then
  ID=$(npx wrangler d1 create frcoach --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(j.uuid||j.result?.uuid||"")})')
fi
if [ -z "$ID" ]; then echo "D1 database frcoach introuvable"; exit 1; fi
echo "D1 id: $ID"
sed -i "s/database_id = \".*\"/database_id = \"$ID\"/" wrangler.toml
npx wrangler d1 execute frcoach --remote --yes --file=schema.sql
npx wrangler d1 execute frcoach --remote --yes --file=../seed.sql
npx wrangler deploy
