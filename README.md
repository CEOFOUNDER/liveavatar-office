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
| `v2/index.html` | Version 2 page: adds camera on/off, screen share and a chat dialogue switch |
| `background.jpg` | Office backdrop (16:9, fills the video frame; shared by both versions) |

## Versions

| Version | URL | Features |
| --- | --- | --- |
| v1 | https://ceofounder.github.io/liveavatar-office/ | Voice chat, typed chat, captions, mute, End |
| v2 | https://ceofounder.github.io/liveavatar-office/v2/ | v1 plus microphone on/off, camera on/off with self-view, screen share on/off, and a chat / voice switch that opens or closes the chat dialogue box |

## Customising

- **Embed ID / language:** edit `EMBED_ID` and `LANGUAGE` at the top of the script in `index.html` (and `v2/index.html`).
- **Background:** replace `background.jpg` with any 16:9 image (around 1920×1080).
- **Key strength:** tweak `KEY_FROM` (lower = stricter, removes more) and `KEY_RANGE` (softness) in the script.

## Hosting

Served directly by GitHub Pages from the `main` branch. Open a version's URL and press **Start talking**.
