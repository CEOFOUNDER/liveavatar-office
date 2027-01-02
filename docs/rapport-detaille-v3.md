# Specification: detailed interview report (v3.0)

Status: superseded on 2 January 2027 by `rapport-detaille-v4.md` (draft submitted for approval, 15:52 UTC). Kept until v4.0 is approved. Supersedes v2.0 (`rapport-detaille-v2.md`). Text of the report: French. This specification: English.

Scope: the PDF report attached to the end-of-interview e-mail (link valid 24 hours). Implementation: `backend/worker/src/reportplan.ts` (content), `backend/worker/src/langfr.ts` (writing rules), `backend/worker/src/pdf/layout.ts` and `compose.ts` (template), `backend/worker/src/reportpdf.ts` (assembly). The specification and the code change together; one never changes without the other.

## 1. Purpose and fixed constraints

The report gives a finance or management executive a precise, usable review of one practice interview: what the employer looks for, why each question is asked, a base answer, an answer that sets the candidate apart, what the candidate actually said, a score, and what to do if the question comes back. It ends with a conclusion and a seven-day preparation plan.

Fixed constraints:

| Constraint | Value |
| --- | --- |
| Minimum length | 20 A4 pages |
| Summary | exactly one page (cover excluded) |
| Language | French, vouvoiement |
| Format | PDF, fonts embedded, A4 |
| Content of pages 1-2 | cover, then the one-page summary; table of contents follows |
| Retention | 24 hours, then deleted |
| Delivery | e-mail with a link to the PDF |
| Disclaimer | practice feedback, not a recruitment decision (last page) |
| Signature | « AI Coach Entretien Cadre · Entraînement d'entretien pour cadres » |

## 2. Failures observed in v2 and the decisions that fix them

| Observed defect (report v2, 2 January) | Cause | v3 decision |
| --- | --- | --- |
| Long cover title overlapped the line below | the cover skipped a fixed height after the title, whatever its number of lines | every block advances by its measured height; a long title pushes the next line down |
| Table-of-contents entries cut with « … » | entries were truncated to one line | entries wrap to as many lines as needed; nothing is ever cut |
| Headings wider than the text column | line width measured in regular weight, drawn in bold | text is measured exactly as it is drawn (bold measured bold) |
| Irregular vertical spacing | a post-pass stretched paragraphs to fill pages | no stretching: one leading for the whole document |
| Blue inline labels (« Fish », « [[fiche]] ») inside sentences | the model added origin tags in the text | tags removed; one fixed sentence explains the origin of the information in section 1 |
| Unnatural, slogan-like, passive French; em dashes | free-form prompting | fixed writing rules in the system prompt, mechanical fixes, then one repair pass per section |
| Very long production | 3 calls at a time, no size budget, layout searched leading values | 4 calls in parallel, word budgets, fixed leading, at most two layout passes |

## 3. Production model: two stages, one fixed template

The report is never laid out freehand. Production has two separate stages.

Stage 1, content. The model writes structured JSON only; it never writes layout, Markdown, titles or labels. Calls run in two waves of at most 4 in parallel:

| Wave | Call | Content | Word budget | Output tokens |
| --- | --- | --- | --- | --- |
| 1 | B | list of questions: up to 3 asked by the recruiter, up to 4 implicit topics opened by the candidate | 300 | 1 200 |
| 1 | A1 | meta-data and one-page summary (level, sentence, 3 demands, 3 strengths, 3 priorities, 5 axis scores, key advice) | 450 | 1 600 |
| 1 | A2 | company and role seen from outside, job description summary, context, KPIs, market stakes, pitfalls | 1 350 | 3 000 |
| 1 | C1..C6 | one question each, analysed on its own | 650 to 800 each | 2 600 |
| 1 | D | 4 likely questions not yet asked: why, base answer, strong answer | 1 400 | 3 200 |
| 1 | E | conclusion, 3 strengths, 3 actions, 7-day plan, key advice | 800 | 2 400 |
| 2 | repair | for each answer of wave 1 that still contains a writing defect: one rewrite of the defective passages, same keys | same | same + 200 |

Total content budget: about 6 900 to 7 800 words, which fills 18 to 20 pages with the grid of section 4.

