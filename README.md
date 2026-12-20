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

## Versions

| Version | URL | Features |
| --- | --- | --- |
| v1 | https://ceofounder.github.io/liveavatar-office/ | Voice chat, typed chat, captions, mute, End |
| v2 | https://ceofounder.github.io/liveavatar-office/v2/ | v1 plus microphone on/off, camera on/off with self-view, screen share on/off, a chat / voice switch that opens or closes the chat dialogue box, and avatar vision (the avatar can see your camera or screen) |

## Camera vision in v2

The avatar can only see your camera or screen share when the session is created with `vision: true`. The public embed (`/v1/sessions/embed/token`) does **not** allow that: it silently ignores any camera track, which is why the avatar used to say "I can't access your camera".

v2 therefore offers a **Camera vision** section on the start screen (open by default and highlighted while no key is set):

1. Paste your LiveAvatar API key (app.liveavatar.com → Developers) and press **Save key**. The page checks the key immediately with LiveAvatar and shows **Vision ready** or the exact reason it was rejected. The key is stored only in this browser (`localStorage`), never on the page or in GitHub, and is sent only to `api.liveavatar.com`.
2. With a key present, v2 creates its own FULL session with `vision: true` (`POST /v1/sessions/token` with `X-API-KEY`), using the same avatar (`ac68b98f-…`) and stored voice agent (`2b244910-…`) as the embed. Each time the avatar answers, it receives the newest camera or screen frame with your message. If the camera and a screen share are both on, it looks at the screen share.
3. Without a key (or if the key is rejected) v2 falls back to the normal embed session and tells you that the avatar cannot see your camera.

While you are talking, a badge under the status pill says whether the AI can see you: "AI sees your camera", "AI sees your screen", "Vision on: switch the camera on…", or red "AI cannot see you (no API key: embed mode)".

**Gotcha:** `POST /v1/sessions/token` answers with `code: 100` on success (the embed endpoint uses `1000`). An early version checked for `1000`, treated valid keys as failures and silently fell back to the embed session, so the avatar could not see the camera even with a key saved. The page now trusts `data.session_token` and never checks the code.

To remove the key from a browser, open the section again and press **Remove key**.

## Customising

- **Embed ID / language:** edit `EMBED_ID` and `LANGUAGE` at the top of the script in `index.html` (and `v2/index.html`).
- **Avatar / voice agent used for vision sessions:** `AVATAR_ID` and `VOICE_AGENT_ID` in `v2/index.html` (both taken from the embed configuration).
- **Background:** replace `background.jpg` with any 16:9 image (around 1920×1080).
- **Key strength:** tweak `KEY_FROM` (lower = stricter, removes more) and `KEY_RANGE` (softness) in the script.

## Hosting

Served directly by GitHub Pages from the `main` branch. Open a version's URL and press **Start talking**.

## Updating this repository

Push with `gh` (write-enabled GitHub connector or a fine-grained token with *Contents: Read and write* on this repository). Do not drive a personal Chrome via remote debugging to upload files: Chrome then shows the infobar "Manus AI Operator started debugging this browser".
