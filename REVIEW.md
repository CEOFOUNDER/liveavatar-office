# AI Coach Entretien Cadre — quality review (2 January 2027)

Scope: live tests on the published page https://ceofounder.github.io/liveavatar-office/fr/ with the production Worker `frcoach-api` (bundle `frcoach-api.js` SHA-256 `84cb2fe9…c946`, commit `bd57401`) and the trial account `gilles.bonelli@gmail.com`. Full detail in `docs/AI-COACH-SPEC.md` (sections 12F, 12G and 7G).

## Verdict

| Area | Verdict | Evidence |
|---|---|---|
| Microphone heard by the avatar | **OK** | Nine interviews of the 07:21–07:48 UTC campaign plus later live runs: the recruiter acknowledged every answer, asked follow-ups and closed with a conclusion; outbound audio recorded in the harness (`sender`). |
| Interview discussion, context-dependent | **OK** | One interview per job type (DAF, DG, commercial EN, DRH with job description, transformation with company URL, DSI/CTO DE, operations ES, industrial FR, other executive role); questions follow role, seniority, company type and language; per-session language lock (context v1.6) keeps ES/DE in their language. |
| Short e-mail report — content | **OK** | French, exactly five priorities, consistent with the transcript (1,127–1,415 characters in the 07:21 campaign; 1,288 in the 10:18 UTC live run). |
| Short e-mail report — delivery | **OK** | Resend domain `seethenextmove.ai` verified; every live run since 10:09 UTC `sent=true` with webhook `email.delivered` (e.g. `01a2d5e9-5712-7976-929d-c2968b554d0f`). |
| E-mail signature | **OK after fix** | Thin rule, then « AI Coach Entretien Cadre » (bold) / « Entraînement d'entretien pour cadres »; bold headings on their own line. Signature is now a backend variable (`REPORT_SIGNATURE_TITLE` / `REPORT_SIGNATURE_SUBTITLE`), agreed wording as default (L37). |
| Video playback smoothness | **OK after fix** | Before: WebRTC stream perfect (0 loss, 0 freezes) but main thread blocked 117 s / 122 s (1,889 long tasks, max 1.16 s) by a 60 Hz WebGL loop on a canvas up to 3840×2160. After (`fe10bcf`): frame-synced drawing, canvas ≤ 1920×1080 → 7 long tasks (0.6 s, max 209 ms), rAF 50/s, 2 of 2,899 composited frames dropped; e-mail end-to-end re-run OK (`01a2d604…87d0`, delivered) — spec 12H, L38–L39. |
| E-mail ending coherence | **OK after fix** | Quoted old text (pre-09:34 e-mail) had a privacy contradiction, "sur demande auprès de Gilles Bonelli : LinkedIn", the personal FCCA signature and a generic closing sentence. Current: privacy line with referent, link text « page d'achat du rapport détaillé (83,30 €) » to the prepared report kept 24 h, agreed signature, concrete closing tied to the main axis; delivered (`01a2d614…68f5`) — spec 12I, L40. |
| Detailed report (€83.30) | **OK** | Written when the e-mail is sent (2,927 characters, 5 axes), kept 24 h in `detailed_reports`, token valid, `/api/fr/detail` and `fr/detail.html?t=…` answer 200; deleted automatically after expiry. Payment online still to build. |
| Duration choice (7G) | **OK** | Default trial 2 min; 15/30/60 min only with enough balance; otherwise the pricing proposal (Membre 200 min/mois, 149 €/mois, sans engagement, annulable à tout moment); 15-minute session counted 15:00 → 14:41 then refunded. |
| Countdown | **OK** | Follows the granted session (2:00 trial or chosen duration), stops with the session. |
| Balance and admin | **OK** | Account deletion removes minutes; next visit recreates 3 min (2 free); only `gilles.bonelli@seethenextmove.com` (1,780 min) remains in production. |
| GitHub-only publishing | **OK** | Page, Worker source and verified bundle `backend/worker/dist/` in `CEOFOUNDER/liveavatar-office`; Pages builds checked by `tools/docs_sync.py`; the Worker is deployed from the GitHub bundle after its SHA-256 check. Workers Builds still to be connected by the owner (section 14). |

## Test caps

During the campaigns the caps were raised temporarily: `FR_DEMO_DAILY_CAP` 300, `FR_REPORT_PER_IP` 60, `FR_SESSION_PER_IP` 30 (lesson L36). Production values restored at 10:22 UTC: `FR_DEMO_DAILY_CAP` 50, per-IP defaults 10 sessions / 10 reports / 30 detail reads per day (raise them again only for test campaigns).

## Ready for human testing

Yes: the full flow (collect → page 2 → 2-minute trial → automatic close → e-mailed top-5 report with the agreed signature → €83.30 detailed report kept 24 h) passes live, and the report e-mail is delivered to gilles.bonelli@gmail.com. Gilles validates this first test, then the nine-role campaign is re-run end to end.

Second campaign of 2 January (10:33–10:50 UTC): `FR_DEMO_DAILY_CAP` 300, `FR_REPORT_PER_IP` 40, `FR_SESSION_PER_IP` 40; production values (50 / 10 / 10) restored at 10:50 UTC.

Third test round of 2 January (10:59–11:07 UTC): `FR_DEMO_DAILY_CAP` 300, `FR_REPORT_PER_IP` 40, `FR_SESSION_PER_IP` 40; production values restored at 11:07 UTC.

Human test 11:19 UTC: blocked by the global daily demo cap (62 sessions from the day's tests > 50); account created correctly; counter reset, session mint verified (spec 12J, L41).