Stage 2, layout. `compose.ts` lays the plan out with one deterministic template. Two passes only: a first pass without page numbers to compute the table of contents, a second pass with them. If the result is under 20 pages, the deterministic section 7 is added once (no model call) and the two passes run again. If a task fails, its section is left out and its entry disappears from the table of contents; the report is still produced.

## 4. Document structure and page budget

| # | Part | Content | Pages (target) |
| --- | --- | --- | --- |
| cover | Title page | title, company and location, candidate, interview facts table, score out of 5 and level | 1 |
| | Summary | one-page reading guide, level, sentence, demands, strengths, priorities, 5 axis scores, key advice | 1 |
| | Table of contents | numbered parts and every question, page numbers, wrap without truncation | 1 |
| 1 | Role and shared data | table of job data, origin of information sentence, company and role seen from outside, job description summary, three cross readings | 2 to 3 |
| 2 | The company's view | what the company looks for and why the role matters, 4 to 6 KPIs with the reason they are tracked, 4 to 6 market stakes and what they impose on the role | 2 to 3 |
| 3 | Question-by-question analysis | criteria table, then for each question: quote and time, why it is asked, base answer, differentiating answer, what the candidate said, reading of the answer, 5 scores with one-line justifications, advice if the question returns | 9 to 11 |
| 4 | Questions to prepare | 4 likely questions: why, base answer, differentiating answer | 2 to 3 |
| 5 | Pitfalls to avoid | table: pitfall observed, what to do instead (4 to 6 rows) | 1 |
| 6 | Conclusion | synthesis, 3 strengths, 3 actions, 7-day plan, disclaimer, signature | 1 to 2 |
| 7 | Profile by criterion and training plan | deterministic, added only when parts 1 to 6 end under 20 pages: axis averages, 4-week plan | 0 to 1 |
| annex | Interview transcript | recruiter and candidate turns, two columns, mm:ss when available | 1 to 2 |

## 5. Typographic grid (fixed, never adjusted per report)

| Element | Font | Size (pt) | Weight | Leading |
| --- | --- | --- | --- | --- |
| Cover title | Liberation Sans | 21 | bold | 1.25 × size |
| Part heading (h1) | Liberation Sans | 16 | bold | 1.25 × size |
| Question heading (h2) | Liberation Sans | 12.5 | bold | 1.35 × size |
| Body | Liberation Sans | 10.5 | regular (first table column bold) | 1.5 × size |
| Small (tables, scores, footer, annex) | Liberation Sans | 9 | regular | 1.45 × size (annex 1.32) |
| Score figure | Liberation Sans | 28 | bold | as drawn |

Layout: A4 595.3 × 841.9 pt, 20 mm margins on all four sides, text column 481.9 pt. Six sizes and two weights in total. Colours: ink #111111, accent #1B2A4A, secondary #6B7280, rule #D1D5DB, grey box #F3F4F6, blue box #E8EDF6. Fonts are embedded; the PDF uses no system font.

## 6. Layout rules

1. Nothing is truncated. Text wraps on words; a word longer than the line is broken by characters. Headings, table cells and table-of-contents entries wrap to as many lines as needed.
2. Measurement equals drawing. Every width and height used for layout comes from the same font, size and weight as the drawing operation. Table cells are measured with their padding and their bold first column.
3. One leading. Body text uses 1.5 × size everywhere; no page-filling stretch, no shrinking. Paragraph spacing is the same everywhere (0.22 × leading before, 1.5 pt after).
4. No overlap. A block starts below the measured height of the previous block. Fixed offsets only for elements with a fixed height.
5. No orphan heading. A heading is moved to the next page when less than three body lines fit under it; a table starts on the next page when less than three rows fit.
6. Page breaks follow content only. The cover ends on its own page; the summary fits one page; the table of contents is one page by design.
7. Pages are full. After the cover, no page before the last content page is below 65 % of the text column height (checked; excluded: cover, table of contents, last content page, annex).
8. The last content page holds at least 40 % of the column height.
9. The annex starts on a new page and uses two columns.

## 7. Automated checks (every PDF, before storage)

