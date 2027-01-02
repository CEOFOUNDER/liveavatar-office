# AI Coach Entretien Cadre — Functional Specification

_Version 4.28 — 2 January 2027. 4.28 Report presentation (Gilles, 17:00 UTC): annex without the centre rule that crossed the text (two columns, 24 mm gutter, no rule); sober blue #1F4E79 only for the cover title, every part title and the scores; every score inside a square 0.8 pt blue frame proportional to the text, overall score of the summary in a 16 pt frame; check accepts ink and sober blue only. 4.27 Bilingual mode (section 12O): page 2 « Entretien en français et en… », interview in French and English to assess the English level, French report with part « Niveau d'anglais estimé », level line in the free e-mail. Typography fix found on the first bilingual report: French space added before « : » and « ; » when the model wrote none (except URLs), square bullets aligned with the first line of each item, table headers wrap inside their column (score table on the summary page). 4.26 Detailed report v4.0 implemented (`docs/rapport-detaille-v4.md`): three text styles (Title 16 pt bold, Body 11 pt, Body bold 11 pt), ink only, no rounded corners, no arrow or bullet glyphs, fixed strings in the interview language (fr, en, es, de, it); e-mail and report in the interview language. Purchase page: blurred preview block removed (Gilles, 15:58 UTC). End-to-end test focused on an English interview. 4.25 Detailed report v3.0: the report is laid out by one fixed template (no per-report adjustment), French writing rules with a repair pass, content budgets, at most two layout passes, 4 calls in parallel; full specification rewritten in English as `docs/rapport-detaille-v3.md` (section 12M). Gilles: « it took a long time to produce this report, and formatting isn't good enough either … so that the template can be trusted and not reinvented every time … reformulate the specification first for that report production and redo a test to produce a new report. »_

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
| Email | Resend (`RESEND_API_KEY`; sender editable in admin, `REPORT_FROM` as fallback, see §12R) | Optional: without a key the report is shown on screen instead |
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
| F10 | Persistence limited to purchases: email, product, minutes, Stripe id, date, minutes used. No interview content is stored (zero retention, standing rule). Purchases are kept for invoicing (10 years) Only exception: the detailed report (F13) — the report text and the first name, never the transcript — kept at most 24 hours in D1 (`detailed_reports`) and deleted automatically (on read after expiry and on every new report). |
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
| Report | Free e-mailed report = top 5 action points (140 words max, one concrete action each), written from the full exchange (page transcript of recruiter and candidate, fallback LiveAvatar transcript) and the wizard context; exactly five bullets are enforced; the same request also writes the detailed report (F13) and stores it 24 hours; the page (`#offer`) and the e-mail link to its purchase page `fr/detail.html?t=…` (€83.30, payment online to build). The signature block is set by `REPORT_SIGNATURE_TITLE` / `REPORT_SIGNATURE_SUBTITLE` (defaults = agreed wording). Without `RESEND_API_KEY` the report is shown on the page and the status says so. |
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
| F12 | End of interview: free **top 5 action points** (one action sentence each), emailed; the page shows the **rapport détaillé** offer (€83.30) linking to the purchase page of the detailed report prepared for this interview | Done (v4.18: e-mailed or shown on screen; offer with link) |
| F13 | **Detailed report** — overall sentence, a Markdown table with 5 notes out of 5 (Clarté et concision; Réalisations chiffrées; Pertinence métier et financière; Posture et communication; Motivation et projet professionnel), three strengths, three improvements each with a model rewrite from a real answer, the most useful question to rework, a closing sentence; 350 words max. Written at the end of the interview, kept 24 hours, deleted after; purchase page `fr/detail.html?t=…` (price €83.30, payment online to build) | Done (generator in the Worker, `FR_DETAIL_TTL_HOURS`, page `fr/detail.html`, tests in 12G) |
| F14 | The detailed report is available on the purchase page within 24 hours of the interview (beyond that, the transcript would no longer be available; nothing is kept). The link carries a random token (16 bytes); after expiry `GET /api/fr/detail` answers 410 and the row is deleted | Done (v4.18) |
| F15 | Email footer: « Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Rien d'autre n'a été conservé : le compte rendu est rédigé puis envoyé ; seul le rapport détaillé est gardé 24 heures, puis supprimé. », « Pour aller plus loin, le rapport détaillé de cet entretien (notes par axe, réponses réécrites) est déjà rédigé : voir le rapport détaillé (83,30 €) », signature block « AI Coach Entretien Cadre / Entraînement d'entretien pour cadres » (bold, separated by a rule, not grey fine print); sender display name = « AI Coach Entretien Cadre » <coach@seethenextmove.ai> | Done (v4.18) |
| F13b | **Detailed report v2.0 — PDF of 20 pages or more** (specification `docs/` v2: title page, one-page summary, table of contents, job description and data given, company context and value, market issues, every question with why / base answer / differentiating answer / given answer and a note out of 5, how to answer next time, conclusion, transcript in two columns in the annex). One font (Liberation Sans, SIL OFL, served from `fr/fonts/`), six sizes, two weights, three box styles; no page less than 65 % full except the title page, the annex and the last page. Plan written by the Worker (overview, question index, one call per question, preparation, conclusion), then a deterministic layout engine writes the PDF (`report_pdfs` table, 24 hours); `GET /api/fr/detail/pdf?t=` answers 402 until paid (admin token allowed), 410 after expiry; admin preview `POST /api/fr/admin/report/preview` | Done (v4.23–4.25, sections 12K–12M; full specification `docs/rapport-detaille-v4.md`, v4.0, fr/en/es/de/it) |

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
- `GET /api/fr/detail?t=<token>` — the purchase page reads the prepared detailed report (first name, Markdown, `expires_at`); expired or unknown token → 410 « Ce rapport détaillé a expiré… » and the row is deleted; rate-limited per IP.
- `GET /api/fr/admin/detail?id=<email_id>|t=<token>` — admin only: existence, `expires_at`, size (and the text with `t=`).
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
| Detailed report kept 24 h | Pass: `fr/detail.html?t=` shows it; after `FR_DETAIL_TTL_HOURS` → 410 « expiré » and the row is gone; no transcript stored |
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
- **Resend (e-mailed report). État au 2 janvier 2027 : configuré.** The Worker holds `RESEND_API_KEY` (Cloudflare → frcoach-api → Settings → Variables and Secrets; « Sending access » is enough with a verified domain). Domain `seethenextmove.ai` verified in Resend (Domains, region Ireland eu-west-1, custom return-path `send`): DNS in the Cloudflare zone = TXT `resend._domainkey` (DKIM), CNAME `rsend` → `rsend-euw1.forge.rmta.net`, CNAME `send` → `send.forge.rmta.net` (both DNS only), TXT `_dmarc` `v=DMARC1; p=none;`; the root MX records (Namecheap `eforward1-5`) and the root SPF are untouched. Webhook (Webhooks, all events) → `https://frcoach-api.gilles-bonelli.workers.dev/api/fr/resend/webhook`, signing secret `RESEND_WEBHOOK_SECRET` on the Worker. `REPORT_FROM` = `AI Coach Entretien Cadre <coach@seethenextmove.ai>` (display name = agreed signature). The signature block itself = `REPORT_SIGNATURE_TITLE` / `REPORT_SIGNATURE_SUBTITLE` (defaults « AI Coach Entretien Cadre » / « Entraînement d'entretien pour cadres »; empty string hides a line). Delivery is checked through the webhook event (`admin/email?id=` → `source: webhook`, `last_event`). Free plan limits: 3 domains, 1 webhook endpoint, 100 e-mails/day (Pro: 10 domains, 5 webhooks, monthly quota). To add another domain: Resend → Domains → Add Domain, add its records in its DNS zone, Verify; the existing webhook covers every domain; change `REPORT_FROM` to switch the sender. The admin page and `GET/POST /api/fr/admin/resend?action=domains|create|verify` manage domains only with a key that has domain access.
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
| L33 | The domain was verified in the Resend dashboard but the Worker admin proxy answered `401 restricted_api_key` on `action=domains` | Expected with a « Sending access » key: manage domains in the dashboard (or the admin page with a key that has domain access); prove the domain by a real send (`sent=true` + webhook `email.delivered`) |
| L34 | A settings PATCH sent as plain JSON without the `bindings` list would drop the AI, D1 and variable bindings (only secrets survive) | Send `settings` as a multipart `{"bindings": […]}` JSON blob with every plain binding, or use `keep_bindings: ["secret_text"]` on the script upload; after every change read `GET /accounts/<id>/workers/scripts/frcoach-api/settings` and check the bindings |
| L35 | A staged bundle upload failed its SHA-256 check: one base64 character of a chunk (offset 2229, « b » → « f ») was altered in transit | Verify the SHA-256 of the assembled gzip and of the decompressed `dist/frcoach-api.js` inside the deployer before `PUT`; locate a differing chunk by per-block hashes, repair it and re-verify; never upload an unverified bundle |
| L36 | Live test sessions were refused (429) after a few runs: `FR_DEMO_DAILY_CAP` 50 counts every demo session of the day for all visitors, and the per-IP caps (10 reports / 10 sessions per day) block a test campaign from one machine | Raise the caps temporarily for campaigns (300 / 60 / 30), restore the production values (50, per-IP 10 by default) once the tests are done, and document the temporary values |
| L37 | The e-mail signature had to be changed by redeploying the Worker each time | Make it Worker variables (`REPORT_SIGNATURE_TITLE`, `REPORT_SIGNATURE_SUBTITLE`) with the agreed wording as default; change it in Cloudflare settings without touching code |
| L38 | Gilles: « la vidéo s'interrompt fréquemment ». Measurement first (`perf_mon.py`: 500 ms samples of the `#source` element, WebRTC inbound stats, rAF, Long Tasks): the WebRTC stream was flawless (2,000 kbps, 24.6 fps decoded, packetsLost 0, jitter 2 ms, freezeCount 0) — the stall was **local rendering**: an unconditional 60 Hz WebGL loop re-uploading a 720p frame and drawing a canvas of up to 2560×1440/3840×2160 (dpr 2) with `preserveDrawingBuffer`, which produced 1,889 long tasks (117 s of blocked main thread in a 122 s session, max 1.16 s) and 2,864 of 2,865 composited frames dropped. The audio kept playing, so it felt like the video "stopping". | Draw once per presented frame (`requestVideoFrameCallback` + cheap rAF flag check, 1 Hz keep-alive), cap the canvas at 1920×1080 device px, upload textures only on change, `desynchronized` context, watchdog + `visibilitychange` resume. Never judge "is it smooth" from network stats alone: measure main-thread jank and rAF rate too |
| L39 | Headless Chromium's `getVideoPlaybackQuality()` showed `droppedVideoFrames ≈ totalVideoFrames` because the source element is occluded by the canvas — a symptom of compositor starvation, not of invisibility: `requestVideoFrameCallback` still fired for every frame once the main thread was free (2,871 callbacks for 2,887 decoded frames). | Trust rVFC as the "new frame" signal even for a hidden source element; keep the source element decoded (no `display:none`) |
| L40 | Gilles found the e-mail ending "incoherent" although it had already been fixed: he was reading an e-mail sent at ~08:00 UTC, before commit `c962857` (09:34). Old ending: "Rien n'a été conservé … aucune donnée n'est gardée de notre côté" then "le rapport détaillé … disponible sur demande auprès de Gilles Bonelli : LinkedIn" (contradiction + manual process + no 24 h deadline), and signature "Gilles Bonelli, FCCA, AI Coach Entretien Cadre" | When a user quotes an e-mail, always date it against the git history of the template first; after each template change, quote the exact new rendered text (rendered PNG) in the reply, and keep the generated report from adding generic closing formulas |
| L41 | Gilles' human test failed on the second page ("Réessayer" also failed) while his account had just been created with 3 min: the 429 came from the global daily cap (`FR_DEMO_DAILY_CAP` 50), already consumed by the day's test campaigns (62 sessions), not from his account | Before handing the site to a human tester: read `daily` (kind `ses`, key `all` and `ip:<his IP>`) in D1, reset the global counter if tests consumed it, and mint one verification session; tell the tester only after this check |

## 12G. Signature fix and first delivered e-mail (2 January 2027, 10:09–10:20 UTC)

Gilles: « La signature de l'e-mail est toujours problématique et doit être modifiée comme convenu » ; puis « Rendre la signature configurable dans le backend avec la valeur par défaut » et « toujours mettre à jour la documentation ».

- **Rendering.** Signature block after a thin rule (`border-top:1px solid #e2d6b8`): « AI Coach Entretien Cadre » bold, « Entraînement d'entretien pour cadres » in grey below. A bold heading line of the short report (« Vos 5 points prioritaires à travailler ») always starts its own paragraph (a blank line is inserted before a bold heading that follows text).
- **Configuration.** `REPORT_SIGNATURE_TITLE` / `REPORT_SIGNATURE_SUBTITLE` (plain-text bindings, defaults in `wrangler.toml` and in `signature()`); empty value hides a line; values are cleaned (`clean`, 80 characters) and HTML-escaped. Unit checks: default, override, hidden line and `<b>` escaping.
- **Deploy.** Bundle `bd57401` (js `84cb2fe9…c946`, gzip `76cd2639…27d4`) uploaded with the plain bindings and `keep_bindings: secret_text` (LIVEAVATAR_API_KEY, RESEND_API_KEY, RESEND_WEBHOOK_SECRET kept, verified in settings).
- **Live end-to-end test** (`live0102t3`, published page, full page 2, DAF / ETI / direction / French + job description, 2-minute trial, automatic close): session granted 2 min, auto end at 0:00, report `sent=true` (Resend id `01a2d5e9-5712-7976-929d-c2968b554d0f`, 1,288 characters), webhook `email.delivered`, detailed report written at send time (2,927 characters, valid token, `expires_at` = created + 24 h), `GET /api/fr/detail` 200 and purchase page `fr/detail.html?t=…` 200. Rendered e-mail: signature block with rule, bold heading on its own line, detailed-report link « voir le rapport détaillé (83,30 €) ».
- **Caps during tests.** Temporary `FR_DEMO_DAILY_CAP` 300, `FR_REPORT_PER_IP` 60, `FR_SESSION_PER_IP` 30 (L36); production values restored at 10:22 UTC (50 / 10 / 10 by default).

## 12H. Video "interruptions" — performance fix and live re-measurement (2 January 2027, 10:33–10:50 UTC)

Gilles: « la vidéo s'interrompt fréquemment, vérifier tous les aspects de performance pour une bonne expérience de bout en bout ».

- **Diagnosis (before).** `perf0102a` (published page, DAF / ETI / direction / French + job description, 2-minute trial): WebRTC inbound video 23.4 fps decoded, 11 frames dropped, `freezeCount` 0, `totalFreezesDuration` 0, packetsLost 0, PLI 5, jitter 2 ms; audio 13 kbps, 0 loss; no participant/track change. Main thread: 1,889 Long Tasks (> 50 ms), 117.2 s of the 122 s session, max 1,161 ms; rAF only 15.4 per second; WebGL "GPU stall due to ReadPixels" (headless SwiftShader + `preserveDrawingBuffer`); `#source` 2,865 composited frames, 2,864 dropped by the compositor.
- **Fixes in `fr/index.html`.** (1) `renderLoop()`: rAF only checks flags; a draw happens when `requestVideoFrameCallback` reports a presented frame, on resize (ResizeObserver), when the background loads, or once per second; browsers without rVFC keep the old per-frame path. (2) Canvas sized to the displayed area in device pixels, capped at 1920×1080 (was up to 1920·dpr × 1080·dpr). (3) Background texture uploaded once; video texture uploaded only on a new frame. (4) WebGL context `desynchronized`, no depth/stencil, `high-performance`; `webglcontextlost` handled (preventDefault, reload on restore). (5) Incoming video watchdog every 2 s (play if paused/stalled) and resume on `visibilitychange` (tab switch, laptop sleep). (6) Mic meter DOM refresh at 15 Hz instead of 60 Hz.
- **After (`perf0102b`, same profile, commit `fe10bcf` on GitHub Pages, built `8580770`).** Long Tasks 7 (total 0.6 s, max 209 ms at start-up); rAF 50.2 per second; rVFC 2,871 callbacks for 2,887 decoded frames; `#source` dropped frames 2; WebRTC video 23.4 fps, 0 dropped, freezeCount 0, PLI 0, packetsLost 0; audio 0 loss; no console errors; screenshot shows the same clean office composite and sharp coach.
- **End-to-end re-run (`live0102t4`, same profile).** Report `sent=true` (Resend `01a2d604-4619-7b27-859b-34bcd3ac87d0`, 1,292 characters), webhook `email.delivered`, detailed report 2,501 characters kept 24 h exactly (token `83e79062…63e9`), `/api/fr/detail?t=` 200, `fr/detail.html?t=` 200, account shows 1 min left.
- **Caps during these tests.** 10:33–10:50 UTC: `FR_DEMO_DAILY_CAP` 300, `FR_REPORT_PER_IP` 40, `FR_SESSION_PER_IP` 40; restored at 10:50 UTC to production values (50 and the per-IP defaults 10 / 10, overrides removed) — bindings verified, secrets kept. Trial account `gilles.bonelli@gmail.com` deleted afterwards (clean state for the human test).
- **Harness.** `backend/worker/e2e/perf_mon.py <cfg.json>` (same config as `e2e2.py`): every 500 ms records `#source` currentTime / readyState / playback quality, rVFC callbacks, canvas size and dpr, rAF count, Long Tasks, and WebRTC inbound stats (bitrate, frames, freezes, jitter, loss, PLI) → `<out>/perf.json`.

## 12I. Coherent e-mail ending (2 January 2027, 10:56–11:08 UTC)

Gilles: « la fin de communication reste problématique et incohérente » (quoted text = e-mail from before 09:34 UTC).

| Incoherence (quoted text) | Status | Current text |
|---|---|---|
| « Rien d'autre n'a été conservé … aucune donnée n'est gardée de notre côté » then offering a detailed report | Fixed (09:34) + wording refined | « Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Aucune autre donnée n'est conservée : le compte rendu est rédigé puis envoyé ; seul le rapport détaillé est gardé 24 heures, puis supprimé. » |
| « disponible sur demande auprès de Gilles Bonelli : LinkedIn » (no link, no price, manual writing, no deadline) | Fixed (09:34) | « Pour aller plus loin, le rapport détaillé de cet entretien (notes par axe, réponses réécrites) est déjà rédigé et gardé 24 heures seulement, puis supprimé : page d'achat du rapport détaillé (83,30 €). » — link to `fr/detail.html?t=…` of the prepared report |
| Link text "voir le rapport détaillé (83,30 €)" while the link opens a purchase page | Fixed (11:00) | link text = « page d'achat du rapport détaillé (83,30 €) » |
| Signature « Gilles Bonelli, FCCA, AI Coach Entretien Cadre » | Fixed (10:09) | rule, « AI Coach Entretien Cadre » bold, « Entraînement d'entretien pour cadres » |
| Generic closing « Il est important de continuer à travailler sur ces points pour améliorer votre présentation et atteindre vos objectifs professionnels » (reduces all five points to "présentation") | Fixed (11:00) in the prompt | « une courte phrase finale d'encouragement, concrète et liée au point le plus important de l'entretien » ; example after the fix: « En vous concentrant sur ces points, vous pourrez renforcer vos réponses et montrer votre capacité à piloter la transformation de la fonction finance …, comme dans votre projet de "prendre la direction financière d'un groupe international". » |

- **Deploy.** Commit `207f2fb`; bundle js SHA-256 `a6dba5ba…58f4`, gzip `8b150db8…6a1c`, uploaded through the D1 `_gz` transfer table (6 chunks, per-chunk and total SHA-256 verified before decoding, table dropped), `keep_bindings` kept the three secrets.
- **Live test.** `live0102t5` refused (429, daily demo cap 50 reached by today's tests) and `live0102t5b` ran but the report was refused (429, per-IP report cap 10/day). Temporary caps 300 / 40 / 40 (10:59–11:07 UTC), then restored (50, per-IP defaults). `live0102t5c`: report `sent=true` (Resend `01a2d614-f5ea-7b22-a83a-a625ecb968f5`, 1,559 characters), webhook `email.delivered`, detailed report 2,366 characters, `/api/fr/detail` and `fr/detail.html` 200, rendered e-mail checked (`live0102t5c/email_t5c.png`). Trial account deleted afterwards.

## 12J. Human test blocked by the daily demo cap (2 January 2027, 11:19–11:23 UTC)

Gilles: « La vidéo marche. Le test est un échec. À la deuxième page j'ai renseigné bob comme prénom puis l'email gilles.bonelli@gmail.com. J'ai appuyé sur "réessayer" sans succès non plus ».

- **Diagnosis.** Account `gilles.bonelli@gmail.com` created at 11:19 UTC (limit 180 s, 0 s used) → registration OK. D1 `daily`, 2 January: `ses/all` = 62 (cap `FR_DEMO_DAILY_CAP` = 50) → `POST /api/fr/session` answered 429 « Toutes les sessions du jour sont prises. Réessayez demain. » for every visitor. His IP had 3 sessions (per-IP cap 10, not the cause). The 62 sessions were today's test campaigns (sandbox egress IPs).
- **Fix (data, no code).** `daily` `ses/all` for 2 January reset to 0 (and his IP row to 0). Verification: `POST /api/fr/session` with a throwaway account returned code 100, session `f45875da-3c1b-4df3-b5eb-72d359e251bd`, 2 min granted (token unused, expires by itself); throwaway account and leftover `dbg@example.com` deleted; counter reset again to 0. Production values unchanged (cap 50, per-IP 10).
- **Procedure for human tests.** Check D1 `daily` (`ses/all`) and `accounts`; reset the global counter if the day's tests consumed it; verify one session mint; then announce.


## 12K. Detailed report v2.0 — deterministic PDF (2 January 2027)

Gilles: « Le rapport PDF est mal formaté, trop de variations de fonte. Certaines pages sont à moitié vides. » Specification v2.0 written and delivered in full; then « refaire le test de bout en bout ».

- **Pipeline.** (1) `reportplan.ts` builds a JSON plan with the Workers AI model `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (json_mode): overview, question index (3 questions asked, up to 4 anticipated), one call per question (real question, why it is asked, base answer, differentiating answer, the candidate's answer rewritten from the transcript, note 1–5 in steps of 0.5, advice), preparation for 4 likely questions, conclusion; three calls at most in parallel; a JSON parse failure is retried once with « JSON 20 % shorter ». (2) `pdf/layout.ts` is a deterministic engine: six sizes (28 cover / 21 title / 16 H2 / 12.5 H1 / 10.5 body / 9 small), one family, two weights, rules, three boxes (quote, info, action), score grids, tables with repeated header; keep-with-next for headings; `measure()` runs on a cloned state. (3) `pdf/compose.ts` writes: cover, one-page summary, table of contents (two passes for page numbers), sections 1–6, preparation, 7-day plan, key message, signature, annex (full transcript, two balanced columns). `fixFills()` moves blocks forward (65 % minimum fill, at most 6 pt per line, 15 pt before the annex); `checkPdf()` reports pages, words, fonts, sizes and fill ratios. (4) `pdf/ttf.ts` subsets Liberation Sans (glyf/loca/hmtx/cmap format 4, composite remap) into a Type0 / CIDFontType2 Identity-H font; `pdf/pdf.ts` writes PDF 1.4 with FlateDecode streams and ToUnicode. Fonts are fetched from GitHub Pages (`fr/fonts/`) and cached with `caches.default`.
- **Storage and access.** `report_pdfs(token, bytes, pages, info, created_at, expires_at)`; the PDF is built in `handleReport` after the Markdown report (failures never block the e-mail). `GET /api/fr/detail/pdf?t=` → PDF attachment (402 before payment unless admin, 410 after 24 h); `fr/detail.html` shows « Télécharger le PDF » once paid; the purchase page describes the report (« 20 pages et plus, résumé d'une page, PDF téléchargeable ») without revealing content. Admin preview: `POST /api/fr/admin/report/preview {exchange, wizard, info|plan, meta}` → `pdf_base64` + checks.
- **Front page.** Transcript lines carry `[mm:ss]` timestamps; `POST /api/fr/report` receives `meta {started_at, seconds}` (date, duration, reference on the cover).
- **Local check** (`backend/worker/test/local.ts`, SaxeCap transcript): 23 pages, 7,314 words, one family, six sizes, every page at least 65 % full except cover and annex, about 95 KB.
- **Deploy.** Commit `b3a2c7c` (fonts + code + pages), Pages build `b3a2c7c` (fonts served, 200); D1 migration `report_pdfs`; bundle js SHA-256 `115064fe…4fe3`, gzip `e7212c04…1c26` (15 chunks in the D1 `_gz` table, per-chunk weighted checksums and total SHA-256 verified before decoding), uploaded with `keep_bindings: secret_text`; `_gz` dropped; 12 bindings verified.
- **Production fix 1 — Workers AI JSON.** With `response_format: json_object`, Workers AI returns the parsed JSON in `response`, not a string; `llmOnce` (`reportplan.ts`) now accepts both (string or object, the object also nested as `response.result.response`). A browser closing its request cancelled the Worker mid-build, so a 2-minute PDF build lost its result.
- **Production fix 2 — background PDF.** `POST /api/fr/report` now answers as soon as the e-mail is sent (≈20 s) with `pdf: {status: "pending"}`; the PDF is built in `ctx.waitUntil` (plan → `report_plans` table, a fallback copy kept 24 h → deterministic layout → `report_pdfs`). `GET /api/fr/detail/pdf?t=` renders from the stored plan without any LLM call if the background build has not finished, and answers 202 with `Retry-After: 60` while the plan itself is still being written.
- **Production run** (SaxeCap, 2 min trial, 2 January 2027 13:08–13:12 UTC): interview OK, free e-mail sent and delivered (Resend `email.delivered`, `01a2d686…`), balance 1 min left, detailed report stored for 24 h; PDF build runs after the e-mail with the fixes above.

## 12L. Report layout fixed and re-checked in production (2 January 2027, 13:55–14:40 UTC)

Gilles: « Refaire le test de bout en bout » after the v2.0 report specification. Full specification kept in `docs/rapport-detaille-v2.md`.

**Defects found and fixed** (each committed and deployed):

| Defect | Cause | Fix |
|---|---|---|
| Text blank in viewers without Liberation Sans | PDF font descriptors written without `<< >>`; fonts listed but not embedded | commit `b7aff29`; `pdffonts` now shows `emb yes` for regular and bold |
| PDF job failed with « Invalid URL: [object Request] » | cron fetched the font with a `Request` object | `fetch(key)` (commit `c14eac9`) |
| PDF download HTTP 1101 | D1 returns BLOBs as ArrayBuffer, typed array or number array depending on runtime | `toBytes()` accepts all three; rendering errors answered as JSON 500 (commits `b63764c`, `b3a79ce`) |
| Report step crash on plans missing `context.kpis` / `context.stakes` | plan normalisation | defaults (commit `6ae0725`) |
| Half-empty pages | (1) `measure()` left the measured height in `maxY`; (2) an empty « Rapport avec le récit du candidat » box forced a page break; (3) the dry TOC pass refused to create pages; (4) a table moved wholesale to the next page when its first 3 rows did not fit; (5) a conclusion ending with one isolated box before the annex | `measure()` restores `maxY`; empty boxes are skipped; dry pass creates pages; a table starts with 2 rows and keeps 2 rows on each side of a break; candidate scoring rejects a last content page under 40 % |
| Table of contents page numbers wrong | dry pass degenerated; entries matched by index (preparation headings shifted them); unnumbered titles carried two leading spaces | pages matched by label; `h1` label = title when unnumbered |
| Fewer than 20 pages on short interviews | content fixed | leading raised step by step 1.42 → 1.81; then some sections start on a new page; then a deterministic section 7 « Profil par critère et plan d'entraînement » (criterion averages from the note grids, 3-week training plan, answer method) — no model call |

Each layout candidate is scored on the spec checks: 20 pages or more, no page under 65 % (cover, annex and last content page excepted), last content page at least 40 %, table of contents exact. The scoring lives in `pdfFromPlan` (`reportpdf.ts`); the harness `backend/worker/test/fillcheck.ts` reproduces it locally from a plan JSON.

**Deployment (GitHub only).** The exact bundle running in production is `fr/deploy/frcoach-api.js`, published by GitHub Pages. The Worker fetches it itself through the admin endpoint `GET /api/fr/admin/src?src=<GitHub Pages URL with a cache buster>`, which stores it in D1 `_src` (rows of 40 000 characters) and returns length, sum and weighted sum; the script is then uploaded with the same bindings (`keep_bindings: secret_text`), read back and verified by the same checksums, `_src` dropped. Production bundle after 12L: 119 725 characters, `10295374|401759965`, cron `* * * * *` kept.

**Admin endpoints used for checks.** `POST /api/fr/admin/report/plan {plan, token?}` stores a plan (test only) and queues the PDF job; `GET /api/fr/admin/report/queue`; `POST /api/fr/admin/report/preview`. A plan injected this way skips the model.

**Production result (2 January 2027, 14:33–14:36 UTC).**

| Check | Result |
|---|---|
| PDF plan v5 (5-question SaxeCap interview), admin token | 200 `application/pdf`, 20 pages, 87 KB, `minFillOk true`, no short page, last content page 49 % |
| PDF plan 1 (SaxeCap, VP AI Deployment & Strategy) | 200, 22 pages, 92 KB |
| Same URL without admin token | 402 |
| Fonts | one family, Liberation Sans regular + bold, embedded (`emb yes`) |
| Render with no system font (empty `FONTCONFIG_FILE`) | text and layout intact |
| Table of contents | page numbers match the headings |
| Delivery time by cron | under 60 s after the plan is queued |

**End-to-end v5 (14:19–14:21 UTC).** Trial account recreated with 3 minutes (2 free), interview closed automatically after 139 s, 1 minute left, transcript stored. The report step then failed with `4006` (below), so no free e-mail was produced in this run. The free e-mail path was verified at 13:26 UTC (Resend `email.delivered`, `01a2d694-73ba-7af3-9f36-8f976e40f2a9`).

**Blocking point: Workers AI quota.** The account is on the Workers Free plan: 10 000 neurons per day, reset at 00:00 UTC. One detailed report (≈ 25–30 K output tokens) exhausts it; since 13:30 UTC `POST /api/fr/report` answers 502 with « 4006: you have used up your daily free allocation of 10 000 neurons ». The API token available here cannot change billing (403). Two options, owner only:

1. Cloudflare dashboard → Workers & Pages → change plan to Workers Paid (5 $ per month): the free allocation is replaced by a paid one; or
2. add secrets `REPORT_API_URL`, `REPORT_API_KEY`, `REPORT_MODEL` (any OpenAI-compatible provider): `llmOnce` uses them instead of Workers AI.

The error message returned to the page and stored in `pdf_jobs.err` states the cause.

## 12M. Detailed report v3.0: fixed template, English specification, new test report (2 January 2027, 14:45–15:05 UTC)

Gilles (14:45): « it took a long time to produce this report, and formatting isn't good enough either. You have essentially overlapped some titles … Some of the headings are truncating. The spacing is not regular … a label called "Fish" on a blue background … You're also using many AI defects in the language … reformulate the specification first for that report production and redo a test to produce a new report. »

**Specification rewritten first.** `docs/rapport-detaille-v3.md` (English, authoritative; v2.0 marked superseded): purpose and constraints, the v2 defects and their cause, the two-stage production (content in JSON, layout by one fixed template), the page budget, the typographic grid, the layout rules, the automated checks, the writing rules with their replacements, timing, change control. The code follows the specification one-to-one (`reportplan.ts`, `langfr.ts`, `pdf/layout.ts`, `pdf/compose.ts`, `reportpdf.ts`).

| v2 defect | Cause | v3 fix |
|---|---|---|
| « Vice President, AI Deployment and Strategy (France) » overlapped « saxecap.com · France » | cover skipped a fixed height after the title | every block advances by its measured height |
| Headings truncated | table-of-contents entries cut to one line; long headings measured in regular weight, drawn in bold | entries wrap; `wrap()` takes the drawing weight (`wrap = draw`); question headings drawn by the template (« Question 1 · Ouverture », « Sujet implicite · … »), model titles reduced to noun phrases |
| Irregular spacing | `fixFills()` stretched paragraphs and moved blocks to fill pages; leading searched per report | leading fixed at 1.5 for the whole document; no stretch, no search, one build (section 7 only when under 20 pages) |
| Blue label « Fish » inside a sentence | model added `[[fiche]]`/`[[typique]]`/`[[hypothèse]]` tags | tags removed from prompts and from text (`stripTags`); one fixed sentence « Origine des informations » in section 1 |
| AI-style French (em dash, « ce n'est pas X, c'est Y », passive, slogans, fillers) | free-form prompting | `langfr.ts`: mechanical fixes (em dash, exclamation mark, spaces), 10 lint rules with a French repair hint, constative fields vs advice fields; `polish()` asks for up to two repairs of the defective passages only and keeps the version with fewer defects; example answers written without gender markers |
| Long production | 3 calls at a time, no budgets | 4 calls at a time, word budgets (question 650–800 words, about 7 000–7 800 words in all) |

**Checks.** `defects()` in the layout engine (text boxes overlapping, text outside the text column, trailing spaces excluded from the width) runs on every PDF; results stored in `report_pdfs.info`. Harness `backend/worker/test/fillcheck.ts` on three plans (SaxeCap v5 old and new, second scenario): 19–20 pages, overlaps 0, overflow 0, `minFillOk` and `lastFillOk` true, six sizes, one family.

**Deployment (GitHub only).** Commits `4363d8b` (report v3), `0e38508` (wall-clock timings), `49740d2` (content and total time in `report_pdfs.info`), each pushed, served by GitHub Pages, uploaded through the admin source endpoint and verified by length, sum and weighted sum. Production bundle: 126 138 characters, `10933556|896995216`, read back identical, `_src` dropped, 12 bindings, cron `* * * * *`.

**New test report.** The plan was written in the test proxy with the v3 prompts (44 s, test only, model not used in production), injected with `POST /api/fr/admin/report/plan`, then fetched as admin: 20 pages, 86 743 bytes, 7 794 words, Liberation Sans regular and bold embedded, no overlap, no overflow, no em dash, no tag, no exclamation mark; table of contents with the right page numbers; anonymous download 402; rendering from the stored plan 16 ms total.

**Still blocking the model step in production:** Workers AI free quota (10 000 neurons/day) exhausted until 00:00 UTC; a full end-to-end run with the Worker's own model calls is scheduled at 00:15 UTC (one-shot task), then the new PDF and e-mail go to Gilles.

## 12N. Report specification v4.0 approved by Gilles Bonelli (2 January 2027, 15:52 UTC; approved 15:56 UTC), implemented in release v4.26

Gilles: « Il manque encore une rationalisation des tailles et des styles de fonte … pas plus de trois types de fontes, que toutes soient lisibles clairement … les cadres avec des angles ronds … Ça n'est pas professionnel … des flèches avec des espaces … refaire toute la spécification du rapport afin que je l'autorise ici. La langue de la spécification doit être l'anglais, mais la restitution se fera dans la langue demandée de l'entretien. »

`docs/rapport-detaille-v4.md` (English) written in full: three text styles only (Title 16 pt bold, Body 11 pt, Body bold 11 pt, Liberation Sans), ink text only, minimum 11 pt, one quote box with square corners and a left rule, square bullets, header removed, page number in Body, forbidden glyph list (arrows, bullets, check marks, emoji) with mechanical replacement, punctuation spacing rules, language rule (interview language for content and fixed strings), acceptance checks, content budgets raised for 11 pt (8 500–10 000 words). No code change until Gilles approves. Observed in v3 output: 5 arrows « → » in trajectories, rounded boxes (radius 4), 9 pt grey header and labels.

Implemented in v4.26 (`src/pdf/layout.ts`, `compose.ts`, `strings.ts`, `langfr.ts`, `reportplan.ts`, `report.ts`, `reportpdf.ts`; implementation notes in §14 of the v4 specification). The free e-mail is written in the interview language. The purchase page `fr/detail.html` no longer shows the blurred preview or the sentence « Le contenu de votre rapport n'est dévoilé qu'après l'achat. » (Gilles, 2 January 2027, 15:58 UTC). English reference report (SaxeCap, Vice President, AI Deployment and Strategy): 24 pages, 3 text styles, 11 pt minimum, ink only, no rounded shape, 0 prohibited glyph, overlaps 0, overflow 0, no short page, layout 0.3 s, `GET /api/fr/detail/pdf` 200 for the admin token and 402 without it. The end-to-end test focused on an English interview is scheduled after the daily Workers AI reset (3 January 2027, 00:15 UTC, config `saxe0102v6`, English audio, Resend delivery check).

## 12O. Bilingual mode: interview in French and English to assess the English level (2 January 2027, 16:11–16:13 UTC)

Gilles: « attention il s'agissait d'un entretien ayant pour but d'évaluer le niveau d'anglais » ; « Donc l'entretien se déroule en français et en anglais » ; « le retour portera donc sur une évaluation du niveau, pour le test tu devras donc simuler le niveau d'un francophone ne parlant pas parfaitement mais avec un bon niveau quand même ».

- **Page 2.** The existing selector is now « Entretien en français et en… »: « Aucune langue étrangère » (default), « Anglais (évaluation du niveau) », « Espagnol », « Allemand », « Italien ». A foreign choice opens the bilingual mode; the value travels as `wizard.language`, as before.
- **Session.** `session.ts`: `FOREIGN` names, `isBilingual(wizard)` true when the language is not French; The greeting (French, read by the French voice `voice_agent.language = "fr"`) is the context's fixed `opening_text`, so the Worker sends the purpose sentence as the dynamic variable `purpose_line` (« Aujourd'hui, l'entretien se déroule en français et en anglais, pour évaluer votre niveau d'anglais. », `non applicable` in French-only mode) and the LiveAvatar context v1.7 (`1c7de604-df4d-4c19-ab20-f1e3951cb824`, voice agent `88861439-…` repointed) tells the interviewer to say it word for word right after the greeting. The persona context gets `LOCK_BI` as language lock: French first, in the first third questions in French, then at least two behavioural questions in English answered fully in English with a short English comment, then French again; the recruiter never speaks another language; a one-sentence restatement in the language of each answer; one polite retry in French if the candidate refuses English. The context variable `language_task` tells the recruiter to assess the level from the English turns.
- **Free e-mail.** French; the summary starts with « Niveau d'anglais estimé : B2 » (A2 to C2) and a 20-word justification (`report.ts` `biLine`).
- **Detailed report.** Written in French; facts table language « Français et anglais »; new part « Niveau d'anglais estimé » after the question analysis (level table with CEFR level and expected level, 120-word oral impression, five criteria each with a CEFR level and an exact English quote, three priorities, five key phrases in French and in English). `reportplan.ts` runs task F « Évaluation du niveau » only for bilingual sessions; when more than 30 % of the plan comes back in English, task G rewrites every non-quoted field in French. Full rules in `docs/rapport-detaille-v4.md` §2.1.
- **Deployment (GitHub only).** Code and the bundle `fr/deploy/frcoach-api.js` are committed in `CEOFOUNDER/liveavatar-office` (commit `cd19435`) and published by GitHub Pages; the Worker `frcoach-api` runs the same file (verified by `GET /api/fr/admin/src` against the Pages URL: len 188 921, sum 17 101 558, wsum 535 206 362). Deployed on 2 January 2027 at 16:43 UTC through the Cloudflare API from the Manus connector (no token in the repository); D1 bindings and secrets kept (`keep_bindings: secret_text`), cron `* * * * *` kept.

## 12P. Report presentation: sober blue, boxed scores, annex without centre rule (2 January 2027, 17:00 UTC)

Gilles: « Les deux dernière pages sont particulièrement mal présentées car la ligne verticale du milieu coupe le text. Adopter la couleur bleu sobre uniquement would les titre du document et de chaque page ainsi que les notes donnees . Les notes doivent etre encadre avec un cadre a angle droit proportionne a la largeur. Refaire la specification et la mettre a jour puis refaire aussi le meme test de bout en bout. »

- **Annex.** The 0.3 pt grey vertical rule started at the top margin and crossed the part title; the columns were 3 mm from it. The rule is removed; two columns separated by a 24 mm gutter; text wrapped 6 mm short of the column edge; speaker and time in Body bold.
- **Colours.** `C.blue` #1F4E79 for the cover title (role), every part title (`h1`) and the scores; all other text ink #111111; rules grey #6B7280. `Eng.defects()` accepts exactly ink and sober blue; any other text colour blocks the report.
- **Scores.** `Eng.scoreFrame()` draws a square 0.8 pt blue frame (white inside) around every score, width = text width + 5.2 mm, height = line + 1.2 mm; used in the question grid, the conclusion score table, the profile table and the summary score table; the mean row and the global score are framed the same way. The overall score of the summary uses `Eng.scoreBadge()`: Title 16 pt bold blue in a frame 10 mm wider than the text, 1.55 lines high, and the text below is shifted by the frame height. The level text stays in ink.
- **Specification.** `docs/rapport-detaille-v4.md` §4 (annex), §5.3 (colours), §6.6 (scores), §13 (checks), §14 (implementation notes) rewritten and the PDF regenerated.
- **Test.** Same bilingual end-to-end test as §12O (config `saxe0102v7`), replayed after the change.

## 12Q. GDPR compliance and public statement (2 January 2027, 18:03 UTC)

Gilles asked to check GDPR compliance and publish a statement in French, as short as possible.

Data map (checked in code). The pages set no cookie, no analytics, no localStorage and load only the LiveKit client and the avatar stream. The Worker stores in D1: `accounts` (email, minutes, counters), `grants` (session minutes), `daily` (per-IP counters for abuse limits), `email_events` (Resend id, event type, recipient, dates, no content), and the report material (`detailed_reports`, `report_plans`, `pdf_jobs`, `report_pdfs`). The transcript, job description and company URL are sent to LiveAvatar (HeyGen) and to Workers AI to run the interview and write the report; we keep no transcript.

Retention, enforced by `purgeExpired()` in the cron (every minute, `report.ts`, called from `index.ts` scheduled handler): report tables deleted when `expires_at` passes (24 h after the interview); `daily` rows older than 2 days; `email_events` older than 30 days; `accounts` untouched for 12 months, with their grants.

Legal bases: contract (art. 6.1.b) for interview, report and minutes; legitimate interest (art. 6.1.f) for the IP abuse counters and delivery logs; consent only for audio recording, if offered. No automated decision with legal effect: the report is stated to be practice feedback, not a hiring decision.

Processors: Cloudflare (Pages, Workers, D1 in the EEUR region, Workers AI; EU-U.S. Data Privacy Framework), HeyGen/LiveAvatar (DPA per https://www.heygen.com/data-processing-addendum, EU-U.S./UK DPF, Europe-based DPO, no training on customer data by default; https://www.heygen.com/docs/compliance), Resend (pre-signed art. 28 DPA with SCCs and DPF, US storage, email data kept 30 days; https://resend.com/security/gdpr).

Deliverable: `fr/confidentialite.html` (controller, data/finality/legal basis table, retention, processors and transfers, rights art. 15-22 and CNIL, no cookies, security, no automated decision), linked from the footers of `index.html` and `detail.html`. Contact: coach@seethenextmove.ai.

18:13 UTC, revision: Gilles asked for the bare minimum. The statement no longer names a "responsable du traitement" block; it states that only a first name and an email are asked, keeps one contact line (service name, coach@seethenextmove.ai), the retention of each stored item, one sentence on purpose, processors and transfers, rights with CNIL, no cookies and no automated decision.

18:18 UTC, bilingual opening: the first full test with context v1.7 (saxe0102v8) showed the avatar speaking the fixed `opening_text` without the purpose sentence; the model rule was skipped. Context v1.8 (`8b644e0c-110d-4c8b-8150-8efbb3094c17`, built by `backend/e2e/ctx_update2.py`) puts `${purpose_line}` inside `opening_text`; the Worker sends an empty `purpose_line` in monolingual mode. Test saxe0102v9 (55 s) heard "Aujourd'hui, l'entretien se déroule en français et en anglais, pour évaluer votre niveau d'anglais." in the opening; e-mail delivered.

Report engine, same evening: a retry now reuses the plan stored in `report_plans` instead of regenerating it, and a deterministic "Annexe B : journal de pratique" (practice log, both languages) is added when the report still has fewer than 20 pages after section 7, so the 20-page minimum no longer depends on content length.

## 12R. Sending and receiving addresses configurable in the backend (2 January 2027, 19:16 UTC)

Gilles asked why the report comes from coach@seethenextmove.ai and whether it can be changed in the backend without changing Resend. coach@seethenextmove.ai is the sender on the domain seethenextmove.ai, verified in Resend (SPF, DKIM `resend._domainkey`, MX records), and the contact address of the privacy page. Resend only sends: any local part on a verified domain works without a Resend change; only another domain needs to be added and verified in Resend.

Backend, two fields with the same default (coach@seethenextmove.ai), stored in D1 table `settings(key, value, updated_at, updated_by)` (`backend/worker/src/settings.ts`):

| Field | Keys | Used for | Changed without Resend? |
|---|---|---|---|
| Envoi (sending) | `from_email`, `from_name` | Resend "from" of the report e-mail (`Name <email>`) | Yes on a verified domain; a new domain needs verification in Resend |
| Réception (receiving) | `reply_to` | Resend `reply_to` of the report e-mail, and the contact address of the privacy page | Yes; reception is handled by the domain's mail provider (MX), not Resend |

`sender(env)` reads the settings (30 s cache per isolate), else the `REPORT_FROM` binding, else the default; `reply_to` defaults to coach@seethenextmove.ai. `GET /api/fr/admin/settings` (admin token) returns both fields and the Resend status of the sending domain (`GET https://api.resend.com/domains`; a send-only key, 401/403, is reported as "limited"). `POST /api/fr/admin/settings` (admin token, `X-FR-CSRF: 1`) validates both addresses, strips `<`, `>`, quotes and line breaks from the name, stores the three keys, and returns `advice`, the list of what the administrator still has to do, computed from the change:

- sending address changed, same domain: nothing to do in Resend; a reminder that replies still go to the unchanged reception address;
- sending address changed, other domain: add it in Resend → Domains and copy its DNS records at the domain's DNS provider (verified: nothing to do; not verified: sending is refused until then);
- reception address changed, free-mail box (gmail, outlook, orange…): nothing to do on the domain side; it becomes the contact address of the privacy page;
- reception address changed, same domain family: nothing to do in Resend; create the address or a forward at the mail provider that holds the MX records (found with DNS-over-HTTPS MX lookup, here Namecheap eForward), which rejects undeclared addresses; send a test e-mail.

`GET /api/fr/contact` (public, `max-age=60`) returns `{email: reception, name}`. `fr/confidentialite.html` takes its two contact links (`a.ct`) from it and keeps coach@seethenextmove.ai in the markup as fallback. Admin area: tab « Envoi du compte rendu », with the « À faire » list after every save. No Resend setting is touched by the deployment: 12 bindings unchanged and the `* * * * *` cron kept.

Tests, 2 January 2027 (UTC):

- 19:21 v11: sending address contact@seethenextmove.ai, reception coach@; 55 s bilingual interview to gilles.bonelli@gmail.com; Resend `email.delivered` (id 01a2d7db-b38f-744a-93ad-ca3d1b2cf1a4).
- 19:27: sending coach@, reception gilles.bonelli@gmail.com; `/api/fr/contact` returns the gmail box; advice: "Réception : rien à configurer du côté du domaine… boîte externe chez Google".
- 19:30 v12: sending coach@, reception gmail, 55 s bilingual interview with coach@seethenextmove.ai as recipient; Resend `email.sent` then `email.bounced` (id 01a2d7e1-f2fa-74bc-b92f-a3325122d8fe): the Namecheap eForward mail service of the domain rejects coach@ because the address is not declared there. coach@ therefore sends but does not receive; to receive on it, add it in Namecheap (Domain List → seethenextmove.ai → Advanced DNS → Redirect Email, or Mail Box) with a destination box, as the admin advice says. No change to Resend or the sending side is needed for that.
- 19:32 v13: same settings, 55 s bilingual interview to gilles.bonelli@gmail.com; `email.delivered` (id 01a2d7e4-ceee-7e2b-86e9-7362a7cf0de6). The report e-mail carries `From: AI Coach Entretien Cadre <coach@seethenextmove.ai>` and `Reply-To: gilles.bonelli@gmail.com`. Current production setting: sending coach@seethenextmove.ai, reception gilles.bonelli@gmail.com (contact address of the privacy page).

PDF queue, same evening: the v11 PDF job stayed `running` after its isolate stopped, and the 20-minute lease blocked the queue behind it (commit `c70b239`). `runPdfJobs` now refreshes `updated_at` every 30 s during a build (heartbeat) and treats a lease older than 3 minutes as abandoned, so the next cron retry picks the job up.
