# Specification: detailed interview report (v4.28)

Status: approved by Gilles Bonelli on 2 January 2027 (v4.0, reply "Update the documentation for the report specification. When done redo the test end to end change the focus to be about the practice of English."), completed with bilingual mode (v4.27, 2 January 2027, 16:11 UTC) and the presentation revision (v4.28, 2 January 2027, 17:00 UTC). This specification is written in English. The report is written in the language the visitor chose for the interview.

## 0. What changed in v4.28

Gilles, 2 January 2027, 17:00 UTC: « Les deux dernière pages sont particulièrement mal présentées car la ligne verticale du milieu coupe le texte. Adopter la couleur bleu sobre uniquement pour les titres du document et de chaque page ainsi que les notes données. Les notes doivent être encadrées avec un cadre à angle droit proportionné à la largeur. Refaire la specification et la mettre à jour puis refaire aussi le même test de bout en bout. »

| Problem seen | Fix in v4.28 | Section |
| --- | --- | --- |
| The grey vertical rule of the annex started at the top of the page and crossed the part title; the columns sat 3 mm from it | rule removed; two columns with a 24 mm gutter; text wrapped 6 mm short of the column edge | 4, 6.7 |
| All text in ink, scores indistinguishable | sober blue #1F4E79, and only there, for the document title, every part title and every score | 5.3 |
| Scores were plain bold text | every score inside a square 0.8 pt blue frame, width proportional to the score text | 6.6 |
| The check accepted ink only | the check accepts ink and sober blue; any other colour blocks the report | 9 |
| French space missing before « : » when the model wrote none; square bullet drawn between two lines; table headers running into the next column | `frSpacing` adds it (URLs and times untouched); bullet on the first line; header cells wrap inside their column | 8 |

## 1. Purpose and fixed constraints

The report gives the candidate a precise, usable review of one practice interview for an executive role: what the employer looks for, why each question is asked, a base answer, an answer that sets the candidate apart, what the candidate actually said, a score, and what to do if the question comes back. It ends with a conclusion and a seven-day preparation plan.

| Constraint | Value |
| --- | --- |
| Minimum length | 20 A4 pages |
| Summary | exactly one page (cover excluded) |
| Language of the report | the interview language chosen by the visitor |
| Format | PDF, A4, fonts embedded |
| Retention | 24 hours after the interview, then deleted |
| Delivery | e-mail with a link to the PDF, valid 24 hours |
| Disclaimer | practice feedback, not a recruitment decision |
| Signature | « AI Coach Entretien Cadre / Entraînement d'entretien pour cadres » (same in every language) |

## 2. Language rule

The interview language is the language chosen on page 2 (French, English, or any other language the product offers). Every word of the report follows that rule:

1. The model writes every content field in the interview language, whatever the language of the transcript or of the job description.
2. The template writes every fixed string in the interview language: part titles, table headers, labels, the reading guide, the disclaimer, the signature line, the page numbers. A dictionary holds these strings per language (French, English, Spanish, German, Italian).
3. The writing rules of section 10 apply in the interview language, with the examples of that language.
4. The automated check rejects a report whose fixed strings are not in the interview language (for example an English report containing « Pourquoi cette question est posée »).

### 2.1 Bilingual mode: interview to assess the level of English

Gilles, 2 January 2027, 16:11 UTC: « il s'agissait d'un entretien ayant pour but d'évaluer le niveau d'anglais » ; « l'entretien se déroule en français et en anglais » ; 16:13 UTC: « le retour portera donc sur une évaluation du niveau ».

On page 2 the visitor can choose « Entretien en français et en… » (none, English, Spanish, German, Italian). When a foreign language is chosen, the interview has one purpose: to assess the candidate's level of English. The interview runs in French and in English. The report is written entirely in French and gives a centred assessment of the English level.

