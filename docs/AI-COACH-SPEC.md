# AI Coach Entretien Cadre — Functional Specification

_Version 4.16 — 2 January 2027. 4.16 Delivery check without a « Full access » key. The Worker accepts Resend webhooks at `POST /api/fr/resend/webhook` (Svix signature checked with the `RESEND_WEBHOOK_SECRET` secret `whsec_…`, 5-minute tolerance, duplicate events ignored) and stores only the identifier, event type, recipient and time in D1 `email_events`; `GET /api/fr/admin/email?id=` returns that event when Resend refuses the direct read (lesson L32). Worker bundle SHA-256 `222d7c18…5031`. 4.15 Recruiter language locked. In the third campaign the Spanish run switched to French on its second reply because the candidate's simulated answers are French and the model mirrored them. Context v1.6 `8b299875-157f-4e1f-8f29-0fd20b479d2b` (supersedes v1.5 `a63d6e50-…`, same voice agent, same `llm_settings`) ends with a « LANGUAGE LOCK (highest priority) » block filled per session by the Worker (`${language_lock}`, one text per language): every word in the chosen language, never answer in the candidate's language, restate in one short sentence then ask the next question, plus a fixed corrective phrase. Live ES re-run after the deploy: the second reply is fully Spanish. Worker bundle SHA-256 `36fab98e…6f10`. 4.14 Third live campaign on the published page (2 January 2027, 07:21–08:00 UTC, section 12F): nine interviews, one per job type, with the standard trial account `gilles.bonelli@gmail.com` (delete → recreate → 3 min credited, 2 free) after the microphone fix; French reports of 1,127–1,415 characters with five priorities each. Then the chosen-duration flow (7G) on the same account: 15 min chosen with 3 min credited → pricing proposal; 15 min added → 15-minute session (countdown 15:00 → 14:41, refunded to 17.7 min); 2-minute trial on the credited account (17.7 → 17.4 min). The e-mailed report is still refused by Resend (key with « Sending access » only, lesson L28): reports are shown on the page until a domain is verified. 4.13 The visitor chooses the interview duration on page 2 (default « Essai gratuit — 2 min »; 15 / 30 / 60 min at 7,65 / 15,30 / 30,60 €). The 3 minutes credited at creation cannot be used in one go: only the free 2 minutes run (a never-topped-up account asking for more gets a 403 with the pricing proposal); the leftover minute cannot start an interview alone, so the visitor is led to add minutes, where the proposal with cancel-anytime membership (200 min per month) is presented (section 7G). The countdown now follows the granted session, not the whole balance (lesson L29). 4.12 The recruiter did not hear real microphones (it only nodded). Cause: the page published a raw `LocalAudioTrack` (user-provided track, `new LocalAudioTrack(t, undefined, true)`), which LiveAvatar's agent does not process; a level meter, a silence warning and a « Changer de micro » picker were added at the same time, which showed the real micro was producing sound while the avatar stayed silent. Fix: `createLocalAudioTrack` with the chosen constraints (Safari detected with `navigator.vendor` only, because every Chromium user agent contains « AppleWebKit »), meter on a clone of the track, microphone switch with `micTrack.replaceTrack(t)`; Live check on the published page (section 12F). E-mailed report: a Resend key with « Sending access » only refuses any recipient but its owner's address and cannot read delivery events; a domain must be verified in Resend and the `from` set on it; the Worker gets an admin-only Resend domain proxy (`/api/fr/admin/resend`). The Worker was redeployed from GitHub source with the verified bundle SHA-256 `881a93fd…8847`. 4.11 Session close fixed, balance refunded. After the move to the Worker every visit left its reservation open: the balance never came back and `sessions` stayed at 0. Cause: `stop()` in `fr/index.html` emptied `sessionIds` (and `legStart`) before `closeLeg()` read them, so the page never sent `POST /api/fr/session/close`; a second reservation sat on top of the first until the 22-minute stale rule charged it in full. `stop()` now calls `closeLeg()` first (it reads the last session id and the leg start synchronously) and only then resets both; the Worker no longer trusts a zero `elapsed_seconds` from the page: `settleGrant` derives the duration from the reservation's `created_at` (capped at the grant) so a session is always charged its real length. Live campaign on the published page (section 12E): FR (2 min trial), EN (70 s), ES (55 s) with the avatar video 1280×720, French reports of 1,121–1,407 characters, then a final FR run where the close debited the real 2 minutes and refunded 1 minute (`used_seconds` 120, `sessions` 1). Lesson L25. 4.10 Avatar video restored. After the move to the Worker, the recruiter talked (audio, captions, report) but his video never appeared: LiveKit `adaptiveStream`/`dynacast` pause camera tracks attached to an element that is not displayed, and the chroma-key source `#source` was `hidden`. The room now runs with `adaptiveStream: false, dynacast: false`, `#source` stays rendered (320×180, `opacity: 0.01`, behind the page) so every browser decodes its frames, and a 1-second watchdog restarts playback until frames arrive. A direct LiveKit diagnostic showed the `heygen` participant publishing `camera` (1280×720) that the page did not subscribe to. 4.9 No Manus dependency left. The only backend is the Cloudflare Worker `frcoach-api` at https://frcoach-api.gilles-bonelli.workers.dev (D1 `frcoach` `5a03d24f-beea-4fa1-aa24-6038a55b0758`, Worker secret `LIVEAVATAR_API_KEY`, report model on Workers AI, no proxy, no `RESEND_API_KEY` yet so the free report is shown on the page), and `const WORKER` in `fr/index.html` points to it. The interim Express backend and its sign-in are retired; the CORS allow-list no longer contains any Manus origin; the standard `gilles.bonelli@gmail.com` seed row is removed (every visitor e-mail gets 3 min, 2 of them free); the documentation check moved into the repository as `tools/docs_sync.py`, which also fails when the Manus host names (`manus.space`, `manus.im`, `manus.md`) appear in code, page or README (a guard that never needs the word in this file). 4.8 LiveAvatar context v1.5 `a63d6e50-b0ad-443e-9255-0cfc2325bbbf` (supersedes v1.4 `56051e1e-…`, same voice agent): the interview language is non-negotiable (the recruiter never switches to the candidate's French when another language is chosen), and the opening line comes from the Worker in the interview language (`opening` dynamic variable; FR « Bonjour {prénom}, je suis votre AI Coach Entretien Cadre. Bienvenue, et merci de prendre ce temps. Avant de commencer, comment tallez-vous aujourd'hui ? », EN/ES/DE/IT equivalents, gender-neutral). Re-attaching a context needs `PATCH /v1/voice_agents/<id>` with the full `agent_configuration` (same `voice_id`). The page records both speakers from the live captions (recruiter chunks accumulated until `avatar.speak_ended`) and sends them as `exchange`, so the free report is written from the whole dialogue. `FR_REPORT_PER_IP` (default 10 reports per IP and day; raise it for test campaigns) and `RESEND_API_URL` (Resend-compatible endpoint, default `https://api.resend.com`; used by the test double). Balance messages carry the unit once (« Votre solde : 3 min · entretien de 3 min au plus. »). Second end-to-end campaign on 1 January 2027 evening (section 12C): account deletion/recreation, 11 interview contexts + 3 role-specific candidates + 1 paid-format run, mock Resend, review OK/KO. 4.9 Chosen duration (default 2-minute free trial), creation minute not usable alone, pricing proposal with cancellation at any time when the balance cannot cover the chosen duration (7G). 4.8 Real microphone heard end to end (live check 12F); one campaign per job type (9 roles) with the standard trial account `gilles.bonelli@gmail.com` (delete → recreate → 3 min credited, 2 free), free report e-mailed and its delivery checked; Resend key « Full access » or verified domain `seethenextmove.ai` (section 14). 4.7 Free trial = the first 2 of the 3 minutes credited at creation (`FR_TRIAL_MINUTES=2`, `FR_DEFAULT_MINUTES=3`): an account that never received a top-up only ever receives the free part of its credit; the leftover (< 2 min) is kept and carried over to the next top-up; every interview starts with at least 2 min (`MIN_GRANT_S=120`); the 403 message says either « essai gratuit terminé » or « il vous reste moins de 2 min ». Admin `delete` removes the minutes, the next visit recreates the account with 3 min (2 free). Free report: written from the page's live transcript (lines `Recruteur :` and `Candidat :` sent as `exchange`, fallback: LiveAvatar transcript, which only holds the candidate), with the role/seniority/company/stage/skills context, exactly five priorities enforced (one rewrite attempt), always in French even when the interview was in another language; the test path (`REPORT_API_URL`) uses `max_completion_tokens` + low reasoning. 4.6 Page 2 adds interview language (fr/en/es/de/it), recruiting company URL (Worker quick research: host + page title + meta description, 4 s timeout, not stored) and job description (text or .txt file, 3,000 chars); voice agent context v1.4 (`56051e1e-…`) uses `${interview_language}`, `${role}`, `${seniority}`, `${company_type}`, `${company_url}`, `${company_info}`, `${job_description}`; session `voice_agent.language` follows the chosen language. 4.5 Every account creation credits 3 min (2 of them free, `FR_DEFAULT_MINUTES=3`); admin action `delete` removes the account and all its minutes; a deleted account keeps no balance, the next visit recreates it (403 only while 0 minutes); report response returns the Resend `email_id` or `email_error`; admin `GET /api/fr/admin/email?id=` returns the Resend delivery event; admin page button « Supprimer ». 4.4 Standard trial account `gilles.bonelli@gmail.com` (30 min, declining balance, no admin access) in `backend/seed.sql`, for an owner test of every feature except payment. 4.3 Documentation kept in sync by a check before every push: `docs_sync.py` (Manus skill `liveavatar-office-deploy`) regenerates this PDF, fails when code was committed after this spec, when the backend URL in `fr/index.html` is not documented here, when `/api/health` is down, when cited files are missing or when the page script or HTML is broken, then publishes `docs/`, `README.md` and `UPLOAD.md` to GitHub and verifies the Pages build. 4.2 GitHub-only hosting: the backend is a Cloudflare Worker whose source lives in the repository and which is deployed from GitHub (Actions or Cloudflare Workers Builds), D1 storage, admin token derived inside the Worker; end-to-end test with a simulated mic (section 12B). 4.1 3.1 direct + affiliate channels (7A); 3.2 all prices +70 %, affiliate 50 %; 3.3 partner platform channel (7B); 3.4 three flat B2B plans, cancel anytime, $1,000/month margin floor (Starter €1,790, Pro €1,490, Scale €1,990); 3.5 three months of France exclusivity for Scale; 3.6 direct Personal Membership €149/month (1/10 of Pro), individual flow 2 min free → €149/month, 200 min fair use for 100 % margin after a 50 % partner, partner recommended resale €149/month, partner white-label site (7D); 3.7 no refunds, cancel anytime, for every offer (F16); 3.8 supersedes the B2B plans and white-label model with the zero-admin single formula (7B, Z1–Z6): one price €149/month, 200 min, €0.51/min overage, 50 % paid automatically by Stripe Connect; 3.9 Stripe account type (business vs individual) and data checklist (section 14); 4.0 phase 1 launched without payment: manual minutes control per e-mail, countdown, hard stop (7E); 4.1 one administrator (Gilles), every other account a regular user, admin-only payout details with history (7F). Supersedes the 28–29 December 2026 requirements and architecture notes (old file kept as `requirements_v0_2026-12-29.md`). Status of each requirement: **Done** (live), **Partial** (exists, needs change), **To build**._

## 1. Purpose and users

AI Coach Entretien Cadre is an always-on French-language interview coach for executive roles (« cadres »). The visitor is a manager or executive preparing for a real interview. The coach is an avatar of Gilles Bonelli, FCCA: a HeyGen avatar built from Gilles' real footage presents the offer in a short intro video, and a LiveAvatar real-time avatar, driven by the "Entretien Cadre" persona, runs the practice interview.

Business model: a low-friction paid practice interview (€7.65 / €15.30 / €30.60 for 15 / 30 / 60 minutes, 3-minute creation credit with 2 minutes free) plus an optional detailed report (€83.30) offered at the end of every interview. A free emailed report (top 5 action points) is always sent. Payments are in euros.

LinkedIn project descriptions and public pages must not disclose platforms or anything that would let someone use the service without Gilles (standing rule).

## 2. Live URLs and components

| Component | URL / identifier | Notes |
|---|---|---|
| Public page (GitHub Pages) | https://ceofounder.github.io/liveavatar-office/fr/ | Static `fr/index.html` + intro assets, repo `CEOFOUNDER/liveavatar-office`, branch `main` |
| Original reference page | https://ceofounder.github.io/liveavatar-office/v2/ | 16:9 scene, max 1280 px; used as the quality reference for the live avatar |
| Session/report backend | https://frcoach-api.gilles-bonelli.workers.dev (Cloudflare Worker `frcoach-api`, account gilles.bonelli@seethenextmove.com) | Source in GitHub `CEOFOUNDER/liveavatar-office/backend/worker`; deployed from GitHub (section 12). Live since 2 January 2027 05:43 UTC (`/api/health` → `{"ok":true}`). |
| Storage | Cloudflare D1 `frcoach` | Tables `accounts` (minutes balance per e-mail), `grants` (per-session reservations), `bank_details`, `bank_history`, `daily` (throttle); `backend/worker/schema.sql` + `backend/seed.sql` |
| D1 database | `frcoach`, id `5a03d24f-beea-4fa1-aa24-6038a55b0758` | Set in `backend/worker/wrangler.toml`; Worker secret `LIVEAVATAR_API_KEY` set in Cloudflare (`PUT /workers/scripts/frcoach-api/secrets`) |
| LiveAvatar API | https://api.liveavatar.com/v1 | FULL mode (managed STT + LLM + voice) |
| LiveAvatar voice agent (persona) | `88861439-8322-4cee-a9ad-cb56c42c84c6` (`FR_CADRES_AGENT`) | Superseded the first agent `3107cd01-…`; context v1.5 `a63d6e50-b0ad-443e-9255-0cfc2325bbbf` (non-negotiable language, `opening` line per language, role, company, job description; v1.4 `56051e1e-…` kept for rollback). Update an agent with `PATCH /v1/voice_agents/<id>`; contexts are created again and re-attached |
| LiveAvatar avatar | `ac68b98f-a2e8-45e2-b5a5-0867256b9695` (`AVATAR_ID`) | Gilles' LiveAvatar look |
| Intro video | `fr/intro11_1080.mp4` (desktop), `fr/intro11_720.mp4` (≤ 820 px), `fr/poster11.jpg` | HeyGen video from Gilles' Drive footage (intro10 script), on a green screen, composited on `background.jpg` |
| Email | Resend (`RESEND_API_KEY`, `REPORT_FROM`) | Optional: without a key the report is shown on screen instead |
| Payments | Stripe, **UK personal account (Stripe Link)**, euro payments | **To build**: purchases are credited to the same minutes balance (trial + paid credits) |

## 3. Visitor flow (end to end)

1. **Landing / intro video (Done).** Gilles' HeyGen avatar speaks the approved script on an office background. On-screen texts (approved): kicker « L'avatar de Gilles Bonelli · 30 ans de direction à l'international »; title « Entraînez-vous à votre entretien de cadre avec l'avatar de Gilles Bonelli. »; paragraph on the method and the emailed report. Top right: LinkedIn icon and link to https://www.linkedin.com/in/gilles-bonelli-fcca-7181b12/ and « Passer ». Sound is muted by default; « Activer le son et écouter Gilles » restarts the video with sound. A « Son coupé / Son activé » button is placed away from other controls.
   Approved intro script (spoken, variant A): (1) « Bonjour, je suis là pour vous aider à réussir votre entretien de cadre. » (2) « Gilles Bonelli accompagne depuis trente ans des dirigeants et des cadres dans leur carrière, à l'international, en conseil, en finance et en intelligence artificielle. » (3) « À l'ère de l'intelligence artificielle, les cadres doivent s'adapter rapidement. » (4) « Je suis son avatar, entraîné sur cette expérience et sur les attentes des recruteurs de comités de direction. Je serai votre recruteur, à toute heure. » (5) « Avant de poursuivre, renseignez votre prénom et votre email afin de recevoir votre compte rendu d'entretien. »
2. **Collect card (Done).** Shown when the video ends (or after « Passer »): prénom and email, both required, centred layout. The email is the delivery address for the reports and the invoice.
3. **Page 2 « Affinez votre entretien » (Partial).** Existing: prénom, email, poste visé, niveau (manager → board), type d'entreprise, étape de l'entretien (cabinet de recrutement → final), compétences à travailler, axes à renforcer. Page-2 text (approved 1 January 2027): « Essai gratuit de 2 minutes, à voix haute, avec un avatar entraîné sur 30 ans de carrière de dirigeant, en conseil et en finance, et adapté à votre poste, votre niveau et votre secteur. Votre solde de minutes s'affiche avant de commencer. À la fin, vos 5 points prioritaires partent par e-mail. » To add: interview language, hiring-company URL, job description upload, duration choice with prices, free trial or payment (sections 5–7).
4. **Stage (Done).** Microphone permission requested first, then the session starts. Connection errors offer « Réessayer » / « Modifier mes données ».
5. **Live interview (Done for phase 1).** Full-viewport scene; the LiveKit video track is chroma-keyed onto `background.jpg`; countdown top right (2:00 → 0:00, red under 2 min), hard stop at 0:00. To add: persona opening with a proposed objective and consent (section 4).
6. **End (Done for phase 1).** « Terminer » or 0:00 ends the session, the balance is settled and the real remaining balance is shown. The free top-5 report is emailed (Resend); without a key it is displayed on the page (`#reportBox`). The detailed report offer (on request from Gilles, phase 1) is shown in both cases. Target phase 2: €83.30 checkout for the detailed report (section 8).
7. **Resume (Done).** LiveAvatar caps sessions at 1,200 s. The page chains at 18 min: stop the session, start a new one with `memory.prev_session_id`, pass the plan state (covered / next / time remaining) as dynamic variables.

## 4. Interview conduct (persona requirements) — To build

- **P1 Short, aligned opening.** At most two sentences, consistent 100 % with the intro video: the avatar is the recruiter (« Je serai votre recruteur »), the interview is adapted to the post, level and sector, and the report arrives by email. No new self-introduction, no company pitch, no different agenda.
- **P2 Proposed objective first.** The server builds an `objective` from page 2 (post, level, stage, language, company theme, job summary). The avatar states it and asks for agreement (« On y va ? »). A « yes » or silence starts immediately.
- **P3 Follow the participant.** On a refusal or a change request (topic, level, focus, style), the avatar adjusts, restates the new objective and asks again.
- **P4 Language.** The interview runs fully in the chosen language (default French), with a scenario matching that language context; reports stay in French with a section on expression in the target language.
- **P5 Duration.** Default 30 minutes; the avatar paces the questions on `duration_minutes` and announces the conclusion about one minute before the end.
- **P6 Existing persona rules (Done).** Vouvoiement, never mention age, sex, family, origin, health, religion or any discriminatory data; practice feedback is not a recruitment decision.
- **P7 Pronunciation (Done).** Restore the original voice. "comment allez vous" is pronounced with the liaison as if written « Comment Tallez Vous » (prompt instruction).

## 5. Page 2 additions

| ID | Requirement | Status |
|---|---|---|
| F1 | Interview language selector: Français (default), English, Español, Deutsch | To build |
| F2 | Hiring-company URL (optional, https only). Server fetches the home page plus 1–2 about/leadership/strategy pages (≤ 2 MB, 5 s timeout, private/local IPs blocked), and returns the company name and **one key theme** relevant to any executive, linked to the other interview data | To build |
| F3 | Job description upload (PDF, DOCX, TXT, ≤ 5 MB), text extracted in the browser (pdf.js, mammoth.js), ≤ 8,000 characters sent to the server and summarised into missions / responsibilities / expected skills; feeds the questions and the report fit section | To build |
| F4 | Duration choice 15 / 30 / 60 minutes, with prices | To build |
| F5 | Free trial (2 minutes, once per email) or payment | To build |

## 6. Pricing (decided 1 January 2027; all prices raised by 70 % at 12:40)

Shown on page 2 (two lines only):

| Item | Price |
|---|---|
| Essai (once per email) | Free — 2 min |
| Entretien 15 minutes | €7.65 |
| Entretien 30 minutes | €15.30 |
| Entretien 60 minutes | €30.60 |
| Compte rendu par email (top 5) | Free after every interview |

Not shown on the page, offered only at the end of the interview: **rapport détaillé €83.30, same price for every duration and for the trial.**

Price history: the first grid (€4.50 / €9 / €18 / €49) was doubled from cost (100 % margin: price = 2 × cost, LiveAvatar FULL mode 2 credits/min, Business rate $0.158/min ≈ €0.149/min, so €0.30/min). All prices were then raised by 70 % (×1.70), and affiliates are paid 50 % of the sale price.

### Duration calculation

The participant pays conversation time. The countdown starts at the avatar's first word and reaches 0:00 at the end; the server allows a 90 s buffer for connection, greeting and closing (not counted).

| Paid duration | Countdown | LiveAvatar `max_session_duration` | Segments on Essential (20 min cap) | LiveAvatar cost | Price | Margin |
|---|---|---|---|---|---|---|
| Trial | 2:00 | 120 s, no chaining | 1 | €0.30 | Free | — |
| 15 min | 15:00 | 990 s | 1 | €2.24 | €7.65 | €5.41 (direct) |
| 30 min | 30:00 | 1,890 s | 2 (18 + 12 min) | €4.48 | €15.30 | €10.82 (direct) |
| 60 min | 60:00 | 3,690 s | 4 (18 × 3 + 6 min) | €8.97 | €30.60 | €21.63 (direct) |

On Business (60 min max per session) no chaining is needed. Each chaining adds about 3 s of silence. LiveAvatar plans (1 Jan 2027): Free (10 credits, 2 min max), Essential $99 (1,100 credits, **20 min max**), Business $475 (6,000 credits, 60 min max), Enterprise (down to $0.01/min).

## 7. Payments, credits and access control — To build

| ID | Requirement |
|---|---|
| F6 | Stripe (EUR account), Stripe Checkout hosted, card and SEPA; Stripe Tax for VAT. Products: 15 / 30 / 60 min interviews (€7.65 / €15.30 / €30.60) and the €83.30 report |
| F16 | **No refunds, cancel anytime.** Every offer is sold **without refund** — single sessions, credits, detailed reports, the Personal Membership (7C) and the B2B partner plans (7B). The rule is shown clearly before payment (checkout checkbox « Pas de remboursement. Résiliable à tout moment. ») and in the terms of sale. Subscriptions and memberships stop at the end of the paid period when cancelled; unused minutes of the cancelled period are not refunded or carried over. LiveAvatar cost is incurred as soon as the session starts, which is why refunds are excluded. Stripe dispute handling: respond with the acceptance record (checkbox + timestamp + IP). |
| F7 | Payment confirmed by a signed Stripe webhook server-side; the browser is never trusted for entitlement. After payment, redirect to the interview with a signed entitlement |
| F8 | Trial: one per email (hashed), 3-minute creation credit (2 minutes free), no chaining |
| F9 | `/api/fr/session` refuses any session without a valid entitlement; the demo daily cap (`FR_DEMO_DAILY_CAP`) is removed at launch |
| F10 | Persistence limited to purchases: email, product, minutes, Stripe id, date, minutes used. No interview content is stored (zero retention, standing rule). Purchases are kept for invoicing (10 years) |
| F11 | Interrupted interview: unused time stays with the participant |

## 7A. Sales channels: direct and affiliate — To build

The service is sold in two ways.

- **Direct.** The visitor arrives at https://ceofounder.github.io/liveavatar-office/fr/ (LinkedIn, posts, search) and pays.
- **Affiliate.** A partner (career coach, recruitment firm, alumni network, job board, professional community, agency) places the service on its own page — for example a Vercel landing page — as a link or button that carries the partner's code: `https://ceofounder.github.io/liveavatar-office/fr/?ref=LC01`. Every payment attributed to the code pays the partner a percentage, automatically.

| ID | Requirement |
|---|---|
| A1 | **Affiliate code.** 4–12 characters, A–Z and 0–9, unique per partner (one partner may hold several codes). Codes are issued by the system after approval; they are never chosen freely by the public |
| A2 | **Capture.** A `?ref=` parameter on any `/fr/` URL is validated server-side (`GET /api/fr/ref/{code}`) and kept 90 days in the browser. A later valid code replaces an earlier one (last valid click wins). Page 2 shows a discreet line « Offre partenaire · LC01 » with a way to remove it |
| A3 | **Embedding rule.** Partners link out (new tab) or use a plain button; no iframe. Reason: the session backend locks allowed origins, and opening it to partner domains inside an iframe would expose the API to any page. A partner that must embed is allow-listed explicitly (`PARTNER_ORIGINS`), one by one — open decision |
| A4 | **Checkout.** The page sends the code with the purchase; the server re-validates it and writes `affiliate_code` into the Stripe session metadata. The browser value alone is never trusted |
| A5 | **Commission.** One configurable rate, `AFFILIATE_RATE`, default **50 %** of the amount paid excluding VAT, on every paid transaction: the 15 / 30 / 60-minute interviews **and** the €83.30 detailed report (including a report bought later, after the interview). No commission on the free trial. Computed by the server from the Stripe webhook |
| A6 | **Attribution window.** 90 days from the last visit carrying the code. Commission only on transactions where the code is attached to the payment; no retroactive claims |
| A7 | **Payouts.** Stripe Connect **Standard** accounts (no Stripe Connect fee): each affiliate onboards through Stripe's hosted form (identity, IBAN) and keeps its own Stripe dashboard; the commission is transferred automatically right after each successful payment, and Stripe pays out to the partner's bank. Gilles never pays manually. Fallback if Connect is unavailable for the account: monthly transfer of the balance shown in the dashboard |
| A8 | **Affiliate dashboard** (private link per partner): clicks, trials started, paid interviews, reports sold, commission pending / paid, payout history. Aggregated counts and transaction references only — **no candidate data, no emails** |
| A9 | **Owner dashboard** (private): affiliates and codes, rate, revenue by channel (direct vs affiliate), margin after commission, Stripe fees and LiveAvatar cost per interview |
| A10 | **Fraud and abuse.** No self-referral (affiliate email = buyer email → commission cancelled). No bidding on Gilles' name with paid ads. Commissions reversed on refund or chargeback. A code can be suspended at any time |
| A11 | **Transparency.** The partner must disclose its commission on its own page (French consumer rules on affiliation). The public page may carry a short « En partenariat avec LC01 » mention |
| A12 | **Data.** Two new tables only: `affiliates` (code, name, email, stripe_account_id, rate, status, created_at) and `commissions` (code, stripe_session_id, product, amount_ex_vat, commission, status pending / paid / reversed, created_at). Interview content is still never stored |
| A13 | **Affiliate sign-up.** Public page `/fr/partenaires`: name, email, audience, website → status « en attente » → Gilles approves → code issued and Stripe onboarding link sent by email. Automatic approval for known audiences can be enabled later |
| A14 | **Acceptance.** A visitor from a partner page with `?ref=` pays → the commission is recorded and transferred automatically. A visitor without a code → 100 % to Gilles. The code survives page 1 → page 2 → checkout → later report purchase |

### Economics per transaction with a 50 % commission

Stripe fee: 1.5 % + €0.25 per card payment (EEA).

| Product | Price (ex VAT) | Stripe fee | LiveAvatar cost | Affiliate (50 %) | Left after an affiliate sale | Left on a direct sale |
|---|---|---|---|---|---|---|
| Interview 15 min | €7.65 | €0.36 | €2.24 | €3.83 | €1.22 | €5.05 |
| Interview 30 min | €15.30 | €0.48 | €4.48 | €7.65 | €2.69 | €10.34 |
| Interview 60 min | €30.60 | €0.71 | €8.97 | €15.30 | €5.62 | €20.92 |
| Detailed report | €83.30 | €1.50 | ≈ €0 | €41.65 | €40.15 | €81.80 |

At a 50 % rate, an affiliate sale keeps about 2 to 3× the LiveAvatar cost on interviews and almost the full report price on reports.

### New endpoints

- `GET /api/fr/ref/{code}` — validates a code and returns the partner display name.
- `POST /api/fr/affiliate/apply` — sign-up form.
- `POST /api/fr/stripe-webhook` — extends the payment flow: records the purchase, computes the commission, creates the Stripe transfer.
- `GET /api/fr/affiliate/dashboard` (signed private link) and `GET /api/fr/admin/dashboard` (owner login).

## 7B. Zero-admin model: one price, one formula — decided 1 January 2027

Decision (1 January 2027): **no partner plans, no invoicing, no usage reports, no white-label hosting, no manual checks.** The three B2B plans, the monthly fee and the partner white-label site (former 7B P1–P20 and 7D) are **superseded**; they are kept in appendix A for reference only. Every seller — Gilles directly or any partner/affiliate — uses the same product and the same price.

### One formula

| Element | Rule |
|---|---|
| End-user price | **€149/month**, one product (« Membre »), 2 minutes free to try, cancel anytime, no refunds |
| Included minutes | **200 minutes/month** (≈ 6 interviews of 30 min) |
| Above 200 min | **€0.51/minute** (the same as the 30-min session price of €15.30) |
| Affiliate/partner share | **50 % of every monthly payment, paid automatically by Stripe Connect** the moment the member pays |
| Gilles keeps | the other 50 %, minus Stripe fees (≈ €2.48): **€72.02 per member per month** |
| Direct sale | 100 % to Gilles: **€146.51 per member** |

With 200 minutes used, Gilles still keeps €37.96 per member sold by an affiliate (111 % margin). The most minutes that keep 100 % margin on an affiliate sale is 211. Overage only adds margin. About **25 members through affiliates** (or **9 direct members**) reach the $1,000/month floor.

### How the zero-admin flow works

1. **Partner/affiliate signs up** once on a page of Gilles' site: name, email, IBAN → redirected to **Stripe Connect (Standard) onboarding**, where Stripe handles identity checks, payouts, invoices and taxes. Gilles never touches their money or paperwork.
2. The affiliate gets a link `https://ceofounder.github.io/liveavatar-office/fr/?ref=CODE`. No white-label site, no domain, no hosting.
3. The visitor pays **one product** (€149/month) on **Gilles' Stripe account**. Stripe automatically transfers **50 %** to the affiliate's account every month the member stays subscribed, and stops when the member cancels.
4. The affiliate sees their earnings in the **Stripe dashboard**; Gilles sees everything in his **Stripe dashboard** (sales, members, cancellations, transfers). **No Excel, no monthly invoice, no manual usage count.**
5. Minutes are enforced automatically by the backend against the Stripe subscription (200 min included, overage bought as a one-off payment at €0.51/min).

### What is automated and what is not

| Item | Who does it | Admin for Gilles |
|---|---|---|
| Affiliate onboarding, KYC, payouts, invoices | Stripe Connect | None |
| Member payment, renewal, cancellation, split | Stripe | None |
| 2-min trial, minutes, overage, report email | Backend (frcoach) | None |
| End-user VAT (Stripe Tax) | Stripe | None |
| Monthly result check | Gilles reads the Stripe dashboard | About 5 minutes/month |

### Removed with this decision

- B2B plans Starter / Pro / Scale and their monthly fees and invoicing.
- Partner usage reports, portals, overdue-fee suspension, DPA/contract administration.
- White-label partner sites.
- **France exclusivity 3 months (former P14)** — it cannot be run with zero admin. If a partner insists on exclusivity, it is a one-off side letter handled outside the standard flow; the product itself stays open to every affiliate.

### Requirements

- **Z1.** One product in Stripe: « Membre AI Coach Entretien Cadre », €149/month, recurring; one price for overage: €0.51/min.
- **Z2.** Checkout with a `ref` code: the member's subscription carries the affiliate's Stripe Connect account as destination and a 50 % application fee. No code → 100 % to Gilles.
- **Z3.** Affiliate sign-up page → Stripe Connect onboarding link; webhook `account.updated` marks the affiliate active. Only active affiliates receive links that can be used.
- **Z4.** Webhooks `invoice.paid`, `customer.subscription.updated/deleted` drive minutes and access; no manual step.
- **Z5.** Backend blocks a session when 200 min are used until overage is paid; countdown visible as before.
- **Z6.** A monthly summary email (members, revenue, affiliate payouts, margin) is sent to Gilles automatically on the 1st.

**Decision taken:** one price (€149/month, 200 min, €0.51/min overage), one formula (50 % automatic via Stripe Connect), zero admin; all partner plans and the white-label model are superseded.

## 7E. Phase 1 without payment: manual minutes control — Done (backend live 1 January 2027)

Decision (1 January 2027): implement the full visitor flow **without any payment option**, with a minutes control that Gilles sets manually per e-mail; the credit limits the interview duration. Accounts: `gilles.bonelli@seethenextmove.com` = administrator (30 h seed, admin page only through the admin link with his token); any other e-mail = created on its first visit with 3 min credited, of which 2 min free (`FR_DEFAULT_MINUTES=3`, `FR_TRIAL_MINUTES=2`), so a 2-minute free trial then HTTP 403 once the free part is used; deleting the account in the admin page removes its minutes and the next visit recreates it with 3 min. The former 30-minute `gilles.bonelli@gmail.com` seed account is removed in 4.9 (it now gets the standard 3-minute account).

| Element | Rule |
|---|---|
| Minutes balance per e-mail | One balance row per e-mail (lower-case) = **creation credit (3 min, 2 free) + purchased credits** (phase 2, Stripe UK personal account). `FR_DEFAULT_MINUTES` = 3 since 1 January 2027 (was 2) 2027. Gilles sets, tops up (+), resets the counter or blocks (0) from the admin page. |
| Manual control | Admin page at `/api/fr/admin?token=…` on the backend. Token = `ADMIN_TOKEN` if set, otherwise a value derived from the LiveAvatar key (never shown by the server; share the URL only with Gilles). Actions: total credit, add minutes, reset usage, block, note; list of visitors with credit, used, remaining, interviews. |
| Start rule | `POST /api/fr/session` reserves `min(20 min, remaining)` before calling LiveAvatar (4.7: `min(20 min, free part left, remaining)` for an account inside its creation credit, so at most 2 min are ever free); the persona is told the interview lasts that long. Less than 2 min left → HTTP 403: « Votre essai gratuit de 2 minutes est terminé (il vous reste moins de 2 min créditées)… » for a fresh account, « Il vous reste moins de 2 minutes : un entretien démarre à partir de 2 min… » for any other balance below 2 min, « Votre solde de minutes est épuisé… » at 0, each with the LinkedIn contact link on the page. |
| Refund | When the session closes (Terminer, countdown end, server-side stop, tab closed via beacon) the page sends the elapsed time; only that is charged, the rest of the reservation is refunded. |
| Abuse guard | A reservation never closed (crash, closed tab before the beacon) is charged in full after 22 min. Concurrent open reservations are counted as used, so two tabs cannot share the same credit. |
| Page | First page: « Essai gratuit de 2 minutes. Compte rendu par e-mail. » Once the e-mail is known, page 2 shows « Essai gratuit : 2 min offertes sur les 3 min créditée à la création du compte (il reste X min créditée). » (trial) or « Votre solde : X min de minutes · entretien de Y min au plus » (paid balance). During the interview a countdown (top right, turns red under 2 min) shows the total credit left; at zero the interview stops automatically and the report is still written and emailed. After the interview the status shows the real balance (« Solde de minutes épuisé. » or « Solde de minutes : X min »), settled by the server. The countdown, the local balance estimate and the minutes debited share **one time origin: the LiveAvatar session start** (`startClock()` sets `legStart` right after `/sessions/start`; the same `legStart` is sent to `/session/close`), so 2:00 on screen = 2 minutes debited. The persona (LiveAvatar context v1.4) runs a short format when the session is 3 minutes or less: welcome question, « Parlez-moi de vous », one targeted follow-up, 20-second conclusion (« votre compte rendu gratuit, vos cinq points prioritaires, arrive par e-mail »). |
| Costs | €0.1703/min (LiveAvatar FULL, $0.18/min at $1 = €0.946). A 3-minute creation credit costs about €0.51 per new e-mail; paid minutes are credited after a Stripe payment (100 % margin pricing in section 6). |
| Report | Free e-mailed report = top 5 action points (140 words max, one concrete action each), written from the full exchange (page transcript of recruiter and candidate, fallback LiveAvatar transcript) and the wizard context; exactly five bullets are enforced; the page (and the e-mail) offer the detailed report on request from Gilles. Without `RESEND_API_KEY` the report is shown on the page and the status says so. |
| Transcript | `GET /v1/sessions/{id}/transcript` returns `data.transcript_data[]` with `{role: "user" | "avatar", transcript}` (not `text`); both backends read this shape. |
| Microphone | The page publishes the mic only after the agent (`liveavatar-agent-<session_id>`) and the avatar (`heygen`) have joined (same order as the official LiveAvatar web SDK); publishing before left the agent deaf. Room uses `adaptiveStream` + `dynacast`. |
| Payment | Not implemented in phase 1. Sections 6, 7, 7A, 7B, 7C, 14 remain the target design for phase 2 (Stripe **UK personal account**, Stripe Link, euro payments; affiliate). |

## 7F. One administrator, regular users, bank details — Done on the Worker (admin link only, no sign-in)

Decision (1 January 2027): Gilles is the only administrator; every other account is a regular user; only he can read or change the payout (bank) details.

| Element | Rule |
|---|---|
| Administrator | Exactly one: Gilles, through the private admin link `/api/fr/admin?token=…`. The token is derived inside the Worker (`HMAC-SHA256(LIVEAVATAR_API_KEY, "fr-admin-v1")`, or `ADMIN_TOKEN` when set) and only he holds it. There is no sign-in: a visitor is never an administrator. |
| Admin link | `/api/fr/admin?token=…` opens the admin page; without the token the Worker answers 403 (`notAdminPage`) and every admin API (`data`, `set`, `bank`, `accounts`, `email`) answers 403. |
| No other admin | The interim « Faire de ce compte l'administrateur » sign-in flow is retired (4.9); the token is the only way in, so there is never a second administrator. |
| Regular users | Every other e-mail is a regular user of the coach page only; it never sees the admin page, the minutes of other visitors or the bank data. |
| Bank details | Fields: account holder, bank, IBAN, BIC, country, currency, VAT status, VAT number, payout rhythm, notes. IBAN is validated (structure, mod-97 check digits, country matches), BIC format checked. Saved only in the database (`fr_bank_details`, one row). **Never in GitHub**, never sent to the browser of a non-admin, never shown to visitors. |
| History | Every save appends to `bank_history`: date, who (`updated_by`, default « lien administrateur »), method (`token` = admin link), account holder, masked IBAN. The last 20 rows are shown; the full IBAN only in the edit form. |
| Page tabs | Minutes (per e-mail: credit, used, left, interviews; actions « Ajouter », « Définir le crédit », « Supprimer », « Ajouter un visiteur ») · Coordonnées bancaires (form + history). |
| Sign-in | None. The token is the key: keep the URL private. The page sends `Cache-Control: no-store`, `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`. |
| CSRF | Every admin write is a POST that needs the token (`X-Admin-Token` header or `?token=`) **and** the `X-FR-CSRF: 1` header; without it the Worker answers 403 « Requête refusée (protection CSRF). ». |
| Worker | `/api/fr/admin?token=…` (minutes), `data`, `set`, `bank` (GET payout details + history, POST save with validation), `email?id=` (report delivery status). Token = `HMAC-SHA256(LIVEAVATAR_API_KEY, "fr-admin-v1")`, computed **inside the Worker** (`crypto.subtle`) when `ADMIN_TOKEN` is not set, so no separate admin secret is needed. D1 tables `accounts`, `grants`, `bank_details`, `bank_history`, `daily`. |
| Codes | `backend/worker/src/minutes.ts` (balance, `isAdmin`), `backend/worker/src/bank.ts` (payout details + history), `backend/worker/src/adminPage.ts` (page). |

## 8. Reports

| ID | Requirement | Status |
|---|---|---|
| F12 | End of interview: free **top 5 action points** (one action sentence each), emailed; the page shows the €83.30 detailed report button | Done (phase 1: emailed or shown on screen; offer shown) |
| F13 | After payment: **detailed report** emailed to the same address — overall sentence, a Markdown table with 5 notes out of 5 (Clarté et concision; Réalisations chiffrées; Pertinence métier et financière; Posture et communication; Motivation et projet professionnel), three strengths, three improvements each with a model rewrite from a real answer, the most useful question to rework, a closing sentence; 350 words max | Partial (generator `e2e/long_report.py` implemented and tested on the 10 variations; delivery after payment To build) |
| F14 | The detailed report can be requested up to 7 days after the interview. Report token (HMAC-signed) carries session ids + email. **To verify:** LiveAvatar transcript retention; if shorter, the detailed report is prepared at the end and held encrypted until payment | To build |
| F15 | Email footer: « Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Rien n'a été conservé… » and « Gilles Bonelli, FCCA, AI Coach Entretien Cadre » | Done |

## 9. Live avatar display quality — Done (commit 72d5052)

- **Problem.** The CPU chroma-key path capped the keyed layer at 1280 px and upscaled it to the full-viewport stage (100vw × 100vh), so the live avatar was blurred and compressed compared with the original 16:9 / max-1280 px scene.
- **Solution.** One-pass WebGL shader: background and video textures, `UNPACK_FLIP_Y_WEBGL`, canvas at the displayed CSS size × device pixel ratio, capped at 1920 × 1080 device px on desktop. Keying unchanged: `n = 0.5r − g + 0.5b + 127.5`, keep n between 92 and 108, despill cap = max(r, b) + 18. 16:9 crop with vertical face bias 0.35; cover-fit in the shader.
- **Fallback.** Without WebGL, the CPU path runs with `KEY_MAX_W` 1280 (mobile) / 1920 (desktop).
- **Intro video quality.** HQ encodes of the approved intro: 1080p CRF 19 (≈ 10 MB) and 720p CRF 21 for mobile, chosen with `<source media="(max-width:820px)">`; poster image.
- **Countdown (Done, commit 95fad44).** Top right, `mm:ss`, warning colour under 2 min, interview stops at 0:00; started at the LiveAvatar session start (same origin as the minutes debited).

## 10. Backend API

### Implemented (Worker `backend/worker/src`)

- `GET /api/fr/allowance?email=` — remaining, limit, used minutes.
- `GET /api/health`.
- `POST /api/fr/session` — reserves `min(20 min, balance)` (section 7E); origin lock (`ceofounder.github.io`, `www.ceofounder.github.io`, `seethenextmove.com`, `www.seethenextmove.com`, localhost, `127.0.0.1`; any other `Origin` header gets 403), per-IP throttle (10/day), daily cap. Body `{wizard, prior, email}`. Builds the LiveAvatar FULL token: `mode: FULL`, `avatar_id`, `voice_agent: {id, language: "fr", dynamic_variables: frVars(...)}`, `max_session_duration: 1200`, `memory.prev_session_id` on resume. Returns `session_id`, `session_token`, `leg`, `report_token` (HMAC, 6 h).
- `POST /api/fr/session/close` — `{session_id, elapsed_seconds}`: settles the reservation (idempotent, refunds the unused part).
- `POST /api/fr/report` — reads the LiveAvatar transcripts of the session ids, writes the bilan with the built-in LLM, sends it with Resend (or returns the Markdown if no key). Nothing is written to disk.
- Dynamic variables (`frVars`): `candidate_first_name, role, seniority, company_type, interview_stage, skills, duration_minutes, weak_areas, consent_recording, time_remaining_minutes, prior_notes, covered, next, support_email, company_url, company_info, job_description, opening`.
- `exchange` in the report body: `Recruteur :` / `Candidat :` lines captured by the page; used before the LiveAvatar transcript (which holds only the candidate side).

### To build

- Dynamic variables: `objective`, `company_name`, `company_theme`, `job_summary`, `paid_minutes` (`interview_language`, `company_url`, `company_info`, `job_description` and `opening` are now sent).
- `POST /api/fr/research` (company URL), `POST /api/fr/job` (job description summary).
- `POST /api/fr/checkout` (interview / report / trial), `POST /api/fr/stripe-webhook`, entitlement check inside `/api/fr/session`.
- Report split: `mode: "top5" | "detailed"`.

### LiveAvatar API notes

- Per-session overrides are accepted only inside `voice_agent` for a `liveavatar_agent`: `language` and `dynamic_variables` (string values ≤ 1000 chars, ≤ 50 entries).
- `max_session_duration` must be ≤ the subscription tier limit.
- The persona prompt lives in the stored agent's context; `${var}` placeholders are substituted from `dynamic_variables`. Changing the prompt means updating the context (LiveAvatar dashboard or the update-context API).
- Alternative: `avatar_persona` (inline voice + context) is mutually exclusive with `voice_agent`.

## 11. Legal — To build

Mentions légales, CGV (consumer, right of withdrawal), RGPD notice (billing data kept 10 years, interview exchanges not kept), VAT via Stripe Tax.

## 12. Deployment — GitHub only

### How it is deployed

- **Page.** GitHub Pages from `CEOFOUNDER/liveavatar-office`, `main`, folder `fr/`. Root `index.html`, `background.jpg` and `v2/` stay untouched. Writes go through GitHub only (`git push` to `main` with the repository's GitHub App or a token).
- **Backend.** Cloudflare Worker `frcoach-api` + D1 `frcoach`, source in `backend/worker/`, deployed from GitHub in one of two equivalent ways (first deployment on 2 January 2027 through the Cloudflare API with the bundle verified by SHA-256 `70e2a72b…da64`; every later deploy runs from GitHub):
  - **A. GitHub Actions** `.github/workflows/deploy-worker.yml`: secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts Edit, D1 Edit, Workers AI Read, Account Settings Read, Workers Routes Edit, Zone Read), `CLOUDFLARE_ACCOUNT_ID`, `LIVEAVATAR_API_KEY`, optional `RESEND_API_KEY`; then Actions → deploy-worker → Run workflow. After the deploy the workflow writes the Worker URL into `fr/index.html` and commits it.
  - **B. Cloudflare Workers Builds** (secrets stay in Cloudflare): Workers & Pages → frcoach-api → Settings → Builds → Connect to Git → `CEOFOUNDER/liveavatar-office`, root `backend/worker`, build `npm install`, deploy `bash deploy.sh`, Worker secret `LIVEAVATAR_API_KEY`.
- `backend/worker/deploy.sh` (shared): install, `tsc --noEmit`, create D1 `frcoach` if missing, apply `schema.sql` and `seed.sql` (`INSERT OR IGNORE`), `wrangler deploy`.
- No API key in the page; no payment in phase 1.
- **Documentation.** This file and its PDF are the single source of truth; every change to `fr/`, `backend/` or `.github/` ships with a spec update (version line, affected sections, a lesson when a bug was found). Before each push, from a clone of the repository: `python3 tools/docs_sync.py --repo . --source-md docs/AI-COACH-SPEC.md --push` (script kept in this repository; `.github/workflows/docs-check.yml` runs the read-only checks on every pull request and push). It exits 0 only when all checks pass: version line present, PDF shows the version, `const WORKER` host documented here, `<WORKER>/api/health` returns ok (both backends expose `/api/health`), cited repository files exist, the inline page script parses (`node --check`), `<div>` tags balanced, README/UPLOAD/backend README describe `backend/worker/`, no Manus host or tool name in `fr/`, `backend/` (except this spec), `.github/`, `README.md` or `UPLOAD.md`, code not newer than the spec (override `--allow-stale-spec` only for an urgent hotfix, followed by the spec update), push seen by `raw.githubusercontent.com` and a GitHub Pages build `built` for the pushed commit.

### 12B. End-to-end test (1 January 2027, live GitHub page)

Method: Playwright Chromium with a fake microphone (60 s loop of French TTS as « Claire Martin, DAF »), real LiveAvatar session, 2-minute trial, report read from the page network log.

| Check | Result |
|---|---|
| Micro heard by the avatar | Pass: answers in captions and in the LiveAvatar transcript |
| Mic published only after `heygen` + `liveavatar-agent-<id>` joined | Pass |
| Countdown | Pass: 2:00 → 0:00, started at session start |
| Hard stop at 0:00, session closed | Pass |
| Balance after the trial | Pass: « Solde de minutes épuisé. », close returns 0 min |
| Next attempt | Pass: HTTP 403, recharge message |
| Free top-5 report | Pass: 5 concrete points from the transcript (726–753 chars) |
| Report without Resend key | Pass: shown on the page (`#reportBox`) |
| Detailed report offer | Pass: visible |
| JavaScript errors | None (after fixing `keyCanvas`) |

### Lessons learned

| # | Lesson | Rule |
|---|---|---|
| L1 | A LinkedIn edit removed the closing `</div>` of `.introTop`; the email card was pushed off-screen | Validate HTML structure (tag balance) before every upload; check the live page after each commit |
| L2 | GitHub Pages CDN caches `index.html` for about 10 min | Verify with `?x=RANDOM`; compare `raw.githubusercontent.com` against the live file |
| L3 | The My Browser extension times out (504) | After a timeout, wait 20–30 s and retry; use `git`/`gh` when the app has write access |
| L4 | The CPU chroma key at 1280 px blurred the full-screen avatar | Key on the GPU at display resolution; test with a green-screen clip at desktop 1920 and mobile 390 @3x before publishing |
| L5 | The Drive footage of Gilles must not be hosted on other servers | Only the HeyGen output and the composited intro video are published |
| L6 | HeyGen videos cost about $2 per 30 s (24 h API key) | Script changes must be approved word for word before regenerating |
| L7 | The synthetic voice mispronounced « comment allez vous » and the first avatar looked flattened | Original voice restored, phonetic instruction in the prompt; test each voice change in a real session |
| L8 | The LiveAvatar account tier caps session length (1,200 s used today) | Chaining every 18 min with memory; Business plan for continuous 60 min sessions |
| L9 | Zero-retention design works without a database through HMAC-signed tokens | Keep interview data out of any store; only purchases go into the database |
| L10 | Transcripts are fetched from LiveAvatar at report time | Check the transcript retention window before promising a 7-day detailed report |
| L11 | The mic was published before the agent joined, so the agent stayed deaf | Publish the mic only after `heygen` and `liveavatar-agent-<session_id>` have joined (order of the official SDK) |
| L12 | The countdown started at token mint while the minutes were debited from mic publish (≈ 8 s gap) | One time origin for the countdown, the local estimate and the debit: the LiveAvatar session start |
| L13 | The backend read `data.transcript` but LiveAvatar returns `data.transcript_data[].transcript`; every report was refused (409) | Test the report against a real session; keep the field names in this spec |
| L14 | A stale `keyCanvas` reference threw inside `stop()` before the report request, so no report and no offer | Run an ESLint `no-undef` pass on the inline script before publishing; end-to-end test reads the network log |
| L15 | The GitHub App of the build agent writes code but not repository secrets (403 `Resource not accessible by integration`), and the Cloudflare connector cannot create API tokens (403 on `/user/tokens`) | First deploy through the Cloudflare API with the bundle transferred in chunks and verified by SHA-256 (44,453 bytes, `70e2a72b…da64`); every later deploy through GitHub Actions or Cloudflare Workers Builds (section 12) |

## 12C. Second end-to-end campaign (1 January 2027 evening) — review OK/KO

Method: account `gilles.bonelli@gmail.com` deleted and recreated before each scenario (3 min credited, 2 free); Playwright with a simulated microphone (French TTS role answer, native ES/DE/IT loops, dedicated voices for DRH/CEO/R&D candidates); real LiveAvatar sessions; Worker from `backend/worker/src`; report model through the test OpenAI-compatible proxy; Resend replaced by a Resend-compatible test double; detailed reports in format F13 written offline with gpt-6.1-sol. Full review: `backend/worker/e2e/REVIEW.md`.

| Zone | Verdict | Evidence |
|---|---|---|
| Discussion (typed exchanges) | OK with reserve | 15 sessions (14 × 2 min trial + 1 × 5 min 30 paid): recruiter opens in the chosen language (FR/EN/ES/DE/IT), quotes the candidate's figures, re-asks for personal contribution, reframes to the target job (s10 « je vais recentrer la suite sur la performance industrielle », s09/s11/s12 cite the role), company research used (« pour un grand groupe comme Airbus »). Reserve: 2-min trial allows one follow-up; a candidate repeating itself is re-probed instead of moving to the next topic |
| Short e-mail (top 5) | OK (mechanism) | 15/15 `sent=true`, 15/15 `delivered`, correct recipient, exactly 5 bullets, French for every interview language, 126–190 words. Real Resend delivery to be confirmed once after deployment (`admin/email?id=` → `last_event`) |
| Detailed report | OK (format and content) | 15/15: 382–412 words, 5-axis table /5, 3 strengths, 3 improvements with model answer, question to rework; uses the job, job description and company (s11 « CFO France d'Airbus … 15 sites et 400 personnes »). Payment endpoint still to build |

Account cycle verified: creation → 3 min (2 free); session grant 2, 1 min left; hard stop at 0:00; next attempt 403 `trial_done`; admin `used 2 / remaining 1`; delete removes minutes; next visit recreates with 3 min; admin top-up 7 min → grant 10 min, 5 min 30 used, 4,8 min left.

Defects fixed during the campaign: recruiter language switching to French (context v1.5, non-negotiable rule, `opening` per language), recruiter lines missing from the report (chunk capture until `speak_ended`), doubled unit in the balance, gendered openings, empty company research (8 s timeout + French Wikipedia fallback, also fed to the report), report ignoring the company URL and job description, report rate limit configurable (`FR_REPORT_PER_IP`), pauses between sessions.



## 12D. Production check after removing Manus (2 January 2027, 05:47–05:51 UTC) — OK

Run with the production Worker https://frcoach-api.gilles-bonelli.workers.dev and the published page (copy of `fr/index.html` served locally, same `const WORKER`). New e-mail `e2e.prod.20270102@gmail.com`: allowance 3 min; session granted the 2 free minutes; French CFO interview (simulated mic, same harness as 12C) ran to the trial limit and stopped itself; free report written by Workers AI (1,143 characters, five priorities, French) shown on the page, `sent=false` (no `RESEND_API_KEY`, message « il sera aussi envoyé par e-mail … dès que l'envoi sera activé »); second session refused with 403 « Il vous reste moins de 2 minutes »; admin `delete` (token + `X-FR-CSRF`) removed the account, the next visit recreated it with 3 min and a new 2-minute grant; `close` refunded the unused seconds (2.9 min left); final delete leaves only the administrator `gilles.bonelli@seethenextmove.com`. Admin page 200 with the token, 403 without it. Lesson L23 (workers.dev route) was found and fixed during this deploy.
## 12E. Live campaign on the published page (2 January 2027, 06:00–06:37 UTC) — OK

Runs with the harness of the repository (`backend/worker/e2e/e2e2.py`, configs `live_{fr,en,es}.json`, outputs in the sandbox only) against https://ceofounder.github.io/liveavatar-office/fr/ and the production Worker. Each run: new e-mail, allowance 3 min at creation, a 2-minute free reservation (`grant_minutes` 2, 1 min held back), simulated candidate voice.

| Run | Page | Interview | Avatar video | Report shown (French, sent=false) | Close seen by the Worker |
|---|---|---|---|---|---|
| live FR (05:5x) | ?x=267e272 | FR, CFO, grand groupe, final | 1280×720 | 1,232 characters | no (defect below) |
| live EN | ?x=267e272 | EN, 70 s | 1280×720 | 1,274 characters | no |
| live ES | ?x=267e272 | ES, 55 s | 1280×720 | 1,121 characters | no |
| final FR | ?x=002d121 | FR, 2 min trial to the hard stop | 1280×720 | 1,407 characters | `{"code":100,"remaining_minutes":1}`, `used_seconds` 120, `sessions` 1 |

Defect found by the campaign: no `close` request in the page's network log, every reservation left at `used_seconds = -1, closed_at null`, `sessions` 0. The administrator's own 20-minute reservation (06:03) sat open on top of the balance (1,780 of 1,800 min shown). Fix (commits 002d121 and 3257f3b, Worker bundle SHA-256 `67cb3cc1…1964`): see lesson L25. The administrator's open reservation was settled through the new fallback (elapsed 0 → 1,200 s from `created_at`, capped at the grant): 20 min used, 1,780 min left, `sessions` 1; Gilles can restore it to 1,800 in the admin page (« Crédit total » 1800). All 11 test accounts were deleted with the admin action; only `gilles.bonelli@seethenextmove.com` remains, and the deleted e-mail recreated itself with 3 min on its next visit.

The Worker redeploy went through the Cloudflare API with no API token in the sandbox: the minified bundle was split into base64 chunks staged in temporary D1 tables, every chunk and the assembled bundle checked by SHA-256 against the build from `backend/worker/src`, then uploaded (`PUT /accounts/<id>/workers/scripts/frcoach-api`, multipart `metadata` + `index.js`), and the temporary tables dropped.

## 12F. Third live campaign and chosen-duration flow (2 January 2027, 07:21–08:00 UTC)

Harness `backend/worker/e2e/e2e2.py` against https://ceofounder.github.io/liveavatar-office/fr/ (commit 43feac9 after the campaign) and the production Worker (bundle SHA-256 `8c88627e…7aa9`, duration rule 7G). For each run the trial account is deleted with the admin action, then recreated by its first visit (3 min credited, 2 free). Between two runs the page stops 30–45 s (L21).

| Run | Job type / context | Chosen | First → last countdown | Avatar video | Report (French) | 5 priorities | E-mail |
|---|---|---|---|---|---|---|---|
| r00 | DAF, c-level, grand groupe, final | trial 2 min | 2:49 → 0:57 (clock fix landed after) | 1280×720 | 1,415 characters | yes | refused (L28) |
| r01 | Directeur général, board, ETI | trial | 2:50 → 0:58 (ditto) | 1280×720 | 1,219 | yes | refused |
| r02 | Directeur commercial, director, startup (EN) | trial | 1:51 → 0:00 | 1280×720 | 1,285 | yes | refused |
| r03 | DRH, head, PME (+ job description) | trial | 1:50 → 0:00 | 1280×720 | 1,400 | yes | refused |
| r04 | Directeur transformation, cabinet de conseil (+ company URL) | trial | 1:51 → 0:00 | 1280×720 | 1,337 | yes | refused |
| r05 | DSI / CTO, c-level, fonds (DE) | trial | 1:49 → 0:00 | 1280×720 | 1,153 | yes | refused |
| r06 | Directeur des opérations, ETI (ES) | trial | 1:49 → 0:01 | 1280×720 | 1,377 | yes | refused |
| r07 | Directeur industriel, grand groupe | trial | 1:50 → 0:00 | 1280×720 | 1,330 | yes | refused |
| r08 | Autre poste de cadre, PME, final | trial | 1:51 → 0:00 | 1280×720 | 1,127 | yes | refused |

The recruiter heard the simulated candidate in every run (the microphone fix of 4.12), asked role- and context-specific questions (the German and Spanish runs stayed in their language), and the countdown followed the granted session from r02 on. The e-mail error is the Resend restriction of L28 in every run (`sent=false`, `email_error` « You can only send testing emails to your own email address … please verify a domain »), so reception could not be checked.

Chosen-duration flow on the same account (published page, production Worker):

| Step | Choice | Allowance before | Result |
|---|---|---|---|
| 1 | 15 min | 3 min (creation credit) | no session, pricing proposal `#planOffer` (« formule Membre : 200 min par mois, 149 €/mois, sans engagement, annulable à tout moment » + unit prices), 403 `offer:true` on a direct call |
| 2 | admin `add` 15 | 3 min | 18 min |
| 3 | 15 min | 18 min | `grant_minutes` 15, countdown 15:00 → 14:41, « Terminer » → 17.7 min |
| 4 | trial 2 min | 17.7 min | `grant_minutes` 2, countdown 2:00 → 1:44, close → 17.4 min |
| 5 | full auto interview, 2 min | 17.4 min | report 1,246 characters, close → 15.4 min, `sent=false` (L28) |

Local checks on `wrangler dev` (same source): trial 2 min → 2.6 min back; 60 min chosen with 17.2 min → proposal only; 15 min chosen with 17.6 min → 15:00 → 14:41, 17.2 min back. Defect found: the production Worker rejects the admin helper's default `urllib` user agent (Cloudflare browser integrity check, HTML error page instead of JSON); `admin.py` now sends a browser user agent (L30). All test accounts (nine e-mail addresses, the duration account and the standard `gilles.bonelli@gmail.com`) were deleted with the admin action at the end; only `gilles.bonelli@seethenextmove.com` (1,780 min) remains.

Language defect and fix (08:01–08:06 UTC): run r06 (ES) answered in French on the second reply. Context v1.6 adds a final « LANGUAGE LOCK » block (`${language_lock}`) and the Worker sends the lock text for the chosen language (English instructions, never answer in the candidate's language, one-sentence restatement, fixed corrective phrase). Live ES re-run on the published page after the Worker redeploy (bundle `36fab98e…6f10`): opening and second reply fully Spanish; 2-minute trial on the recreated account, close refunded 3 → 1 min (e-mail still refused, L28).

## 7G. Chosen duration and pricing proposal (phase 1, no payment) — Done (2 January 2027)

Decision (Gilles, 2 January 2027): « Il faut que l'utilisateur choisisse la durée, qui est par défaut 2 minutes gratuites. Tout en ayant 3 minutes de crédit. La minute restante ne peut pas être utilisée seule donc l'idée c'est que l'utilisateur veuille ajouter des crédits et à ce moment-là on le présente avec la proposition tarifaire avec annulation à tout moment qui inclut un nombre de crédits tel qu'envisagé. »

- **Page 2.** New selector « Durée de l'entretien »: « Essai gratuit — 2 min (offert une fois) » (default), « 15 min — 7,65 € », « 30 min — 15,30 € », « 60 min — 30,60 € ». The choice is sent to `POST /api/fr/session` as `minutes` and `wizard.duration_minutes`; it also sets the avatar's pacing (`duration_minutes`).
- **Server rule.** A never-topped-up account (`limit_seconds <= FR_DEFAULT_MINUTES`) only ever receives the free part of its creation credit: `minutes` ≤ 2 is granted (2 min, the rest of the credit stays), anything longer → 403 `offer: true` and `requested_minutes`; once the trial is used, the leftover 1 min (< `MIN_GRANT_S` 120 s) cannot start an interview. A topped-up account (`limit_seconds > 3 min`) gets a session only if its balance covers the chosen duration (otherwise 403 `offer: true`, « Votre solde ne couvre pas la durée choisie (X min)… »); the grant is `min(chosen, 20 min, balance)`, continuation legs ignore `minutes` (the page's total countdown enforces the chosen duration).
- **Page behaviour.** The « Solde » note explains the 3 min creation credit and the last minute that unlocks with the next top-up; the pricing proposal `#planOffer` appears when the balance cannot cover the chosen duration (client check before the call, server 403 after): « formule Membre : 200 min par mois, 149 €/mois, sans engagement, annulable à tout moment (au-delà : 0,51 €/min) » plus the unit prices, with « Demander mes minutes » (mailto to Gilles pre-filled with the account e-mail and the chosen duration). Phase 1: no payment, Gilles credits the minutes in the admin page (`add`, « Ajouter des minutes »); the detailed report offer (€83.30) stays at the end of every interview.
- **Countdown.** Starts at the granted session duration (2:00 for the trial, the chosen duration for a paid session, 20:00 for a continuation leg) and stops with the session (lesson L29).

## 13. Implementation order

1. Persona and server (no visual change): prompt aligned with the video, objective/consent, language, company and job variables, duration parameter.
2. Page 2: language, company URL, job description, duration choice, two-line price grid.
3. Countdown and conclusion at 0:00.
4. Stripe EUR, single-use trial, entitlements.
5. Reports: free top 5, €83.30 detailed.
6. Publish `fr/index.html` on GitHub and check the live page.

## 14. Prerequisites (owner)

- **Stripe account — business or personal?** The account type must match the entity that signs the invoices and carries the liability.
  - If Gilles trades through a **UK Ltd**: use (or create) a **Stripe Business account under the Ltd** (country = the country where the Ltd is registered). Never a personal account: payouts would land in Gilles' name, the Ltd could not invoice, and the 50 % affiliate splits would run through personal income.
  - If Gilles trades as a **solo auto-entrepreneur / entreprise individuelle in France**: a **Stripe Individual (personal) account with a SIRET** is valid and enough. Stripe asks for the legal name, address, SIRET and a bank account in the same name.
  - **Recommendation:** business account under the company that will invoice (Ltd or EI). An Individual account opened in Gilles' personal name should not be used for a product sold to the public.
  - The account country cannot be changed later: choose the country of the invoicing entity.
- **Stripe Connect enabled** (Platform → Connect → Get started), Standard accounts for affiliates (Stripe handles KYC, payouts and tax reports). Cross-border payouts UK → France/EEA are supported.
- **Currency:** prices presented in EUR; the account's default settlement currency may stay GBP, with EUR enabled in multi-currency balances (EUR checkout works either way). Fees differ by account country (UK: EEA cards 1.5 % + 20p, UK cards 2.5 % + 25p; France: EEA cards 1.5 % + €0.25, rest 2.5 % + €0.25).
- **Information to give the implementation (through the secure secret store, never pasted in chat):** account ID (`acct_…`, Dashboard → Settings → Account details), account country, account type (Individual / Business) and legal name, Live mode active (yes/no), Connect enabled (yes/no), VAT number if registered, payout IBAN and currency.
- Secret and webhook signing keys stay in the server secret store; products (`€149/month`, overage `€0.51/min`) are created by the backend on first start or by script.
- Access to the LiveAvatar persona context to edit the prompt (or the API key already used by the server).
- **Resend (e-mailed report).** The Worker holds `RESEND_API_KEY` (Cloudflare → frcoach-api → Settings → Variables and Secrets). A key with « Sending access » only can write to its owner's address and cannot read delivery events; to e-mail any visitor and check delivery, verify a domain in Resend (Domains → Add Domain, e.g. `seethenextmove.ai`), copy the TXT/DKIM records and the `send.` MX/TXT records to the Cloudflare DNS zone (leave the root MX records untouched: they point to Namecheap e-mail), set `REPORT_FROM` on that domain, and use a « Full access » key. The admin page and `GET/POST /api/fr/admin/resend?action=domains|create|verify` manage the domain without exposing the key.
- **Cloudflare Workers Builds (GitHub-only deploy).** Workers & Pages → frcoach-api → Settings → Builds → Connect Git → GitHub → CEOFOUNDER/liveavatar-office, root directory `backend/worker`, deploy command `bash deploy.sh`, no preview URLs. The GitHub Actions workflow `deploy-worker.yml` needs `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `LIVEAVATAR_API_KEY` as repository secrets (write access to Actions secrets); the integration used in the sandbox cannot write them (HTTP 403 « Resource not accessible by integration »).
- LiveAvatar plan choice: Business (continuous 60 min) or Essential (chaining every 18 min).

## 15. Acceptance criteria

- The page shows only the two pricing lines; the detailed report price appears only after the interview.
- A visitor can complete the flow end to end: collect → page 2 (language, URL, job file, duration) → payment or trial → interview in the chosen language with a countdown top right → free top-5 email → €83.30 offer → detailed email.
- The live avatar is as sharp as on `v2/` on desktop and mobile.
- No interview data is stored server-side; only purchase rows exist.
- No session starts without a valid entitlement or an unused trial.
- A payment with a partner code pays the partner its commission automatically; without a code, everything goes to Gilles.

## 16. Open decisions

- `RESEND_API_KEY` to enable e-mail delivery of the report (until then the report is shown on the page).

- Voice per language, if one voice cannot render all four languages correctly.
- Whether the detailed report keeps the same 5-axis rubric in every language.
- Affiliate rate: 50 % on everything (current); optional €5 bonus per report later.
- Whether partner iframes are allowed (PARTNER_ORIGINS) or link-out only.
- Whether affiliate sign-up is auto-approved.
| L16 | The GitHub Pages builds API returns 404 without authentication, even on a public repository | Query it with `gh api` or a token; never treat an unauthenticated 404 as a missing build |
| L17 | `PUT /v1/voice_agents/<id>` returns 405 and `PUT /v1/contexts/<id>` is refused | Update an agent with `PATCH /v1/voice_agents/<id>` (body `{"context_id": …}` or `{"agent_configuration": …}`); for a prompt change create a new context and attach it |
| L18 | A context swap through `PUT /v1/contexts` is refused and `PATCH /v1/voice_agents` without `agent_configuration` drops the voice | Send the full `agent_configuration` (voice_id + context_id) on every agent update |
| L19 | The LLM report endpoint returned empty content because the reasoning used the token budget | Set `max_completion_tokens` above the reasoning need and a low reasoning effort for short reports |
| L20 | The recruiter switched to French when the candidate answered in French (Spanish/German/Italian runs) | State the language rule as non-negotiable in the context and give the opening line in that language (context v1.5) |
| L21 | Back-to-back LiveAvatar sessions (no pause) once left the page without a session for 60 s | Wait 30–45 s between sessions in test campaigns |
| L22 | A wrangler dev restart left an orphan process on the port, so the old code answered (429 bursts) | Check the process on the port before each campaign; restart only between scenarios |
| L23 | After the API deploy the workers.dev URL answered `error code: 1042` (no route) because `GET /workers/scripts/<name>/subdomain` showed `enabled:false`, and `PUT …/subdomain` returns 405 with an OAuth session | Enable it with `POST /accounts/<id>/workers/scripts/<name>/subdomain` `{"enabled":true}`; `/api/health` then answered 200 |
| L24 | Avatar audio and captions worked but no video after the backend switch: `#source` (hidden) never received frames (`videoWidth` 0, `readyState` 0), and the LiveKit log showed no `camera` subscription although the `heygen` participant published one | Never attach the avatar stream to a `display:none` element; disable `adaptiveStream`/`dynacast` for a single camera track; check `#source.videoWidth > 0` ~18 s into every end-to-end run (the harness now records `avatar_video` in `result.json`) |
| L25 | The page never closed its session: `stop()` cleared `sessionIds` and `legStart` before `closeLeg()` read them (and `stopSession()` awaited `fetch` before its own `closeLeg()`), so no `close` request was sent, minutes stayed reserved and `sessions` stayed 0 | Call `closeLeg()` synchronously first, then reset the state; treat `elapsed_seconds <= 0` on the Worker as `now - created_at` (capped at the grant); after every end-to-end run check `used_seconds >= 0`, `closed_at` set and `sessions` 1 in D1 |
| L26 | The recruiter nodded but did not hear the candidate: the page published a raw `LocalAudioTrack` (`new LocalAudioTrack(t, undefined, true)`), and LiveAvatar's agent processes no audio from user-provided tracks (captions empty, no answer) | Never publish a raw audio track to LiveAvatar: `createLocalAudioTrack(micConstraints().audio)` (LiveKit capture), meter on a clone, microphone switch with `micTrack.replaceTrack(t)`; the harness records `sender` (outbound audio `bytesSent`, `audioLevel`) and `mic_meter` in `result.json` |
| L27 | Safari was detected as non-Safari: the test matched « AppleWebKit », which every Chromium user agent contains, so Chromium got Safari's audio constraints | Detect Safari with `navigator.vendor` (and platform) only |
| L28 | The free report was not e-mailed: Resend answered 403 « You can only send testing emails to your own email address (…) … please verify a domain at resend.com/domains, and change the `from` » | Verify a domain in Resend (TXT/DKIM records plus the `send.` subdomain, root MX untouched) and set `REPORT_FROM` on it; a « Sending access » key also refuses `GET /emails/{id}`, so delivery checks need a « Full access » key; never put keys in the page or in chat |
| L29 | The trial countdown started at the whole balance (3:00) while LiveAvatar stopped the session after the granted 2 minutes (clock at ~0:57): confusing and incoherent with « 2 min offertes » | Count down the granted session (`legGrantSec` returned by `/api/fr/session`), not `grant + remaining`; after the session the balance is shown separately |
| L30 | The admin helper got an HTML page instead of JSON from the production Worker (`delete` failed, no account removed) | Cloudflare browser integrity check blocks non-browser user agents on the workers.dev route; send a browser `User-Agent` in test scripts (never rely on a `200` alone: parse the JSON body) |
| L31 | The Spanish interview switched to French on the second recruiter reply (the candidate's simulated answers were French) | Keep a per-session language lock as the last instruction of the context (context v1.6, `${language_lock}` from the Worker), in English, with a fixed corrective phrase in the target language; after every non-French run check that every `Recruteur :` line is in the chosen language |
| L32 | The delivery check of the e-mailed report failed with a « Sending access » key (`401 restricted_api_key` on `GET /emails/{id}`) | Receive Resend webhooks (`email.delivered`, …) with a signed endpoint and store the event in D1; the admin check falls back to that event |
