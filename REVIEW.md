# AI Coach Entretien Cadre — quality review (2 January 2027)

Scope: live tests on the published page https://ceofounder.github.io/liveavatar-office/fr/ with the production Worker (`frcoach-api`, bundle `36fab98e…6f10`) and the standard trial account `gilles.bonelli@gmail.com`. Full detail in `docs/AI-COACH-SPEC.md` (sections 12F and 7G).

## Verdict

| Area | Verdict | Evidence |
|---|---|---|
| Microphone heard by the avatar | **OK** | Nine interviews (07:21–07:48 UTC) plus four later runs: the recruiter acknowledged every answer, asked follow-ups and closed with a conclusion; simulated mic recorded as outbound audio (`sender`). |
| Interview discussion, context-dependent | **OK after fix** | One interview per job type (DAF, DG, commercial EN, DRH with job description, transformation with company URL, DSI/CTO DE, operations ES, industrial FR, other executive role). Questions followed the role, seniority, company type and language. Defect: the ES run switched to French on its second reply; fixed with a per-session language lock (context v1.6), re-tested live in Spanish. |
| Short e-mail report (top 5) — content | **OK** | 1,127–1,415 characters, French, exactly five priorities, consistent with the transcript. |
| Short e-mail report — delivery | **KO (blocked by Resend key)** | Every send refused: « You can only send testing emails to your own email address (gilles.bonelli@seethenextmove.com) … please verify a domain ». Reception cannot be checked until a domain is verified in Resend or a « Full access » key is installed. The report is shown on the page in the meantime. |
| Detailed report | **OK (content), not e-mailed** | Longer structured report generated on request; same Resend restriction applies. |
| Duration choice (7G) | **OK** | Default trial 2 min; 15/30/60 min only with enough balance; otherwise the pricing proposal (Membre 200 min/mois, 149 €/mois, sans engagement, annulable à tout moment) appears; 15-minute session counted 15:00 → 14:41 then refunded; trial on a credited account refunded. |
| Countdown | **OK** | Follows the granted session (2:00 or the chosen duration); stops at the session end. |
| Balance and admin | **OK** | Account deletion removes minutes, next visit recreates 3 min (2 free); only `gilles.bonelli@seethenextmove.com` (1,780 min) remains in production. |
| GitHub-only publishing | **OK** | Page and Worker source in `CEOFOUNDER/liveavatar-office`; Pages builds verified by `tools/docs_sync.py` (19/19 checks). Worker deploys currently via the Cloudflare API from the verified bundle; Workers Builds still to be connected by the owner (section 14). |

## Ready for human testing

Not yet: the e-mailed report cannot reach `gilles.bonelli@gmail.com` (or any visitor) until Resend has a verified domain or a full-access key. Everything else passed on the published page. Once that is done, one live interview with a real microphone confirms the e-mail end to end.
