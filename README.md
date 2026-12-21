# AI Avatar – Office Edition

A single static page (GitHub Pages, no build step) that shows a LiveAvatar voice agent in a virtual office instead of on its green-screen studio backdrop. It is built and maintained with the Manus skill **`liveavatar-office-deploy`**; see [Maintenance](#maintenance-the-manus-skill).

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
| `v2/index.html` | Version 2 page: v1 plus mic / camera / screen share / End, self-view, chat switch, avatar vision and live web search. Generated from the skill template `templates/v2.html` (`scripts/new_page.py … --v2`, then `scripts/patch_research.py`, `scripts/patch_research_v2.py`, `scripts/patch_research_v3.py`, `scripts/patch_research_v4.py` and `scripts/patch_research_v5.py`) |
| `background.jpg` | Office backdrop (16:9, fills the video frame; shared by both versions) |

The Worker source, the page templates and all tests live in the skill `liveavatar-office-deploy`, not in this repository.

## Versions

| Version | URL | Features |
| --- | --- | --- |
| v1 | https://ceofounder.github.io/liveavatar-office/ | Voice chat, typed chat, captions, mute, End |
| v2 | https://ceofounder.github.io/liveavatar-office/v2/ | v1 plus microphone on/off, camera on/off with self-view, screen share on/off (laptop), a chat / voice switch that opens or closes the chat dialogue box, avatar vision (the avatar can see your camera or screen), live web search with a Sources card, and a mobile-first layout for phones |

## Specification

Full specification of the current build: **v2 page commit `832186c`** (21 Dec 2026, research v6). Everything in this section is taken from the published `v2/index.html` and the two Workers; if a change is published, this section changes with it.

### 1. Purpose and scope

A browser page that shows a LiveAvatar voice agent in a virtual office (office photo instead of the green-screen studio), usable the same way on a laptop, an Android phone or an iPhone: talk by voice, type, show the camera or screen to the avatar, and ask questions that need fresh web information, which the avatar answers with visible sources. Out of scope: user accounts, saved history, payments, server-side conversation storage (see 7).

### 2. System components

| Component | Runs on | Role | Live value |
| --- | --- | --- | --- |
| v2 page | GitHub Pages (`main`), browser | Scene, chroma key, controls, chat, captions, Sources card, research console | https://ceofounder.github.io/liveavatar-office/v2/ |
| v1 page | GitHub Pages (`main`), browser | Same without camera, screen share, vision and research | https://ceofounder.github.io/liveavatar-office/ |
| `liveavatar-vision` Worker | Cloudflare Workers (free plan) | Creates the vision session token; holds the LiveAvatar key | https://liveavatar-vision.gilles-bonelli.workers.dev (`/session`, `/health`) |
| `liveavatar-search` Worker | Cloudflare Workers (free plan) | Web research; returns a short answer with sources | https://liveavatar-search.gilles-bonelli.workers.dev (`/research`, `/health`, `/probe`) |
| LiveAvatar API | api.liveavatar.com | Session token, start, keep-alive, stop; session events | `EMBED_ID a4917c30-…`, `AVATAR_ID ac68b98f-…`, `VOICE_AGENT_ID 2b244910-…` |
| LiveKit room | streaming.liveavatar.com (per session) | Avatar video/audio tracks (`heygen` participant), visitor mic/camera/screen, data messages on topic `agent-control` | URL from `/v1/sessions/start` |
| External sources | Internet | Weather, news, facts, general search | Open-Meteo, GDELT, Wikipedia, Tavily, Brave, DuckDuckGo (see Live web search) |
| Cloudflare account | dashboard | Holds both Workers and their secrets | account `0dbb66f4…`, subdomain `gilles-bonelli` |

### 3. Session lifecycle

| Step | What the page does | Timing |
| --- | --- | --- |
| 1. Start | Visitor taps **Start talking**; microphone permission is requested inside the tap (iOS requires it) | — |
| 2. Session token | v2: `POST VISION_PROXY/session` → Worker `POST /v1/sessions/token` (FULL, `vision: true`, same avatar and voice agent, `max_session_duration` 1200 s); v1: `POST /v1/sessions/embed/token` | 1–3 s |
| 3. Fallback | If the Worker fails, the page shows a toast and red "Vision server failed" box, then uses the embed session (works, no vision, no `speak_text`) | — |
| 4. Start | `POST api.liveavatar.com/v1/sessions/start` with the token | — |
| 5. Connect | Joins the LiveKit room, plays the avatar video hidden-but-rendered and its audio, publishes the mic; on v2 the camera stays off until the visitor taps the camera button | 1–3 s |
| 6. Conversation | Avatar greets and talks; captions from transcript events; mic, camera and screen can be toggled | until End |
| 7. Keep-alive | `POST /v1/sessions/keep-alive` | every 60 s |
| 8. End | **End** or leaving the page: `POST /v1/sessions/stop` (also `keepalive` fetch on unload), leaves the room, stops tracks, hides the Sources card | — |

### 4. User interface

| Element | Laptop | Phone | States / wording |
| --- | --- | --- | --- |
| Start screen | Panel with **Start talking**, "Camera vision on: the AI can see your camera", optional personal-key box (used only if the Worker fails) | Bottom sheet, button always visible, no toasts | — |
| Scene | Office photo, 16:9 letterbox | Portrait: full screen, cropped 16:9 | `background.jpg` |
| Status pill | Top left | Top left, inside the safe area | Connecting, live, ended |
| Vision badge | Under the status pill | Same, short labels | "AI sees your camera", "AI sees your screen", "Vision on: switch the camera on…", red "AI cannot see you", "Camera off: AI is blind" |
| Self-view | 16:9 window, top right | 3:4 upright window | Shown while the camera is on |
| Controls | Mic, camera, screen share, End, chat switch | Mic, camera, End, chat switch (no screen share) | Labels "Mute/Unmute microphone", "Turn camera off/on", "Stop sharing screen", "Share screen", End |
| Chat switch | Opens/closes the chat box | Opens/closes the chat sheet above the keyboard | Typed questions go through the same path as voice |
| Chat | Dialogue box, bottom right | Full-height sheet | Visitor and avatar lines; the Sources card moves above the message field while open |
| Captions | Bottom of the scene | Same | Last line, hidden after 6 s |
| Sources card | Top left under the status pill; above the input when the chat is open | Same | "Recherche sur le web…" while searching; then up to 3 sources (title, site, date; tap opens); hides 25 s after the avatar's last words (the timer restarts while it speaks) or with ×, or on End. If no web source can answer, a short "Pas de réponse web" notice instead; if the search itself fails (no network, Worker down, slower than 10 s even on the second try), "Recherche web indisponible" (same card, same placement) |
| Toasts | Vision or camera errors only on phones | Errors only | — |

### 5. Configuration reference

All in the script of `v2/index.html` unless stated otherwise.

| Name | Value (live) | Meaning |
| --- | --- | --- |
| `EMBED_ID` | `a4917c30-12ff-435c-bd8f-8c9b9c110efe` | LiveAvatar embed used by the public-embed path |
| `LANGUAGE` | `multi` | Session language (`multi` = auto) |
| `AVATAR_ID` | `ac68b98f-a2e8-45e2-b5a5-0867256b9695` | Avatar for vision sessions (from the embed) |
| `VOICE_AGENT_ID` | `2b244910-7a18-4a51-8603-738210ec2875` | Stored voice agent (voice + context) |
| `API` | `https://api.liveavatar.com` | LiveAvatar API base |
| `VISION_PROXY` | `https://liveavatar-vision.gilles-bonelli.workers.dev/session` | Session backend (`""` = v1 path) |
| `RESEARCH_URL` | `https://liveavatar-search.gilles-bonelli.workers.dev/research` | Web research (`""` = off) |
| `AVATAR_IDENTITY` | `heygen` | Participant that sends the avatar tracks |
| `CMD_TOPIC` | `agent-control` | Data topic for avatar commands (`speak_text`, `speak_response`, `interrupt`) |
| `KEEP_ALIVE_MS` | 60000 | Keep-alive interval |
| `CAMERA_FPS` | 15 | Camera frame rate sent (avatar sees about 2 fps) |
| `SCREEN_FPS` | 5 | Screen-share frame rate |
| `KEY_FROM` / `KEY_RANGE` | 106 / 25 | Chroma key: green threshold (0–255) and soft edge |
| `KEY_STORAGE` / `CHECK_STORAGE` | `liveavatar_api_key` / `liveavatar_api_key_check` | `localStorage` keys for the personal-key fallback (that browser only) |
| `TOUCH` | coarse pointer or width < 900 px | Phone mode |
| `SHORT_LABELS` | width ≤ 640 px or height ≤ 500 px | Short badge and button labels |

### 6. Web research contract (page ↔ `liveavatar-search`)

| Parameter | Value |
| --- | --- |
| Request | `POST /research` `{"text": <question, max 500 chars>, "history": <last 8 chat turns, role + text>}` |
| Response | `{"ok", "speak", "intent", "provider", "sources":[{"title","url","domain","date"}]}`; `speak: null` = not a search question |
| Not searched | Greetings and thanks, camera/screen questions, text under 6 characters. **v6:** a question or sentence with no topic word left once its own verbs and interaction words are removed ("penser", "habiter", "emmener", "nom", "where", "are", "you"…), and no number: "Où est-ce que tu m'emmènes ?", "Qu'est-ce que tu en penses ?", "Tu habites où ?", "Where are you taking me?", "Tu t'appelles comment ?" — **no request is sent at all** (v6), the agent answers |
| Page hold (v4) | For a searchable question (weather, news, facts, prices, or any question once the Worker has Tavily/Brave keys), the page mutes the avatar's audio (`volume = 0`) while the search runs. The stored agent still answers on its own after 1–10 s; every time it starts speaking during the search or while the facts wait, the page **cuts that own answer** (`avatar.interrupt`, at most 5 times) and keeps the audio muted, so the visitor does not hear "Je ne peux pas…" or a clarifying question |
| Page answer (v4) | When the agent is quiet (150 ms after the cut, or 150 ms after its `avatar.speak_ended`), the page sends `avatar.speak_response` "Lis à voix haute, mot pour mot : « … »" (the stored agent ignores `speak_text`). It waits 3.8 s for the sourced speech and re-sends, up to 3 tries, then tries `speak_text` with the raw facts; `avatar.speak_text_rejected` resets the tries. Audio is unmuted and the agent's words shown only when the **sourced** `avatar.speak_started` arrives (`source_event_id` = the `speak_response` command's `event_id`). Safety nets: unmute after 15 s, give up after 21 s and show the facts in the chat as a notice. No answer, error or a general question without keys: volume back to 1, card hidden, no command (the agent's own answer is heard) |
| Wikipedia fallback (v4) | When the Worker finds nothing for a fact question ("qui est…", "c'est quoi…", "quelle est la capitale…"), the page asks French Wikipedia in parallel (`fr.wikipedia.org/w/api.php`, CORS `origin=*`, 2-sentence intro) and, if the article is clearly relevant (homonym pages skipped), asks the avatar to read it: "D'après fr.wikipedia.org : …", with the article as the source |
| Page timings | "Recherche sur le web…" after 0.6 s and shown for at least 1.2 s (no blink); request abandoned after 10 s (v5: the Worker 1.0.0 needs 2.5–5.6 s, 6 s cut real answers), the pending card stays up to 22 s; keys prefetched from `/health` at load |
| Page retry (v5b) | A Worker request that times out, fails on the network, returns a 5xx or an unreadable body is sent once more (a cold Worker can take more than 10 s; seen in the iPhone live run of 21 Dec 2026), while the fallbacks keep running; 4xx answers are not retried. "Recherche web indisponible" only if the retry fails too |
| Page fallbacks (v5) | Asked in parallel with the Worker for every searchable question except fresh/price ones (definitions included): French Wikipedia (`fr.wikipedia.org`, 2-sentence intro, homonym pages skipped, and for general questions only a page whose title has at least 60 % of the topic words — 50 % for "qui est…"), then DuckDuckGo Instant Answer (`api.duckduckgo.com`, CORS, French abstract, same 60 % title rule). Used only when the Worker has no answer or fails. Read as "D'après Wikipédia : …" / "D'après fr.wikipedia.org : …" / "D'après DuckDuckGo : …" with that page as the source. **v6:** the search query is the topic words only ("Où est-ce que la tour Eiffel se trouve ?" searches "tour eiffel", not the whole sentence, which Wikipedia answered with "Savants dont le nom est inscrit sur la tour Eiffel"), and no topic word means no fallback |
| Page failure notice (v5) | Timeout, network error or HTTP error and no fallback answer: card "Recherche web indisponible" ("La recherche a échoué : l'assistant répond avec ses connaissances."), audio unmuted, no command |
| Page de-duplication | Same transcription twice searched once (10 s); mic echo recognised within 20 s against the avatar's transcript, researched answer and captions (chunks of 12+ characters), and short fragments of what the avatar is saying (≤ 10 words, every content word one of its recent words, while it speaks or up to 6 s after); LiveAvatar's echo of the facts command ("Lis à voix haute, mot pour mot…") is never searched; the agent's own cut words are not shown; a request that showed no card of its own never hides the current Sources card; a pending answer is dropped only by the visitor's next transcription |
| Worker rules | 30 requests per IP per 5 min (429); answers cached 10 min (200 entries); geocoding cached 24 h (300 entries); providers run in parallel, 4 s each, 3.5 s search pages |
| Worker input | Question text and history are used only to search; nothing is stored beyond the in-memory caches |

### 7. Privacy and data flows

| Data | Sent to | Purpose |
| --- | --- | --- |
| Microphone audio | LiveKit room (LiveAvatar) | Speech recognition by the agent |
| Camera / screen frames | LiveKit room, ~2 fps | Avatar vision when asked |
| Raw avatar video | Stays in the browser (canvas) | Chroma key and office background |
| Questions and last 8 turns | `liveavatar-search` Worker → search providers | Web research |
| Personal API key (optional) | `localStorage` of that browser, then `api.liveavatar.com` only | Vision when the Worker fails |
| LiveAvatar API key | `liveavatar-vision` Worker secret | Session token; never in the page or repository |

### 8. Devices, browsers and limits

- Tested with real LiveAvatar sessions: desktop Chromium 1366×768; Android (Pixel 8 profile, Chrome 131, 412×915); iPhone (iPhone 15 Pro size, Safari 17, 390×664). Layout rules also cover landscape phones (16:9 view). The chroma-key cost was measured separately at 4× CPU throttle.
- Needs: WebRTC (RTCPeerConnection, getUserMedia), `requestVideoFrameCallback` (fallback to `requestAnimationFrame`), Canvas 2D; HTTPS.
- Limits: 10 vision-session requests per IP per 10 minutes (vision Worker); LiveAvatar sessions capped at 1200 s; each session spends LiveAvatar credits; the Workers run on the Cloudflare free plan.
- Targets: start to live in under 5 s on a normal connection; chroma-key loop ≤ 10 ms per frame at 4× CPU throttle (measured 9 ms); no layout shift or controls under the notch or home bar.

### 9. Known limitations

- Research runs in the page, not inside LiveAvatar (option A). Options B (custom LLM with tools) and C (LITE connectors) are documented but not used, because the managed agent has no tools and a custom LLM cannot be combined with the stored voice agent.
- A second question during an answer interrupts it, by design.
- The stored agent answers every question by itself first; the page can only cut that answer (up to 5 cuts) and ask for the sourced one. If LiveAvatar refuses all attempts for 21 s, the answer appears in the chat.
- DuckDuckGo often shows a challenge page to server IPs and GDELT is slow from some networks, so the optional Tavily and Brave keys are recommended.
- On a session without vision (Worker down), `speak_text` is refused; answers still work through `speak_response`.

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

## Live web search (v2)

Ask the avatar something that needs fresh information, e.g. "Quelle est la météo à Nice aujourd'hui ?", "Quoi de neuf en intelligence artificielle ?" or "Qui est Emmanuel Macron ?". The page sends the question to a small "console" backend (the Cloudflare Worker `liveavatar-search`), which searches the web and returns a short French answer with its sources. The page then interrupts the avatar and has it **say that answer word for word** (`avatar.speak_response`: "Lis à voix haute, mot pour mot : « … »"), and shows a **Sources** card (title, site and date of up to three pages; a tap opens the page). The card stays while the avatar reads the answer and hides 25 s after its last words, or with its × button.

Why the research runs in the page and not inside LiveAvatar: the managed agent context only accepts a prompt, an opening line and static links (no tools), and a custom LLM cannot be combined with the stored voice agent used for vision. So the page acts as the console that follows the conversation and hands the sourced facts to the avatar (option A in the design discussion; options B, a custom LLM with tools, and C, LITE connectors, are not used).

*The rows below describe Worker 1.2.0, which is prepared but not yet deployed; the deployed 1.0.0 answers today's weather for "météo à <ville>" and Wikipedia facts (see Deployed version). The page does not depend on the new Worker version: since v6 it does not send conversation questions to any Worker.*

| Question type | Source | Notes |
| --- | --- | --- |
| Weather ("météo à Nice", "quel temps fait-il à Marseille ?", "et demain à Lyon ?" after a weather question) | Open-Meteo forecast + geocoding (keyless) | Today: current temperature and range; "demain", "après-demain", "ce week-end", "hier": that day's range (Open-Meteo daily, past 1 day + 8 days); geocoding cached for 24 h |
| News ("actualités", "quoi de neuf", "dernières nouvelles") | GDELT news (keyless) | Slow from some networks (see Troubleshooting) |
| Facts ("qui est…", "c'est quoi…", "quelle est la capitale…") | Wikipedia (keyless, French) | Only when the article is clearly relevant |
| General questions without Tavily/Brave keys | Wikipedia as last resort (priority 5) | Encyclopedic topics only ("qui est Brigitte Bardot ?"); prices, offers, market data need Tavily or Brave |
| Anything else, or a low-relevance result | Tavily, then Brave (optional free API keys, added as Worker secrets `TAVILY_API_KEY` / `BRAVE_API_KEY`), then DuckDuckGo HTML (keyless) | Tavily/Brave give the best general answers; DuckDuckGo often shows a challenge page to server IPs |

What the visitor sees and when:

- Voice and typed questions both go through the search. The request carries the last eight chat turns, so follow-ups ("et demain ?", "et à Lyon ?") keep the topic.
- **One clean, sourced answer (v4).** The stored agent always answers on its own a few seconds after the question ("Je ne peux pas accéder aux données en temps réel", or a clarifying question). For a question the web can answer, the page mutes the avatar's audio while the search runs and, every time the agent starts that own answer, cuts it with `avatar.interrupt` (at most 5 cuts, nothing heard). Once the agent is quiet, the page asks it to read the sourced facts word for word; the sound and the chat line come back only when the agent actually starts reading them, so the visitor hears the welcome, then only the sourced answer. In real sessions that is about 25–38 s after the question (the keyless search takes a few seconds, the cuts and re-asks the rest). If the agent does not start within 3.8 s, the page re-sends the request (3 tries), then tries `speak_text` with the raw facts; if that is refused (`avatar.speak_text_rejected`) it goes back to `speak_response`; after 21 s it shows the facts in the chat instead, so the visitor is never left without the answer.
- **Wikipedia and DuckDuckGo fallback (v5).** In parallel with the Worker, the page asks French Wikipedia and the DuckDuckGo Instant Answer for every searchable question that is not about fresh data or prices ("Qui est Brigitte Bardot ?", "C'est quoi le Bitcoin ?", "Explique-moi la blockchain", "Parle-moi de la Tesla Model 3"). When the Worker finds nothing (or cannot be reached), the avatar reads the first sentences of a clearly relevant article ("D'après fr.wikipedia.org : …", "D'après Wikipédia : …", "D'après DuckDuckGo : …") with that page as the source. A page whose title is not about the topic ("Nice" for "la blockchain quantique") is not used.
- **Honest failure (v5).** The page waits 10 s for the Worker (it needed 2.5–5.6 s from Cloudflare; the old 6 s limit threw real answers away on slower links) and, if that request times out or fails, sends it once more (v5b: in one iPhone test run the Worker took more than 10 s). If both attempts fail and no fallback answers, the card says **Recherche web indisponible** instead of vanishing, and the agent's own answer is heard.
- **No web answer: a clear notice.** When neither the Worker nor the fallbacks can answer (e.g. news or prices without Tavily/Brave keys: "Combien coûte une Tesla Model 3 ?", "Quoi de neuf en IA ?"), the card shows **Pas de réponse web** and the agent's own answer is heard normally, instead of silence.
- **No flashing card.** While the search runs (more than 0.6 s), the Sources card shows **Recherche sur le web…** and stays visible at least 1.2 s. It is replaced by the sources of the answer, or fades out if there is no web answer, the search fails or the visitor moves on.
- Each step writes one `[research] …` line to the browser console (DevTools → Console), useful when someone reports "it doesn't work" ("holding the agent's own answer", "answer weather open-meteo 1 sources", "cutting the agent's own answer", "the avatar is reading the sourced answer", "wikipedia fallback", "no web answer", "giving up on the spoken answer", "dropped the agent's muted words").
- The microphone also hears the avatar. When the agent transcribes its own words as user speech (laptop or phone speakers), the page recognises them as its own (same or contained text within 20 s) and ignores them: no new search, no duplicate chat line. Words the agent says while muted are not shown in the chat either.
- Not searched (left to the avatar's own answer): greetings and short chat, camera questions ("qu'est-ce que tu vois ?"), sentences under 6 characters. "Explique-moi…", "Définis…", "Parle de…" count as questions (v5).
- **The conversation stays out of the search (v6).** Questions about the conversation or the avatar itself ("Où est-ce que tu m'emmènes ?", "Qu'est-ce que tu en penses ?", "Tu habites où ?", "Tu t'appelles comment ?", "Where are you taking me?", "What do you think?") are not searched: the page sends nothing and the agent answers naturally. Before v6 any question word ("où", "qu'est-ce que", "qui"…) started a search, and Wikipedia, which answers conversational phrases with film and song titles ("Viens je t'emmène", "Si tu penses bien", "Où je n'ai jamais habité"), made the avatar read such a title — or, with no web answer, left its own "je ne peux pas…" answer heard. That is what made the conversation feel broken around a search. English questions ("What is the capital of France?") are now recognised too. A question with a real topic ("Quelle est la météo à Nice ?", "Où est la tour Eiffel ?", "Combien coûte une Tesla Model 3 ?") is still researched exactly as before.
- If the backend is down, slow (>10 s even on a second try) or finds nothing, the avatar is unmuted and answers by itself as before. A pending answer is only dropped when the visitor's next question has been transcribed. The same transcription sent twice is searched once (10 s window). **End** releases the hold immediately.
- The Sources card sits top left under the status pill; while the chat box is open it is docked above the message field instead.
- How the facts delivery relies on LiveAvatar (sources): [session events](https://docs.liveavatar.com/docs/full-mode/events) — `avatar.interrupt` "Interrupts and stops any scheduled commands. Disrupts the entire sequence of queued calls.", `avatar.speak_response` / `avatar.speak_text` commands, `source_event_id` on `avatar.speak_started`, `avatar.speak_text_rejected`; [migration guide](https://docs.liveavatar.com/docs/interactive-avatar-migration-guide) — `speak_text` needs a session token from the backend, embed sessions get it refused, `speak_response` works on every session; [web SDK](https://github.com/heygen-com/liveavatar-web-sdk) (`interrupt()`, `message()`). The code that does this is `scripts/patch_research_v4.py` in the skill `liveavatar-office-deploy`.

### Search Worker (Cloudflare)

| Item | Value |
| --- | --- |
| Code | Manus skill `liveavatar-office-deploy` (`templates/worker/search/`); no secrets in the code |
| URL | `https://liveavatar-search.gilles-bonelli.workers.dev` (set as `RESEARCH_URL` in `v2/index.html`, `""` disables it) |
| Endpoints | `POST /research` `{"text", "history":[{"role","text"}]}` → `{ok, speak, intent, provider, sources:[{title,url,domain,date}]}` (`speak:null` = not a search question); `GET /health` → `{ok, version, tavily, brave, langs, origins}`; `GET /probe?q=…` only with `PROBE=1` (provider timings, used after a deploy) |
| Allowed origins | `https://ceofounder.github.io`, `https://www.ceofounder.github.io`, plus `EXTRA_ORIGINS` (currently `http://localhost:8765` for tests); other origins get 403 |
| Settings | Secrets (optional): `TAVILY_API_KEY`, `BRAVE_API_KEY`. Vars: `EXTRA_ORIGINS`, `SEARCH_LANGS` (french), `PROBE` (0; set 1 only while probing) |
| Deployed version | **1.0.0** (since 20 Dec 2026, 19:39 UTC). Versions 1.1.0 and **1.2.0** are written and tested (`templates/worker/search/worker.js`, `VERSION = "1.2.0"`, `scripts/worker_intent_test.mjs`) but **not deployed yet**: the deploy needs a Cloudflare API token with *Edit Cloudflare Workers* (`workers-scripts.edit`); the Cloudflare connection of the Manus task was read-only for Workers (HTTP 403 on upload). 1.1.0 adds "quel temps fait-il à Marseille ?" (city after a preposition) and relative days / weather follow-ups ("et demain à Lyon ?"); 1.2.0 stops the Worker from researching conversation: 1.0.0 answered "Qu'est-ce que tu en penses ?" with "D'après Wikipédia : Si tu penses bien est un film dramatique belgo-français…" (its only topic word was the question's own verb). Since v6 the page does not send such questions anyway, so the deployed 1.0.0 stays harmless for the page; 1.2.0 is the belt and braces for any other client |
| Protection | 30 requests per IP per 5 minutes (429 beyond); 10-minute answer cache per question; 4 s per provider, providers run in parallel |
| Cost | Cloudflare free plan is enough for this site |

Setup or recovery (about 5 minutes):

1. Cloudflare dashboard → Workers & Pages → `liveavatar-search` → Settings → Variables and secrets → Add secret `TAVILY_API_KEY` and/or `BRAVE_API_KEY` (free tiers: Tavily 1,000 searches/month, Brave 2,000/month). Optional but recommended: without them only the keyless sources are used.
2. Copy `worker.js` and `wrangler.toml` from the skill into a folder and run `npx wrangler deploy` (needs *Workers Scripts: Edit*), or deploy through the Cloudflare API.
3. Check `curl https://liveavatar-search.gilles-bonelli.workers.dev/health` shows `"ok":true` and which keys are set, then set `RESEARCH_URL` in `v2/index.html` to `/research` and publish.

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
| `scripts/vision_logic_test.py <url>` | vision session handling (server proxy, proxy error, personal key mode, 401), 13 checks |
| `scripts/sound_test.py <url> <desktop\|android\|iphone> [--camera]` | **Sound, end to end.** A fake microphone plays a spoken sentence; the AI must transcribe it word for word (mic path). The browser's audio output is recorded through a PulseAudio null sink; the avatar's voice must be recorded during the welcome and the answer (speaker path). Also checks the audio element, camera self-view, End and page errors. Run under `xvfb-run -a` |
| `scripts/research_logic_test.py <url>` | Research logic without a session (test hook `?researchtest`): mute-hold while searching, Sources card, "Recherche sur le web…" while waiting, answer kept after mic echo, `speak_text` watchdog, `speak_text_rejected` → `speak_response`, greeting/error/no-result do nothing, muted agent words not shown, general question held only with keys, mic echo of the avatar and of its researched answer ignored, no blinking card, End releases the hold, mic fragment of the answer being spoken ignored (card kept), short follow-up still researched, stray request does not wipe the sources, **v4:** the agent's own answer is cut and the facts are asked once it has ended, only the sourced `avatar.speak_started` unmutes and shows the answer, the agent's echo of the facts request is not searched (card kept), a no-answer side request keeps the sources, "Pas de réponse web" notice, Wikipedia fallback read with "D'après fr.wikipedia.org", no page errors; **v5:** Worker slower than the limit → "Recherche web indisponible" notice, Worker unreachable → Wikipedia fallback for "Explique-moi la blockchain", no Worker answer → DuckDuckGo Instant Answer for "Parle-moi de la Tesla Model 3", a Wikipedia page not about the topic rejected, a greeting with the card hidden gets no notice; **v5b:** Worker times out once → retried and the sourced answer read, no notice; **v6:** 20 conversational sentences ("Où est-ce que tu m'emmènes ?", "Qu'est-ce que tu en penses ?", "Tu habites où ?", "Where are you taking me?"…) are not researched and no request is sent, 16 real questions still are (weather, Macron, Bitcoin, Eiffel…), and "Où est-ce que la tour Eiffel se trouve ?" still gets the Tour Eiffel article; 17 groups, 50 checks. Timed steps run inside the page (Playwright calls add latency) |
| `scripts/worker_intent_test.mjs` (`node`, after copying `templates/` to a folder with `{"type":"module"}`) | Worker 1.2.0 intent: 22 chat sentences not searched (no topic left once the verbs are removed), 16 real questions searched, follow-ups ("Et à Lyon ?" keeps the topic; "Et toi ?" does not inherit it), 6 checks |
| `scripts/probe_worker.py <url> [question …]` | Asks a page served on `localhost:8765` its default desktop questions ("Explique-moi la blockchain", "Parle-moi de la Tesla Model 3", "C'est quoi le Bitcoin ?", "Combien coûte une Tesla Model 3 en France ?", "Quoi de neuf en IA ?", "Prix de l'immobilier à Nice", weather, Macron) against the **real** Worker, without a session (`?researchtest`): prints the card, the facts command and the `[research]` traces with the time each one took. Use it after any Worker or fallback change |
| `scripts/websearch_test.py <url> <desktop\|android\|iphone> [port]` | **Live web search, end to end.** Needs `FIXTURE=1 FIXTURE_DELAY=4500 node scripts/local_research_server.mjs 8771` (the delay lets the agent answer on its own first, as in reality) and a page built with `RESEARCH_URL=http://localhost:8771/research`, served on `localhost:8765` (the vision Worker allows that origin; another port gives a blind embed session without `speak_text`). A fake mic asks for the weather in Nice: the page must ask the server (with history), the agent's own answer must be cut, the avatar must then say the sourced answer (chat log + recorded voice), the Sources card must show the link; a typed "Qui est Emmanuel Macron ?" must go the same way; "Bonjour" must not be researched (v6: it is not sent to the server at all). Run under `xvfb-run -a`. With `LIVE=1` and no port it tests a published page against the real Worker instead (no fixture server; expects the spoken sourced answer) |

Previous full run (21 Dec 2026, 06:58–07:05 UTC, v5b page `7b87aec`):

- **Research logic** (`research_logic_test.py` on the published URL): 16 groups, 47/47 checks, including the new v5b check 16e (first Worker request aborted after the limit, retry answered, the avatar read the sourced answer with its source).
- **Live web search against the real Worker, on the published URL** (`LIVE=1 websearch_test.py`): 15/15 on laptop, Android and iPhone. Voice "Quelle est la météo à Nice aujourd'hui ?": the agent's own answer was cut and the avatar said "À Nice, il fait actuellement 6 °C (dégagé). Aujourd'hui, entre 6 et 13 °C, peu nuageux." with the Open-Meteo Sources card (voice answer recorded: speaker RMS 0.33 laptop, 0.36 Android, 0.37 iPhone; silence 0.00; 31–43 s after the question, iPhone fastest). Typed "Qui est Emmanuel Macron ?": the avatar read the Wikipedia intro with the Wikipedia link (RMS 0.34–0.36). "Bonjour" not searched, End clears the card, no page errors.
- **Why v5b.** The first live batch, on the v5 page `43ce2a4` the same morning, passed on laptop and Android but on the iPhone profile the Worker took more than 10 s for the weather question (`[research] failed AbortError`); the card correctly said "Recherche web indisponible", but a real answer was lost. v5b sends a timed-out or failed Worker request once more. The re-run above, iPhone included, passed without a retry being needed (the Worker answered within the limit), and check 16e proves the retry path.
- **Sound with mic, speaker and camera on the published URL** (`sound_test.py … --camera`): 10/10 on laptop, Android and iPhone — the fake microphone's sentence is transcribed word for word, the avatar's welcome and answer are recorded through the PulseAudio sink (welcome RMS 0.33 laptop, 0.32 Android, 0.35 iPhone; answer 0.34, 0.33, 0.33; silence 0.00), camera self-view, End, no page errors.
- Before publishing, on the local copy of the page: research logic 47/47, fixture web search 17/17 on laptop, Android and iPhone.

**Last full run (21 Dec 2026, 08:13–08:22 UTC, published v2 page commit `832186c`, research v6).**
- **Diagnosis (measured 07:26–07:30 UTC on the published v5b page and the deployed Worker 1.0.0, `scripts/probe_worker.py`).** The visitor's complaint: the avatar first said it could not search, then, once the conversation had moved on, "where are you taking me" produced a search result. Causes, all reproduced: (1) the live Worker 1.0.0 treated "Qu'est-ce que tu en penses ?" as a fact question and the page read "Si tu penses bien est un film dramatique belgo-français…"; (2) the page researched any sentence with a question word, and its Wikipedia fallback answered "Tu habites où ?" with "Où je n'ai jamais habité (film italien, 2017)" and "Où est-ce que tu m'emmènes ?" with "Pas de réponse web", so the agent's own "je ne peux pas…" answer was heard; (3) the topic-title rule counted the question's own verb ("penses", "habites", "emmènes") as the topic; (4) English questions never matched (the question mark is stripped before matching). The conversation thus turned chat into half-answers from a web search that was not asked for — and the searches the visitor did ask for were not cleanly separated from it.
- **Fix (v6, page).** A question is researched only if, after removing the question words, its own verbs and the interaction words, a topic word or a number remains; otherwise nothing is sent (no Worker request) and the agent answers. Fallbacks search the topic words only. 20 chat sentences rejected, 16 real questions still researched (classifier run), 17 groups / 50 checks research logic, fixture web search 17/17 on laptop, Android and iPhone, real-Worker probes: chat questions get no card and no request, "Où est-ce que la tour Eiffel se trouve ?" reads the Tour Eiffel article.
- **Fix (Worker 1.2.0, prepared).** The Worker applies the same topic test server-side ("chat" instead of a film title) and "Et toi ?" no longer inherits the previous topic. It needs a Cloudflare API token with *Edit Cloudflare Workers* to deploy; the page does not depend on it since v6.
- **Live run on the published v6 page** (`research_logic_test.py` and `LIVE=1 websearch_test.py` on the published URL): research logic 17 groups, 50/50 checks. Live web search against the real Worker, 16/16 on laptop, Android and iPhone: voice "Quelle est la météo à Nice aujourd'hui ?" — the avatar said "À Nice, il fait actuellement 7 °C (dégagé). Aujourd'hui, entre 6 et 13 °C, peu nuageux." with the Open-Meteo Sources card (voice recorded: speaker RMS 0.34–0.42, silence 0.00); typed "Qui est Emmanuel Macron ?" — the Wikipedia intro read with the Wikipedia link. "Bonjour" not sent. End clears the card, no page errors.
- **Sound with mic, speaker and camera on the published URL** (`sound_test.py … --camera`): 10/10 on laptop, Android and iPhone (welcome RMS 0.34, 0.32, 0.36; answer 0.36, 0.34, 0.34; silence 0.00), camera self-view, End, no page errors.
- **The reported conversation on the published URL** (`probe_worker.py`): "Où est-ce que tu m'emmènes ?", "Qu'est-ce que tu en penses ?", "Tu habites où ?" and "Where are you taking me?" — no request, no Sources card, no speech override: the avatar answers them itself, as a conversation. Before publishing, on the local copy: research logic 50/50, fixture web search 17/17 on laptop, Android and iPhone, classifier 24/24 chat + 16/16 real, `worker_intent_test.mjs` 6/6.

## Maintenance: the Manus skill

The page is generated and maintained with the Manus skill **`liveavatar-office-deploy`** (Manus skills folder `/home/ubuntu/skills/liveavatar-office-deploy/`). It is the source of truth for the code and the process.

| Skill resource | Purpose |
| --- | --- |
| `SKILL.md` | Workflow, rules and the pre-publish checklist |
| `templates/v2.html` | Master copy of `v2/index.html` (same code, `VISION_PROXY` empty for new sites) |
| `templates/index.html` | Master copy of `v1/index.html` |
| `templates/worker/` | Cloudflare Worker source (`worker.js`, `wrangler.toml`) |
| `templates/worker/search/` | Live web-search Worker source (`worker.js`, `wrangler.toml`) |
| `templates/README.md` | Generic version of this README, used for new deployments |
| `scripts/new_page.py` | Builds a site folder from an embed ID (`--v2` for version 2) |
| `scripts/patch_research.py` | Adds live web search to a v2 page (`RESEARCH_URL`, Sources card, `avatar.speak_text` path) |
| `scripts/patch_research_v3.py` | v3 mute-hold on an existing v2 page: agent audio muted while a likely-answered question is researched, one `avatar.interrupt` + `avatar.speak_response` ("Lis à voix haute, mot pour mot") when the facts arrive, non-blinking card that stays while the avatar speaks, accent-folded intent matching, short mic fragments of the avatar's own words ignored, card shown by a request only hidden by that request, `forgetKeys` test hook (reproduces `templates/v2.html` from `499df20` byte for byte apart from the two Worker URLs) |
| `scripts/patch_research_v4.py` | v4 reliable facts delivery on a v3 page: cuts the agent's own answer (and re-cuts it, max 5) while the web answer waits, asks `speak_response` only when the agent is quiet, re-asks every 3.8 s (3 tries) then `speak_text`, unmutes and shows the answer only on the sourced `avatar.speak_started`, ignores LiveAvatar's echo of the facts request, "Pas de réponse web" notice, French Wikipedia fallback for fact questions (idempotent; `sendCmd` returns the `event_id`; reproduces the published `8ea029e` page byte for byte apart from the two Worker URLs) |
| `scripts/patch_research_v5.py` | v5 desktop fix ("On desktop, the search doesn't work"): Worker timeout 6 s → 10 s, French Wikipedia + DuckDuckGo Instant Answer fallbacks with a topic-title rule, "Recherche web indisponible" notice, "explique-moi" counted as a question, no notice for greetings, `askMs` test hook, `sources shown` trace (idempotent; also adds the v4 notice guard missing from a v4 template) |
| `scripts/patch_research_v5b.py` | v5b: one retry of the Worker request on timeout, network, 5xx or unreadable response (`workerAsk`), pending card 22 s (idempotent) |
| `scripts/patch_research_v6.py` | v6 "the conversation breaks down with the search": question verbs and interaction words are not topic words, no topic word and no number means not researched (no request), English question words, fallbacks search the topic words only, `searchable` test hook (idempotent, entry by entry; reproduces `templates/v2.html` from `patch_research_v5b.py` output) |
| `scripts/patch_worker_v120.py` | Worker 1.2.0 from 1.1.0: topic test with 5-letter verb stems, `why: "chat"`, "Et toi ?" does not inherit the previous topic, `export const __test` (prepared, not deployed) |
| `scripts/worker_intent_test.mjs` | Node test of Worker 1.2.0 (`decide`, `topicLeft`), 6 checks |
| `scripts/patch_research_v2.py` | Hardening pass on the web search of an existing page: "Recherche sur le web…" state, no drop on mic echo, 2.5 s `speak_response` watchdog, `[research]` console traces, `?researchtest` hook (the mic-echo-of-avatar guard is in `scripts/patch_echo_guard.py`) |
| `scripts/local_research_server.mjs` | Runs the search Worker locally (`FIXTURE=1` for deterministic answers) |
| `scripts/*_test.py` | The tests above |
| `references/implementation-notes.md` | API flow, chroma-key maths, deploy notes |
| `references/troubleshooting.md` | Every bug met and its fix, including the phones table (M1–M12) |

**Rules (keep these in sync):**

1. **Change the page in the skill first.** Edit `templates/v2.html`, build with `new_page.py`, test, publish, then copy the published file back into the skill if anything was changed in place.
2. **Keep this README in sync with every visible change** (layout, controls, messages, phone behaviour) and with the Versions and Deployment record tables. Mirror the same change in the skill's `templates/README.md`.
3. **Record every bug and fix** in `references/troubleshooting.md` (status *Fixed* / *Avoided*) and add the rule to `SKILL.md` if it can prevent the next one.
4. **Never put keys in the page, the Worker code or this repository.** The Worker holds the LiveAvatar key as an encrypted secret.
5. **Run all tests** (Testing section) before publishing, then verify the live file hash after publishing.

## Customising

- **Embed ID / language:** edit `EMBED_ID` and `LANGUAGE` at the top of the script in `index.html` (and `v2/index.html`), or pass them to `new_page.py`.
- **Avatar / voice agent used for vision sessions:** `AVATAR_ID` and `VOICE_AGENT_ID` in `v2/index.html` (both taken from the embed configuration).
- **Background:** replace `background.jpg` with any 16:9 image (around 1920×1080).
- **Key strength:** tweak `KEY_FROM` (lower = stricter, removes more) and `KEY_RANGE` (softness) in the script.
- **Phone tuning:** touch-device key width and fps cap `CAMERA_FPS` in the script; phone layout in the `@media (max-width: 900px) and (orientation: portrait)` CSS block; portrait self-view in `.pip`.
- **Web search:** `RESEARCH_URL` in `v2/index.html` (`""` turns the feature off; the avatar then answers alone). Edit the search logic, providers and wording in the skill `templates/worker/search/worker.js`.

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
| `23ca1a4` | README rewritten: phones and laptops, testing, maintenance and this skill's resources, deployment record |
| `b203767` | v2: header comment pointing to the skill (no behaviour change) |
| `3224575` | v2: live web search through the `liveavatar-search` Worker, avatar reads the sourced answer (`avatar.speak_text`), Sources card |
| `c0c3a84` | v2: web search fix: pending answer no longer dropped by mic echo (`user.speak_started`), "Recherche sur le web…" state, 2.5 s `speak_response` watchdog, `[research]` console traces |
| `28d8a37` | v2: the agent's transcription of the avatar's own voice is ignored (no duplicate search, no duplicate chat line) |
| `499df20` | v2: the researched answer and the avatar's live captions are also recognised as the avatar's own voice (mic echo while it is still speaking) |
| `37e5dce` | README: web search fixes, mic echo guard, live test results |
| `09b0cb0` | README: full specification (components, session lifecycle, UI, configuration, research contract, privacy, devices, limits) |
| `d630645` | v2: web search v3 (mute the agent while searching, read the facts word for word, no flashing card) |
| `55fc6b3` | v2: the Sources card stays visible while the avatar speaks (hidden 25 s after its last words) |
| `0f8e3c2` | v2: short mic fragments of the avatar's own words are ignored; a request that showed no card no longer hides the Sources card |
| `19b3df1` | README: specification for v2 `0f8e3c2`, test results |
| `5919ad3` | README: search Worker 1.0.0 deployed, 1.1.0 prepared (deploy pending a Cloudflare token) |
| `8ea029e` | v2 research v4: reliable sourced answer (cut the agent's own answer, re-ask, Wikipedia fallback, no-answer notice) |
| `43ce2a4` | v2 research v5: desktop search fix (10 s Worker timeout, Wikipedia + DuckDuckGo fallbacks, "Recherche web indisponible" notice) |
| `7b87aec` | v2 research v5b: a timed-out or failed Worker request is retried once (from the iPhone live run) |
| `832186c` | v2 research v6: conversation-safe search (conversation questions such as "Où est-ce que tu m'emmènes ?" not searched at all, topic-only fallbacks) |

## Updating this repository

The Manus GitHub connection is **read-only** for this repository (`git push` returns 403 "Resource not accessible by integration" even when the API reports push permission). Publish in one of these ways:

1. **GitHub upload form** (what was used): `https://github.com/CEOFOUNDER/liveavatar-office/upload/main` for `README.md`, `…/upload/main/v2` for `v2/index.html`; keep "Commit directly to the main branch".
2. **Fine-grained personal access token** with *Contents: Read and write* on this repository (use it for `git push`, never commit it, delete it afterwards).

After publishing, check `gh api repos/CEOFOUNDER/liveavatar-office/pages/builds/latest --jq .status` is `built` and that the live file matches the uploaded one with `curl -s "…/v2/?cb=N" | git hash-object --stdin` compared to `git hash-object v2/index.html` (a plain `sha1sum` never matches, GitHub stores Git blob hashes; `gh api …/contents/v2/index.html` may answer 404 although `gh api …/commits/main` shows the commit, so read the blob from `git/trees/HEAD?recursive=1`). Do not drive a personal Chrome via remote debugging beyond GitHub's own upload form: Chrome then shows the infobar "Manus AI Operator started debugging this browser".
