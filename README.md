# liveavatar-office

LiveAvatar / HeyGen pages for Gilles Bonelli (seethenextmove.com).

| Path | Content |
|---|---|
| `index.html`, `background.jpg` | Original LiveAvatar office embed (do not modify) |
| `v2/` | Reference page: 16:9 scene, max 1280 px (quality reference) |
| `fr/` | **AI Coach Entretien Cadre**: French executive interview coach (GitHub Pages: https://ceofounder.github.io/liveavatar-office/fr/) |
| `backend/worker/` | Backend of `fr/`: Cloudflare Worker `frcoach-api` + D1 `frcoach`, deployed from GitHub only: verified bundle `backend/worker/dist/frcoach-api.js`; e-mail signature configurable (`REPORT_SIGNATURE_TITLE` / `REPORT_SIGNATURE_SUBTITLE`) (`backend/README.md`, section 12 of the spec) |
| `.github/workflows/deploy-worker.yml` | GitHub Actions deployment of the backend (path A) |
| `.github/workflows/docs-check.yml` | Read-only documentation check on every push and pull request |
| `docs/AI-COACH-SPEC.md` / `.pdf` | Functional specification (v4.25); live backend: https://frcoach-api.gilles-bonelli.workers.dev |
| `docs/rapport-detaille-v4.md` | Detailed interview report specification v4.0, draft for approval (three text styles, no small grey text, no rounded corners, no non-punctuation signs, report in the interview language) |
| `docs/rapport-detaille-v3.md` | Detailed interview report specification v3.0 (fixed template, writing rules, content budgets, automated checks), implemented in the Worker; `rapport-detaille-v2.md` is superseded |
| `tools/docs_sync.py` | Documentation check and publishing (`--push`) |
| `backend/worker/e2e/` | End-to-end harness, scenarios and quality review (`REVIEW.md`) |
| `UPLOAD.md` | How to deploy the backend from GitHub |

**Documentation rule.** Every change to `fr/`, `backend/` or `.github/` ships with an update of `docs/AI-COACH-SPEC.md` (version line, sections, lesson). Before pushing, run `python3 tools/docs_sync.py --repo . --source-md docs/AI-COACH-SPEC.md --push` (script in this repository): it checks the spec against the page, the live Worker and the repository, rejects third-party host names, regenerates the PDF when a Markdown to PDF command is available and verifies the GitHub Pages build. `.github/workflows/docs-check.yml` runs the read-only checks on GitHub.