| Element | Rule |
| --- | --- |
| Opening | The LiveAvatar context opens with its fixed French greeting (opening_text). The Worker sends the purpose sentence as `purpose_line` (« Aujourd'hui, l'entretien se déroule en français et en anglais, pour évaluer votre niveau d'anglais. ») and the context prompt (v1.7) has the interviewer say it word for word right after the greeting, before the first question. |
| Conduct | French first; in the first third the recruiter asks in French; then at least two behavioural questions in English (one-minute self-presentation, a difficult decision, the first 90 days), answered fully in English, one short comment in English, then back to French. The recruiter speaks only French or English. |
| Content language | Every model-written field in French, whatever the language of a turn. Exact quotations of the recruiter and of the candidate stay in their original language. |
| Summary line | The summary sentence starts with « Niveau d'anglais estimé : B2 » (A2 to C2), followed by a 20-word justification. |
| Fixed strings | French dictionary, including the part title « Niveau d'anglais estimé ». |
| Free e-mail | French; starts with the line « Niveau d'anglais estimé : X ». |
| Facts table | Language field: « Français et anglais ». |

Part « Niveau d'anglais estimé » (number 4 when present; later parts shift by one; « Profile by criterion » becomes 8 and is still added only under 20 pages):

| Block | Content | Budget |
| --- | --- | --- |
| Level table | CEFR level with a one-sentence estimate, and the level a recruiter would expect for the role | 40 words |
| Summary | Overall oral impression, fluency, confidence in English | 120 words |
| Five criteria | Grammatical accuracy, vocabulary, fluency and pronunciation, ability to argue in a professional setting, comprehension of questions; each with a CEFR level and one exact candidate quote in English | 25 words per quote |
| Three priorities | What to work on, in order | 40 words each |
| Key phrases | Five sentences a candidate for this role should be able to say in English, French version and English version ready to say | 20 and 25 words |

The evaluation rests only on the candidate's English turns, measured against an executive presenting himself or herself internationally; an average French speaker sits between B1 and B2. The question analysis, base answers, differentiating answers and advice stay in French; English quotes from the candidate may appear in the question part where they show the actual level. When more than 30 % of the plan is written in English, one translation task rewrites every non-quoted field in French before layout.

## 3. Changes from v3 to v4.0, and why

| Gilles' remark (2 January 2027, 15:52 UTC) | Decision in v4.0 |
| --- | --- |
| « trop de variétés de tailles et de types de fontes sur une même page » | exactly three text styles in the whole document: Title, Body, Body bold (section 5) |
| « des fontes qui sont petites et grises, qui rentrent en concurrence » | no text below 11 pt; no grey text; grey kept only for rules (section 5.3) |
| « pas plus de trois types de fontes, que toutes soient lisibles » | one font family (Liberation Sans), three styles, minimum 11 pt (section 5) |
| « les cadres avec des angles ronds … comme des étiquettes » | no rounded corner anywhere; no pill or label shape; frames are square-cornered or removed (section 6) |
| « des éléments qui ne sont pas des éléments de ponctuation, comme … des flèches » | forbidden glyph list and mechanical replacement; arrows become commas or « puis » (section 7) |
| « des espaces qui sont aussi irréguliers » | spacing normalization of French and English punctuation, single spaces between words (section 8) |
| « la langue de la spécification doit être l'anglais, mais la restitution se fera dans la langue demandée de l'entretien » | this document; section 2 |

## 4. Document structure and page budget

| # | Part | Content | Pages (target) |
| --- | --- | --- | --- |
| cover | Title page | product line, title (role) in sober blue, company and place, facts table, disclaimer, reading guide | 1 |
| | Summary | overall score in a blue frame, level, one-sentence judgement, key advice, three demands, three strengths, three priorities, five boxed scores | 1 |
| | Table of contents | numbered parts and every question, page numbers | 1 |
| 1 | Role and shared data | facts table, origin of the information, company and role seen from outside, job description summary, three cross readings | 2 to 3 |
| 2 | The company's view | what the company looks for and why the role matters, 4 to 6 indicators with the reason they are followed, 4 to 6 market issues and what they impose on the role | 2 to 3 |
| 3 | Question-by-question analysis | how to read the scores, then for each question: heading, the question quoted with time, why it is asked, base answer, differentiating answer, the candidate's answer, reading of the answer, score grid, advice if the question comes back | 10 to 12 |
| 3b | Level of English estimated | bilingual mode only, after the question analysis (section 2.1) | 2 to 3 |
| 4 | Questions to prepare | 4 likely questions: why, base answer, differentiating answer | 2 to 3 |
| 5 | Pitfalls to avoid | table: pitfall observed, what to do instead (4 to 6 rows) | 1 |
| 6 | Conclusion | synthesis, three strengths, three actions, score table, seven-day plan, disclaimer, signature | 1 to 2 |
| 7 | Profile by criterion and training plan | added once, without any model call, only when parts 1 to 6 end under 20 pages | 0 to 1 |
| annex | Interview transcript | recruiter and candidate turns with time, two columns, no vertical rule | 1 to 2 |

Question headings are written by the template: « Question 1 · Ouverture » for a question asked by the recruiter, « Sujet implicite · Réalisation chiffrée » for a topic opened by the candidate (« Question 1 · Opening », « Implicit topic · … » in English). The model gives a short noun phrase without number or type.

## 5. Typography

### 5.1 The three text styles

| Style | Used for | Font | Size | Weight | Line height |
| --- | --- | --- | --- | --- | --- |
| Title | cover title, part headings, question headings, names of the main blocks on the cover, overall score of the summary | Liberation Sans | 16 pt | Bold | 1.2 × size |
| Body | every sentence: paragraphs, tables, boxes, annex, page numbers, reading guide, disclaimer | Liberation Sans | 11 pt | Regular | 1.5 × size |
| Body bold | labels of blocks, table header cells, first column of tables, candidate and recruiter names, scores, key advice, table of contents | Liberation Sans | 11 pt | Bold | 1.5 × size |

That is one family, three styles, two weights, two sizes (16 and 11 pt). No other size or weight is drawn anywhere in the document.

### 5.2 Spacing

Paragraph spacing is fixed: 6 pt before a paragraph that follows another paragraph, 10 pt between a paragraph and a table, 14 pt above a Title that follows text. The line height never changes inside a style. Leading is never stretched or reduced to fill a page.

### 5.3 Colours (v4.28)

| Element | Colour |
| --- | --- |
| Document title (role on the cover page) | sober blue #1F4E79 |
| Title of each part (cover blocks excluded, except the cover title) | sober blue #1F4E79 |
| Every score: figure and frame | sober blue #1F4E79 |
| All other text | ink #111111 |
| Rules (table lines, under a part title, left rule of a quote) | rule grey #6B7280 |
| Everything else | white |

No grey text, no other colour, no filled background behind text. The automated check accepts exactly two text colours, ink and sober blue; any other colour blocks the report. Question headings inside part 3 are sub-headings and stay in ink; the blue marks the title of each page (part) and the scores.

### 5.4 Layout

A4, 20 mm margins on all four sides, text column 481.9 pt wide. Fonts are embedded; the PDF never relies on a system font.

## 6. Page furniture, boxes, lists, tables, scores and annex

### 6.1 Header and footer

The cover has no header or footer. Every other page carries one page number at the bottom centre, in Body, format « 12 / 20 ». No running title, no company name in the header.

### 6.2 Boxes

There is one box type: the quote. It holds the question as the recruiter asked it and the candidate's answer, with a Body bold label above it (« Recruteur · 00:21 », « Candidat · 00:45 »). The quote is indented 12 pt from the text column and marked by a 2 pt ink rule on its left; no fill, no border on the other sides. Other content (practice note, key advice, actions) is a normal paragraph introduced by a Body bold label.

### 6.3 Corners

No shape in the document has rounded corners: not the boxes, not the tables, not the score frames. No pill, no label shape, no tag, no badge. Every frame or border has square corners.

### 6.4 Lists

A list item starts with a 3 × 3 pt square in ink, on the first line of the item, 1 mm after the left edge of the column; the first line of the text starts 13 pt from that edge and continuation lines 26 pt, so the text never wraps under the square. Numbered lists (three priorities, seven-day plan) use « 1. » in Body bold on the same grid. No round bullets, no dashes used as bullets.

### 6.5 Tables

Table header row in Body bold with a 0.8 pt rule above and below; rows separated by a 0.3 pt rule; no background fill, no zebra stripes. The first column is Body bold. Column widths are fixed per table type. A header cell that is longer than its column wraps inside the column, never into the next one. A table header repeats on the next page when a table breaks. Cell padding: 5 pt left and right, 4.5 pt top and bottom.

### 6.6 Scores (v4.28)

A score is written in Body bold, sober blue, as « 3,3 / 5 » (French decimal comma) or « 3.3 / 5 » (English decimal point), inside a square frame with a 0.8 pt sober blue outline, no radius, white inside. The frame is proportional to the score:

| Score | Frame width | Frame height | Text inset |
| --- | --- | --- | --- |
| Every score in a table (question grid, conclusion score table, profile table, five scores of the summary) | score text width + 5.2 mm | one line + 1.2 mm | 2.6 mm |
| Mean row « Note de la question » and global score « Note globale » | same as above | same | same |
| Overall score of the summary (Title 16 pt) | text width + 10 mm | 1.55 lines | 5 mm |

The overall score of the summary stands alone above the level sentence, and the text below it starts under the frame. The level text (« Niveau attendu ») stays in ink after a score.

### 6.7 Annex (v4.28)

The annex is the interview transcript. It starts on a new page, title « Annexe : transcription de l'entretien » in sober blue.

- Two columns of equal width; the gutter between them is 24 mm. There is no vertical rule between the columns: the v4.0 rule crossed the part title and crowded the text.
- Each turn is a block: the speaker and the time in Body bold (« Recruteur, 00:10 », « Candidat, 00:18 »), then the text in Body.
- The text of a column is wrapped 6 mm short of the column edge, so no line can touch or cross the next column.
- Blocks flow down the first column, then the second, then the next page. A block never splits between two pages or two columns.

## 7. Prohibited elements

| Prohibited | Example | Replacement |
| --- | --- | --- |
| Arrows of any kind | « audit → contrôle de gestion → direction financière » | « audit, contrôle de gestion, puis direction financière » |
| Non-punctuation symbols used as signs | •, ✓, ★, ►, ⇒, ✔, ☐, › | none |
| Emoji | any | none |
| Em dash and en dash | « — », « – » | comma or full stop |
| Rounded corners, pills, tags, badges | blue label « Fish » | square frames only (section 6) |
| Text under 11 pt, grey text, coloured text other than sober blue on titles and scores | grey 9 pt header, grey labels, coloured body text | Body or Body bold in ink |
| Markdown, HTML, brackets used as markup | `**`, `##`, `<b>` | plain text |
| Repeated spaces, space before a comma or a full stop, no space after a comma or a full stop | « chiffres , projets » | single spaces, regular punctuation (section 8) |

## 8. Text normalization and typographic checks

Every string passes through `normalizeText()` before layout. The function is mechanical and language-aware:

1. French: non-breaking space before « ; », « : », « ? », « ! » and inside « « »; the space is added even when the model wrote « estimé: » without it. A colon of a URL (« https:// ») and a time (« 10:30 ») are left untouched. English: no space before « , », « . », « ; », « : ».
2. No space before « , », « . », « ) »; exactly one space after « , », « . », « ; », « : ».
3. Single spaces between words; no space at the start or end of a line or paragraph.
4. Forbidden glyphs of section 7 replaced as listed.
5. Apostrophes: one form (’ or ') per language, the same everywhere.

The same French punctuation rule is applied to the free e-mail when it is written in French.

The check reports any string still containing a prohibited glyph, two consecutive spaces, a space before a comma or a full stop, or a line that begins with a punctuation mark other than an opening quote. A report that fails this check is not sent; the failing fields are rewritten once by the model, then the report is regenerated.

## 9. Automated acceptance checks

Every PDF is checked before storage; the results are stored with the PDF (`report_pdfs.info`). A report that fails a blocking check is not sent to the visitor.

| Check | Rule | Blocking |
| --- | --- | --- |
| Pages | 20 or more | yes |
| Font family | Liberation Sans only, embedded | yes |
| Text styles | at most 3 distinct (size, weight) pairs drawn | yes |
| Smallest text | 11 pt or more | yes |
| Text colours | ink #111111 and sober blue #1F4E79 only; any other colour fails | yes |
| Rounded shapes | none | yes |
| Scores | every score inside its square blue frame | yes |
| Prohibited glyphs and spacing | section 8 clean | yes |
| Overlaps | no two text boxes overlap | yes |
| Overflow | no text outside the text column (+1.2 mm tolerance for right-aligned page numbers) | yes |
| Short pages | no page under 65 % (cover, table of contents, last content page and annex excepted) | yes |
| Annex | no vertical rule; text width = column width − 6 mm | yes |
| Last content page | at least 40 % | yes |
| Language of fixed strings | all fixed strings in the interview language (French in bilingual mode) | yes |
| Bilingual mode | summary and e-mail start with « Niveau d'anglais estimé : » (A2 to C2); part « Niveau d'anglais estimé » present; facts table says « Français et anglais » | yes |
| Table of contents | every entry and page number correct | yes |
| Timing | content and total times logged | no |

## 10. Writing rules in the interview language

The model receives these rules in the system prompt. They apply in the interview language; the examples below give the French form and the English form.

Style: simple sentences, active voice, present or past tense. Statements in the analysis fields (why, reading, base answer, strong answer, context, pitfalls). Imperatives only in the advice fields (if the question comes back, what to do instead, actions, seven-day plan).

| Rule | Forbidden | Replacement |
| --- | --- | --- |
| No contrast frame | « ce n'est pas X, c'est Y », « il ne s'agit pas de », « non pas … mais » / "it's not X, it's Y", "this is not about", "not only … but" | state Y directly |
| Active voice | « a été évalué », « est jugé » / "was evaluated", "is considered" | name the actor: « le recruteur a jugé » / "the interviewer judged" |
| No slogans or superlatives | véritable, clé de voûte, levier, atout, crucial, game changer / game-changer, key to success, unlock, leverage, seamless, robust, pivotal | the fact itself, with its figure |
| No stock formulas | à l'ère de, dans le paysage, écosystème / in today's landscape, in the ever-evolving world of, at the intersection of | the concrete situation |
| No vague words | divers, plusieurs aspects, etc. / various, a range of, several aspects | the specific items |
| No empty intensifiers | extrêmement, vraiment, absolument / truly, incredibly, absolutely | nothing, or a figure |
| No filler | n'hésitez pas, il convient de, notons que / it is worth noting, needless to say, in conclusion | the statement |
| No imperative in analysis fields | « Ne citez pas trois projets sans chiffre » / "Don't list three projects without figures" | « La réponse cite trois projets, sans chiffre » / "The answer lists three projects, without figures" |
| No invented figure | a figure not given by the candidate | bracket placeholder: « [X jours de délai] » / "[X days of lead time]", explained in the reading guide |
| Trajectories without arrows | « audit → contrôle de gestion » | « audit, contrôle de gestion, puis direction financière » / "audit, management control, then finance" |
| Banned phrases | « expérience enrichissante », « bonne prestation dans l'ensemble » / "great experience", "overall solid performance" | removed |
| Fairness | age, gender, family, origin, health, religion, disability, any discriminatory datum | never mentioned |
| Evidence | compliments without proof, generic remarks | every remark refers to a question, an answer, the job description or the company |
| Same gender-neutral voice | gendered adjectives in the example answers | « Je viens de piloter » / "I have just led" |

After each model answer: mechanical normalization (section 8), then a list of remaining style defects; when the list is not empty, one repair call rewrites the defective passages of that answer only. At most two repair calls per answer; the version with fewer defects is kept.

## 11. Content budgets and production

The report is never laid out freehand. Two stages:

Stage 1, content. The model writes structured JSON only; it never writes layout, Markdown, labels or symbols. Calls run in waves of at most 4 in parallel:

| Call | Content | Words | Output tokens |
| --- | --- | --- | --- |
| B | question index: up to 3 questions asked by the recruiter, up to 4 implicit topics | 300 | 1 200 |
| A1 | meta-data and one-page summary | 550 | 1 800 |
| A2 | company and role from outside, job description summary, context, indicators, market issues, pitfalls | 1 600 | 3 400 |
| C1 to C6 | one question each, analysed on its own | 800 to 950 each | 3 000 |
| D | 5 likely questions: why, base answer, differentiating answer | 1 600 | 3 400 |
| E | conclusion, strengths, actions, seven-day plan, key advice | 900 | 2 600 |
| F | level of English (bilingual mode only): CEFR level, five criteria with a quote, three priorities, five key phrases | 700 | 2 200 |
| G | translation of a plan that came back in English (bilingual mode, more than 30 % English) | same | 12 000 |
| repair | defective passages of an answer | same | same + 200 |

Total: 8 500 to 10 000 words. At Body 11 pt, 1.5 line height, this fills 20 pages or more with the page budget of section 4.

Stage 2, layout. One deterministic template (`pdf/layout.ts`, `pdf/compose.ts`). Two passes only: a first pass without page numbers to place the table of contents, a second pass with them. If the result is under 20 pages, part 7 is added once and the two passes run again. If a content call fails, its part is left out and disappears from the table of contents; the report is still produced.

## 12. Timing

Target: the PDF link is ready within 6 minutes after the interview ends. Content runs in two waves of 4 calls plus one repair wave; layout is a pure in-memory pass. The stored times (`report_pdfs.info.ms`: content, total) are reviewed after each production run. The e-mail goes out as soon as the PDF job is queued.

## 13. Change control and acceptance

The template lives in code, not in prompts. A change to the grid, the colours, the checks or the writing rules requires a change to this specification and a regression run on the reference plans (`backend/worker/test/fillcheck.ts`): 20 pages or more, overlaps 0, overflow 0, at most 3 text styles, smallest text 11 pt, no rounded shape, no prohibited glyph, ink and sober blue only, table of contents correct. Reports are never adjusted by hand.

Acceptance of v4.28 (all must hold on the new test report):

1. A reader finds at most three text styles on any page, all clearly legible, 11 pt minimum.
2. The only colours are ink and sober blue; the blue appears only on the cover title, the part titles and the scores.
3. Every score is inside a square blue frame proportional to the score text.
4. No rounded corner, pill or tag.
5. No arrow, bullet sign, check mark or emoji in the text; lists use the square bullet of section 6.4, aligned on the first line.
6. Spacing is regular everywhere: single spaces, French punctuation spacing in French (including before « : »), English punctuation spacing in English.
7. The annex has no vertical rule; no transcript line touches the other column or the page margin.
8. The report is written in the interview language, fixed strings included; in bilingual mode entirely in French with the part « Niveau d'anglais estimé ».
9. All blocking checks of section 9 pass on the PDF actually delivered.

## 14. Implementation notes

Files: `backend/worker/src/pdf/layout.ts` (template, colours `C` ink/rule/blue, `Eng.defects()`, `scoreFrame()`, `scoreBadge()`), `pdf/compose.ts` (document from the plan, `checkPdf`), `pdf/strings.ts` (fixed strings `R` for the report, `E` for the free e-mail, `LR_FR` for the bilingual part, fr/en/es/de/it; `fmt1`, `langOf`, `LANG_NAME`), `langfr.ts` (`normalizeText(lang)`, exported `frSpacing`, `lintDeep(v, lang)`, `RULES_PROMPT(lang)`), `session.ts` (`FOREIGN`, `isBilingual`, `OPENINGS_BILINGUAL`, `LOCK_BI`), `reportplan.ts` (plan language in `meta.lang`, budgets of section 11, task F « Évaluation du niveau », `SCHEMA_LANG`, `normalizeLang`, `englishShare` > 0.3 triggers task G `mergeFr`, `meta.language` « Français et anglais »), `report.ts` (e-mail in the interview language, `frSpacing` on the French e-mail, `biLine` level line, subject « Votre compte rendu d'entretien de cadre » / "Your executive interview summary") and `reportpdf.ts` (normalisation before layout, `blocking()` checks, results stored in `report_pdfs.info`). Page 2 offers the bilingual choice in `fr/index.html` (`#lang`).

Layout choices: each part heading flows with at least three following lines instead of forcing a page break; only the annex starts on a new page. Questions start on a new page only when their title, quotation and first paragraph do not fit. Lists keep a hanging indent. Annex speakers are recognised in the five languages.

Blocking checks of section 9 are evaluated before storage. The template checks (styles, size, colours, corners, glyphs) are deterministic; when a blocking check fails on a model-built plan, the plan is regenerated once and the version with fewer failures is kept. `report_pdfs.info.blocked` lists the failures, empty when the report passes.

Reference runs on the production Worker (2 January 2027): bilingual report on the SaxeCap plan (`plan_bi_v4.json`, simulated French-speaking candidate with a good but imperfect English level): 25 pages, 3 text styles, 11 pt, ink and sober blue, frames on every score, no vertical rule in the annex, 0 prohibited glyph, overlaps 0, overflow 0, `blocked` empty, layout 0.32 s. French reference plan (`plan_v5_new.json`): 23 pages. English reference plan (`plan_en_v4.json`): 24 pages. Both pass every blocking check.

## 9. Fallbacks, page count and build reliability (2 January 2027, v4.28)

The report has three deterministic sections that no model writes: section 7 (criterion profile and 3-week training plan), Annexe B (practice log: one row per question with its score, then J1 to J7 to fill in) and Annexe C (preparation sheets: one sheet per likely question with an empty Situation / Personal action / Quantified result / Duration / Link with the company table). They are added in this order only when the report is short: 7 when under 20 pages, then B, then C. The 20-page minimum applies to a full interview (transcript of 6,000 characters or more); a very short trial interview, which cannot fill 20 pages of substance, is checked against 12 pages.

Build reliability. The cron builds one report at a time (a 20-minute lease stops a second cron invocation from starting another build). A retry reuses the plan stored in `report_plans` when it is complete (at least 3 questions with analysis, candidate answer, base and strong answers), instead of paying for a full regeneration. A Workers AI call that fails with 3046 (request timeout, about 30 s) is retried once with a 35 % shorter request. A question whose model call failed is dropped rather than printed with empty labels, and a plan with fewer than 3 complete questions is regenerated.

Known minor point: with some content lengths one page of section 7 ends at about 45 % fill; it is reported in the checks (`shortPages`) and does not affect readability.
