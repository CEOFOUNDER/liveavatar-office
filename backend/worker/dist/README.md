# Verified production bundle

`frcoach-api.js` is the bundled Worker (`src/index.ts`, esbuild, ESM, platform neutral) that is deployed to Cloudflare as `frcoach-api`.
`frcoach-api.js.gz` is the same file gzip -9 -n. The SHA-256 of the file is recorded in `docs/AI-COACH-SPEC.md` (section 14) after each deploy; the deployer downloads this file from GitHub, checks the SHA-256, then uploads it with the Worker bindings.
Rebuild: `npx esbuild src/index.ts --bundle --format=esm --platform=neutral --main-fields=module,main --outfile=dist/frcoach-api.js`.
