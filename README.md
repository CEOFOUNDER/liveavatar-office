# AI Avatar – Office Edition

A single static page (GitHub Pages, no build step) that shows a LiveAvatar voice agent in a virtual office instead of on its green-screen studio backdrop.

## How it works

The plain LiveAvatar `<iframe>` embed is cross-origin, so the browser can't reach its video frames to remove the green screen. This page therefore:

1. Asks LiveAvatar for a session using the public embed ID (`/v1/sessions/embed/token`, then `/v1/sessions/start`).
2. Joins the session's LiveKit room with the official `livekit-client` and plays the raw avatar video.
3. Chroma-keys every frame on a `<canvas>` (green pixels become transparent) and draws the office photo `background.jpg` behind it.
4. Publishes the microphone so you can talk to the avatar, shows captions from the session's transcript events, and supports typed messages.

A keep-alive ping runs every 60 seconds while connected, and the session is stopped when you press **End** or leave the page.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Version 1 page: layout, styles and session/chroma-key logic |
| `v2/index.html` | Version 2 page: adds camera on/off, screen share, a chat dialogue switch and avatar vision |
| `background.jpg` | Office backdrop (16:9, fills the video frame; shared by both versions) |
| (skill) `templates/worker/` | Cloudflare Worker source that holds the LiveAvatar API key for vision sessions (see below) |
| `test/` | Playwright tests: `e2e_v2.py` (controls), `vision_logic.py` (proxy, fallback, key paths) |

## Versions

| Version | URL | Features |
| --- | --- | --- |
| v1 | https://ceofounder.github.io/liveavatar-office/ | Voice chat, typed chat, captions, mute, End |
| v2 | https://ceofounder.github.io/liveavatar-office/v2/ | v1 plus microphone on/off, camera on/off with self-view, screen share on/off, a chat / voice switch that opens or closes the chat dialogue box, and avatar vision (the avatar can see your camera or screen) |

## Camera vision in v2

The avatar can only see your camera or screen share when the session is created with `vision: true` by a LiveAvatar **API key**. The public embed (`/v1/sessions/embed/token`) does **not** allow that: it silently ignores any camera track, which is why the avatar used to say "I can't access your camera".

Visitors do **not** need a key. The page asks a small Cloudflare Worker (source in the skill, live at `https://liveavatar-vision.gilles-bonelli.workers.dev`) for the session; the Worker holds the LiveAvatar API key as an encrypted secret and calls `POST /v1/sessions/token` with `X-API-KEY`, `vision: true`, the same avatar (`ac68b98f-…`) and voice agent (`2b244910-…`) as the embed. Each time the avatar answers it receives the newest camera or screen frame; if the camera and a screen share are both on, it looks at the screen share.

The start screen shows "Camera vision on: the AI can see your camera" and no key form. While talking, a badge under the status pill says whether the AI can see you: "AI sees your camera", "AI sees your screen", "Vision on: switch the camera on…" or red "AI cannot see you".

If the Worker fails, the page says so (toast and a red "Vision server failed" box) and falls back to the embed session, so a blind session is never silent. A personal key can still be pasted in the **Camera vision** box as an override; it is used only when the Worker fails, stays in that browser's `localStorage` and is sent only to `api.liveavatar.com`.

## Vision proxy (Cloudflare Worker)

| Item | Value |
| --- | --- |
| Code | Bundled in the Manus skill `liveavatar-office-deploy` (`templates/worker/`) and in section 17.8 of the Word specification; no secrets in the code |
| URL | `https://liveavatar-vision.gilles-bonelli.workers.dev` (set as `VISION_PROXY` in `v2/index.html`) |
| Endpoints | `POST /session` `{"language":"en"}` → LiveAvatar status/body passed through; `GET /health` → `{ok, key_configured, avatar_id}` |
| Allowed origins | `https://ceofounder.github.io`, `https://www.ceofounder.github.io`, plus `EXTRA_ORIGINS` (currently `http://localhost:8765` for tests); other origins get 403 |
| Settings | `LIVEAVATAR_API_KEY` (secret), `AVATAR_ID`, `VOICE_AGENT_ID`, `MAX_SESSION_S` (1200, the plan maximum), `EXTRA_ORIGINS` |
| Protection | 10 session requests per IP per 10 minutes (429 beyond that); sessions capped at 1200 s; `keep_vars = true` so deploys never drop dashboard variables |

Setup or recovery (about 5 minutes):

1. Cloudflare dashboard → Workers & Pages → `liveavatar-vision` → Settings → Variables and secrets → Add → **Secret** `LIVEAVATAR_API_KEY` = your LiveAvatar API key → Encrypt/Save → Deploy. (`wrangler secret put LIVEAVATAR_API_KEY` does the same.)
2. Copy `worker.js` and `wrangler.toml` into a folder and run `npx wrangler deploy` (needs a Cloudflare API token with *Workers Scripts: Edit*).
3. Check `curl https://liveavatar-vision.gilles-bonelli.workers.dev/health` shows `"key_configured":true`.

**Troubleshooting rules (each one was a real failure):**

- **Never judge success by `code`.** `/v1/sessions/token` has returned both `100` and `1000` for success. Trust `res.ok && data.session_token`. Checking for `1000` alone made every valid key look rejected and the avatar blind (v2 bug fixed in commit `8ffc683`).
- **`max_session_duration` above the plan limit is a hard error**: 1800 s returns HTTP 400 `code 4000`. The Worker caps at 1200 s.
- **After every `wrangler deploy`, check `/health`.** A deploy replaces dashboard variables; a key added as plain text is silently removed (`keep_vars = true` now prevents this). Secrets must be added as type **Secret**.
- **Read tokens from the dashboard HTML/text, not screenshots**: `O` and `0`, `I` and `l` look alike; a misread Cloudflare token gives `9109 Invalid access token`.
- **CORS:** the Worker allows `Content-Type` only, so the page must not send `X-API-KEY` (or any custom header) to the Worker. `localhost` origins need `EXTRA_ORIGINS`; changes take about a minute to propagate.
- **Cost:** the Worker itself is on the free plan (100,000 requests/day). Each visitor session spends LiveAvatar credits like a normal FULL session; the 1200 s cap and the per-IP throttle bound this.

## Customising

- **Embed ID / language:** edit `EMBED_ID` and `LANGUAGE` at the top of the script in `index.html` (and `v2/index.html`).
- **Avatar / voice agent used for vision sessions:** `AVATAR_ID` and `VOICE_AGENT_ID` in `v2/index.html` (both taken from the embed configuration).
- **Background:** replace `background.jpg` with any 16:9 image (around 1920×1080).
- **Key strength:** tweak `KEY_FROM` (lower = stricter, removes more) and `KEY_RANGE` (softness) in the script.

## Hosting

Served directly by GitHub Pages from the `main` branch. Open a version's URL and press **Start talking**.

## Updating this repository

Push with `gh` (write-enabled GitHub connector or a fine-grained token with *Contents: Read and write* on this repository). Do not drive a personal Chrome via remote debugging to upload files: Chrome then shows the infobar "Manus AI Operator started debugging this browser".
