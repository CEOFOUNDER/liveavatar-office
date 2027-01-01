# liveavatar-office

LiveAvatar / HeyGen pages for Gilles Bonelli (seethenextmove.com).

| Path | Content |
|---|---|
| `index.html`, `background.jpg` | Original LiveAvatar office embed (do not modify) |
| `v2/` | Reference page: 16:9 scene, max 1280 px (quality reference) |
| `fr/` | **AI Coach Entretien Cadre**: French executive interview coach (GitHub Pages: https://ceofounder.github.io/liveavatar-office/fr/) |
| `backend/worker/` | Backend of `fr/`: Cloudflare Worker `frcoach-api` + D1 `frcoach`, deployed from GitHub only (`backend/README.md`, section 12 of the spec) |
| `.github/workflows/deploy-worker.yml` | GitHub Actions deployment of the backend (path A) |
| `docs/AI-COACH-SPEC.md` / `.pdf` | Functional specification (v4.2) |
| `UPLOAD.md` | How to deploy the backend from GitHub |

**Documentation rule.** Every change to `fr/`, `backend/` or `.github/` ships with an update of `docs/AI-COACH-SPEC.md` (version line, sections, lesson). Before pushing, run the check `docs_sync.py` of the Manus skill `liveavatar-office-deploy` (`--repo . --source-md <spec> --push`): it regenerates the PDF, fails on any inconsistency and verifies the GitHub Pages build.