The checks run on the finished layout and their results are stored with the PDF (`report_pdfs.info`: pages, ms, overlaps, overflow, minFillOk, lastFillOk, sizes, maxSizes). A report that fails a blocking check is not sent.

| Check | Rule | Blocking |
| --- | --- | --- |
| Pages | at least 20 | yes |
| Fonts | one family only (Liberation Sans), embedded | yes |
| Sizes | at most 6 distinct sizes | yes |
| Overlaps | no two drawn text boxes overlap | yes |
| Overflow | no drawn text ends outside the text column | yes |
| Short pages | no page under 65 % (see 6.7) | yes |
| Last content page | at least 40 % | yes |
| Production time | content and layout times logged | no |

## 8. Writing rules (French text of the report)

The model receives these rules in the system prompt (`RULES_PROMPT`). After each answer, `fixDeep()` removes mechanically the defects that can be fixed safely (em dash becomes a comma, exclamation mark becomes a full stop, repeated spaces). `lintDeep()` then lists the remaining defects; when the list is not empty, one repair call rewrites the defective passages of that answer only.

Style: simple sentences, active voice, present or past tense. Statements in analysis fields (why, analysis, base answer, strong answer, synthesis, context, pitfalls). Imperatives only in advice fields: if the question returns, what to do instead, actions, seven-day plan.

| Rule | Forbidden | Replacement |
| --- | --- | --- |
| No em dash | « — », « – » | comma or full stop |
| No contrast frame | « ce n'est pas X, c'est Y », « il ne s'agit pas de », « non pas … mais », « pas seulement », « ce qui compte, c'est » | state Y directly |
| Active voice | « a été évalué », « est jugé », « ont été utilisés » | name the actor: « le recruteur a jugé » |
| No slogans or superlatives | véritable, clé de voûte, levier, atout, incontournable, crucial, essentiel, révolution, catalyseur, game changer | the fact itself, with its figure |
| No stock formulas | à l'ère de, dans le monde de, dans le paysage, écosystème, à l'heure où | the concrete situation |
| No vague words | divers, plusieurs aspects, entre autres, etc., de manière générale | the specific items |
| No empty intensifiers | extrêmement, vraiment, absolument, parfaitement | nothing, or a figure |
| No filler | n'hésitez pas, il est important de, il convient de, notons que | the statement |
| No exclamation mark, no emoji, no Markdown, no label or tag in the text | — | plain text |
| No imperative in analysis fields | « Ne citez pas trois projets sans chiffre » | « La réponse cite trois projets, sans chiffre » |
| No invented figure | a figure not given by the candidate | bracket placeholder: « [X jours de délai] », explained in the reading guide |
| Banned phrases | « expérience enrichissante », « moment agréable », « belle expérience », « bonne prestation dans l'ensemble », « n'hésitez pas » | removed |
| Fairness | age, gender, family, origin, health, religion, disability, any discriminatory datum | never mentioned |
| Evidence | compliments without proof, generic remarks | every remark refers to a question, an answer, the job description or the company |

Titles are short noun phrases (« Question 1 · Présentation du parcours », « Sujet implicite · Réalisation chiffrée ») and carry no number inside the text: the number is drawn by the template.

## 9. Timing

Target: the PDF link is ready within 6 minutes after the interview ends, whatever the interview length. Content runs in two waves of 4 calls; layout is two passes of a pure in-memory layout. `report_pdfs.info.ms` stores `content` (model calls, when the Worker wrote the plan) and `total` (content plus layout). The Workers clock does not advance inside a single CPU segment, so `compose` and `render` read 0 there; the local harness measures them instead. Measured: 44 s for the whole plan in the test proxy (model gpt-5-mini, test only); 16 ms total for layout, storage and checks of a 20-page report in production from a stored plan. The e-mail is sent as soon as the PDF job is queued; the link is valid 24 hours.

## 10. Change control

The template lives in code, not in prompts. A change to the layout, the grid, the checks or the writing rules requires a change to this specification and a regression run on the two reference plans (`plan_v5`, `plan1`) through the test harness `backend/worker/test/fillcheck.ts`: pages ≥ 20, overlaps 0, overflow 0, minFillOk and lastFillOk true. Reports are never adjusted by hand.
