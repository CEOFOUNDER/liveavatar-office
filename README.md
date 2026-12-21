# AI Avatar – Office Edition

A single static page (GitHub Pages, no build step) that shows a LiveAvatar voice agent in a virtual office instead of on its green-screen studio backdrop. It is built and maintained with the Manus skill **`liveavatar-office-deploy`**; see [Maintenance](#maintenance-the-manus-skill).

**No web search (since 21 Dec 2026).** The page does not search the web: every question is answered by the stored agent itself. This is the 20 Dec 2026 build (commit `b203767`), restored on 21 Dec 2026 at the owner's request after a live web-search build could not be controlled; see [Web search: removed](#web-search-removed-21-dec-2026).

## How it works

The plain LiveAvatar `<iframe>` embed is cross-origin, so the browser can't reach its video frames to remove the green screen. This page therefore:

1. Asks a Cloudflare Worker (v2, vision on) or LiveAvatar directly (v1, public embed) for a session token, then calls `/v1/sessions/start`.
2. Joins the session's LiveKit room with the official `livekit-client` and plays the raw avatar video (hidden but rendered, which iOS requires).
3. Chroma-keys each new video frame on a `<canvas>` (green pixels become transparent) and draws the office photo `background.jpg` behind it.
4. Publishes the microphone so you can talk to the avatar, shows captions from the session's transcript events, and supports typed messages.

A keep-alive ping runs every 60 seconds while connected, and the session is stopped when you press **End** or leave the page.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Version 1 page: layout, styles and session/chroma-key logic |
| `v2/index.html` | Version 2 page: v1 plus mic / camera / screen share / End, self-view, chat switch and avatar vision. Generated from the skill template `templates/v2.html` (`scripts/new_page.py … --v2`) |
| `background.jpg` | Office backdrop (16:9, fills the video frame; shared by both versions) |

The Worker source, the page templates and all tests live in the skill `liveavatar-office-deploy`, not in this repository.

## Versions

| Version | URL | Features |
| --- | --- | --- |
| v1 | https://ceofounder.github.io/liveavatar-office/ | Voice chat, typed chat, captions, mute, End |
| v2 | https://ceofounder.github.io/liveavatar-office/v2/ | v1 plus microphone on/off, camera on/off with self-view, screen share on/off (laptop), a chat / voice switch that opens or closes the chat dialogue box, avatar vision (the avatar can see your camera or screen), and a mobile-first layout for phones |

## Web search: removed (21 Dec 2026)

From 20 Dec 2026, 19:42 UTC (commit `3224575`) to 21 Dec 2026, 08:13 UTC (`832186c`), v2 sent questions to the Cloudflare Worker `liveavatar-search` and had the avatar read the sourced answer with a **Sources** card (research v1 to v6: mute-hold, `speak_response`, 10 s timeout with one retry, Wikipedia and DuckDuckGo fallbacks, and in v6 a rule that only questions with a topic are searched).

It was never controllable enough. The stored agent answers every question by itself first, so a search that ran when it should not have left the visitor with a web answer to a conversational or camera question ("qu'est-ce que tu vois ?", "Où est-ce que tu m'emmènes ?" — a Wikipedia film title), or with the agent's own "je ne peux pas…" line after a search that found nothing. In practice the conversation broke down around each search.

On 21 Dec 2026, 09:22 UTC the owner asked to remove search completely until it can be controlled. The page was rolled back to the 20 Dec 2026 build `b203767` (commit `bcfee21`): its code contains no search at all — no `RESEARCH_URL`, no Sources card, no request to any search Worker — and the stored agent answers every question, camera and screen questions included.

The search build is kept in the skill for the later re-implementation: `templates/v2-research.html` (the v6 page), the `scripts/patch_research*.py` patches, `templates/worker/search/` (Worker 1.0.0 deployed, 1.2.0 prepared) and the search tests. The `liveavatar-search` Worker stays deployed but nothing calls it.

## Camera vision in v2

The avatar can only see your camera or screen share when the session is created with `vision: true` by a LiveAvatar **API key**. The public embed (`/v1/sessions/embed/token`) does **not** allow that: it silently ignores any camera track, which is why the avatar used to say "I can't access your camera".

Visitors do **not** need a key. The page asks a small Cloudflare Worker (source in the skill, live at `https://liveavatar-vision.gilles-bonelli.workers.dev`) for the session; the Worker holds the LiveAvatar API key as an encrypted secret and calls `POST /v1/sessions/token` with `X-API-KEY`, `vision: true`, the same avatar (`ac68b98f-…`) and voice agent (`2b244910-…`) as the embed. Each time the avatar answers it receives the newest camera or screen frame; if the camera and a screen share are both on, it looks at the screen share.

The start screen shows "Camera vision on: the AI can see your camera" and no key form. While talking, a badge under the status pill says whether the AI can see you: "AI sees your camera", "AI sees your screen", "Vision on: switch the camera on…" or red "AI cannot see you". On phones the badge uses short labels ("Camera off: AI is blind").

If the Worker fails, the page says so (toast and a red "Vision server failed" box) and falls back to the embed session, so a blind session is never silent. A personal key can still be pasted in the **Camera vision** box as an override; it is used only when the Worker fails, stays in that browser's `localStorage` and is sent only to `api.liveavatar.com`.

## Vision proxy (Cloudflare Worker)

| Item | Value |
| --- | --- |
| Code | Manus skill `liveavatar-office-deploy` (`templates/worker/`); no secrets in the code |
| URL | `https://liveavatar-vision.gilles-bonelli.workers.dev` (set as `VISION_PROXY` in `v2/index.html`) |
| Endpoints | `POST /session` `{"language":"multi"}` → LiveAvatar status/body passed through; `GET /health` → `{ok, key_configured, avatar_id}` |
| Allowed origins | `https://ceofounder.github.io`, `https://www.ceofounder.github.io`, plus `EXTRA_ORIGINS` (currently `http://localhost:8765` for tests); other origins get 403 |
| Settings | `LIVEAVATAR_API_KEY` (secret), `AVATAR_ID`, `VOICE_AGENT_ID`, `MAX_SESSION_S` (1200, the plan maximum), `EXTRA_ORIGINS` |
| Protection | 10 session requests per IP per 10 minutes (429 beyond that); sessions capped at 1200 s; `keep_vars = true` so deploys never drop dashboard variables |

Setup or recovery (about 5 minutes):

1. Cloudflare dashboard → Workers & Pages → `liveavatar-vision` → Settings → Variables and secrets → Add → **Secret** `LIVEAVATAR_API_KEY` = your LiveAvatar API key → Encrypt/Save → Deploy. (`wrangler secret put LIVEAVATAR_API_KEY` does the same.)
2. Copy `worker.js` and `wrangler.toml` from the skill into a folder and run `npx wrangler deploy` (needs a Cloudflare API token with *Workers Scripts: Edit*).
3. Check `curl https://liveavatar-vision.gilles-bonelli.workers.dev/health` shows `"key_configured":true`.

**Troubleshooting rules (each one was a real failure):**

- **Never judge success by `code`.** `/v1/sessions/token` has returned both `100` and `1000` for success. Trust `res.ok && data.session_token`. Checking for `1000` alone made every valid key look rejected and the avatar blind (v2 bug fixed in commit `8ffc683`).
- **`max_session_duration` above the plan limit is a hard error**: 1800 s returns HTTP 400 `code 4000`. The Worker caps at 1200 s.
- **After every `wrangler deploy`, check `/health`.** A deploy replaces dashboard variables; a key added as plain text is silently removed (`keep_vars = true` now prevents this). Secrets must be added as type **Secret**.
- **Read tokens from the dashboard HTML/text, not screenshots**: `O` and `0`, `I` and `l` look alike; a misread Cloudflare token gives `9109 Invalid access token`.
- **CORS:** the Worker allows `Content-Type` only, so the page must not send `X-API-KEY` (or any custom header) to the Worker. `localhost` origins need `EXTRA_ORIGINS`; changes take about a minute to propagate.
- **Cost:** the Worker itself is on the free plan (100,000 requests/day). Each visitor session spends LiveAvatar credits like a normal FULL session; the 1200 s cap and the per-IP throttle bound this.

## Phones and laptops

v2 is mobile-first since 20 Dec 2026. The goal is the same good experience whether a visitor joins from a laptop or a phone.

| | Laptop | Phone (portrait) | Phone (landscape) |
| --- | --- | --- | --- |
| Scene | 16:9 letterbox (office fully visible) | Full screen, 16:9 frame cropped at the sides, avatar large like a video call | 16:9 letterbox |
| Self-view | 16:9 window, top right | 3:4 upright window, top right | 16:9 window, top right |
| Camera sent | 1280×720, 1 Mbit/s | 480×640 (upright), 600 kbit/s | 640×480, 600 kbit/s |
| Controls | Mic, camera, screen share, End, chat switch | Mic, camera, End, chat switch (no screen share) | Mic, camera, End, chat switch |
| Chat | Dialogue box, bottom right | Full-height sheet above the keyboard | Dialogue box |

How the phone experience is implemented:

- **Portrait layout:** the scene fills `100dvw × 100dvh` and the canvas cover-crops the 16:9 frame (the top of the frame is nudged down 3 % so the avatar's head clears the status pill). Landscape phones and laptops keep the 16:9 view.
- **Safe areas:** `viewport-fit=cover` plus `env(safe-area-inset-*)` on the status pill, self-view, control bar, chat sheet and start panel, so nothing sits under the notch or home bar.
- **Start screen:** a bottom sheet; the **Start talking** button is always visible (the old 16:9 scene clipped it on portrait phones).
- **No start-up messages on phones:** the visitor has already pressed Start, so the "Vision is on…" toast and the camera-on toast are not shown; the "AI sees your camera" badge is the confirmation. Error messages (vision server failure) are still shown.
- **Chat:** full-height sheet; stays above the on-screen keyboard (`visualViewport` → CSS `--kb`); 16 px inputs so iOS does not zoom on focus.
- **iOS Safari:** the raw avatar `<video>` is kept rendered (2 px, opacity 0, never `display: none`) or iOS stops decoding frames and only the office shows. Remote audio is unlocked with `room.startAudio()` inside the tap, with a "Tap to hear the avatar" button if autoplay is still blocked.
- **Screen wake lock** keeps the phone awake during the call (re-acquired when the tab becomes visible again).
- **Touch targets** 44 px or more; 42 px buttons on iPhone SE-width screens so the bar and the chat switch never touch.
- **Performance on phones:** the chroma key runs at 480 px wide (instead of 854–1280), once per decoded video frame (`requestVideoFrameCallback`), the visible canvas is GPU-backed, and the background is pre-scaled and composited only when a new frame arrives (key loop 29 ms → 9 ms per frame at 4× CPU throttle). The camera runs at 15 fps.
- **Camera and vision on phones:** the camera track is published exactly like on the laptop, so the avatar can see the phone camera ("AI sees your camera") and describe the picture when asked by voice.

## Testing

All tests live in the skill `liveavatar-office-deploy` and must pass before publishing:

| Test | What it proves |
| --- | --- |
| `scripts/e2e_test.py <url> <prefix>` | v1: start, caption, typed chat, End |
| `scripts/e2e_v2_test.py <url> <prefix>` | v2 on a laptop: camera, mute, chat switch, screen share, End |
| `scripts/vision_logic_test.py <url>` | vision session handling (Worker key, personal key, code 100, 401), 13 checks |
| `scripts/sound_test.py <url> <desktop\|android\|iphone> [--camera]` | **Sound, end to end.** A fake microphone plays a spoken sentence; the AI must transcribe it word for word (mic path). The browser's audio output is recorded through a PulseAudio null sink; the avatar's voice must be recorded during the welcome and the answer (speaker path). Also checks the audio element, camera self-view, End and page errors. Run under `xvfb-run -a` |
| `scripts/research_logic_test.py`, `websearch_test.py`, `probe_worker.py`, `worker_intent_test.mjs` | The web-search build (archived, see Web search: removed): they test `templates/v2-research.html` and the search Worker, not the live page. Run them again before re-implementing search |

Last full run (21 Dec 2026, rollback to the `b203767` build, page commit `bcfee21`, no web search): laptop, Android and iPhone profiles all pass on the live URL and locally; desktop controls and the 13 vision checks pass. The live file contains no search code (0 occurrences of `RESEARCH_URL` or Sources). Local run (09:23 UTC): vision logic 13/13, laptop e2e all states correct (vision via the Worker, camera 1280×720, mute, chat, screen share, End), sound with mic, speaker and camera 10/10 on laptop, Android and iPhone. Live run (09:28–09:31 UTC): vision logic 13/13, laptop e2e all states correct (session API calls: `/v1/sessions/start` only), sound 10/10 on the three profiles (welcome RMS 0.32, 0.33, 0.33; answer 0.32, 0.27, 0.31; silence 0.00).

## Maintenance: the Manus skill

The page is generated and maintained with the Manus skill **`liveavatar-office-deploy`** (Manus skills folder `/home/ubuntu/skills/liveavatar-office-deploy/`). It is the source of truth for the code and the process.

| Skill resource | Purpose |
| --- | --- |
| `SKILL.md` | Workflow, rules and the pre-publish checklist |
| `templates/v2.html` | Master copy of `v2/index.html` (same code, `VISION_PROXY` empty for new sites); **no web search** since 21 Dec 2026 |
| `templates/v2-research.html` | Archived web-search build (research v6, live from `3224575` to `832186c`, rolled back on request); not used by the live page |
| `scripts/patch_research.py`, `patch_research_v2.py` … `patch_research_v6.py` | The patches that add the web search (v1 to v6) to a v2 page; for the later re-implementation |
| `templates/worker/search/` | `liveavatar-search` Worker (1.0.0 deployed, 1.2.0 prepared); unused since the rollback |
| `scripts/worker_intent_test.mjs` | Node test of the search Worker 1.2.0 intent |
| `templates/index.html` | Master copy of `v1/index.html` |
| `templates/worker/` | Cloudflare Worker source (`worker.js`, `wrangler.toml`) |
| `templates/README.md` | Generic version of this README, used for new deployments |
| `scripts/new_page.py` | Builds a site folder from an embed ID (`--v2` for version 2) |
| `scripts/*_test.py` | The tests above |
| `references/implementation-notes.md` | API flow, chroma-key maths, deploy notes |
| `references/troubleshooting.md` | Every bug met and its fix, including the phones table (M1–M12) |

**Rules (keep these in sync):**

1. **Change the page in the skill first.** Edit `templates/v2.html`, build with `new_page.py`, test, publish, then copy the published file back into the skill if anything was changed in place.
2. **Keep this README in sync with every visible change** (layout, controls, messages, phone behaviour) and with the Versions and Deployment record tables. Mirror the same change in the skill's `templates/README.md`.
3. **Record every bug and fix** in `references/troubleshooting.md` (status *Fixed* / *Avoided*) and add the rule to `SKILL.md` if it can prevent the next one.
4. **Never put keys in the page, the Worker code or this repository.** The Worker holds the LiveAvatar key as an encrypted secret.
5. **Run all tests** (Testing section) before publishing, then verify the live file hash after publishing.
6. **The live page has no web search.** Do not add the search patches to `v2/index.html` until the owner asks for it; when search comes back it must be controlled (explicitly asked for, or visibly off by default) and re-implemented from `templates/v2-research.html` with all the search tests.

## Customising

- **Embed ID / language:** edit `EMBED_ID` and `LANGUAGE` at the top of the script in `index.html` (and `v2/index.html`), or pass them to `new_page.py`.
- **Avatar / voice agent used for vision sessions:** `AVATAR_ID` and `VOICE_AGENT_ID` in `v2/index.html` (both taken from the embed configuration).
- **Background:** replace `background.jpg` with any 16:9 image (around 1920×1080).
- **Key strength:** tweak `KEY_FROM` (lower = stricter, removes more) and `KEY_RANGE` (softness) in the script.
- **Phone tuning:** touch-device key width and fps cap `CAMERA_FPS` in the script; phone layout in the `@media (max-width: 900px) and (orientation: portrait)` CSS block; portrait self-view in `.pip`.

## Hosting

Served directly by GitHub Pages from the `main` branch. Open a version's URL and press **Start talking**.

## Deployment record

| Commit | Change |
| --- | --- |
| `c9723a5` | v2 with avatar vision |
| `8ffc683` | v2 vision fix (code 100), key check, vision badge |
| `d1a80e5` | v2: avatar vision via Cloudflare Worker proxy, no visitor key |
| `c9dc993` | v2: mobile support (full-screen portrait scene, safe areas, iOS audio unlock, keyboard-aware chat, lighter chroma key) |
| `23da880` | v2: upright self-view and phone camera on portrait phones; no start-up or camera-on messages on phones |
| `23ca1a4` | README: phones and laptops, testing, maintenance and this skill's resources |
| `b203767` | v2: header comment pointing to the skill (the build restored below) |
| `3224575` … `832186c` | v2 live web search (research v1 to v6, Worker `liveavatar-search`, Sources card), rolled back the same day on request |
| `bcfee21` | v2: web search removed, back to the `b203767` page (no search code, no Worker calls, no Sources card) |

## Updating this repository

The Manus GitHub connection is **read-only** for this repository (`git push` returns 403 "Resource not accessible by integration" even when the API reports push permission). Publish in one of these ways:

1. **GitHub upload form** (what was used): `https://github.com/CEOFOUNDER/liveavatar-office/upload/main` for `README.md`, `…/upload/main/v2` for `v2/index.html`; keep "Commit directly to the main branch".
2. **Fine-grained personal access token** with *Contents: Read and write* on this repository (use it for `git push`, never commit it, delete it afterwards).

After publishing, check `gh api repos/CEOFOUNDER/liveavatar-office/pages/builds/latest --jq .status` is `built` and that the live file matches (`curl …/v2/?cb=N | sha1sum`). Do not drive a personal Chrome via remote debugging beyond GitHub's own upload form: Chrome then shows the infobar "Manus AI Operator started debugging this browser".
