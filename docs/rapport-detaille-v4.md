# Specification: detailed interview report (v4.0)

Status: approved by Gilles Bonelli on 2 January 2027 (reply "Update the documentation for the report specification. When done redo the test end to end change the focus to be about the practice of English."). Replaces v3.0 (`rapport-detaille-v3.md`). This specification is written in English. The report itself is written in the language the visitor chose for the interview. Revision of 2 January 2027, 17:00 UTC (Gilles: « Les deux dernière pages sont particulièrement mal présentées car la ligne verticale du milieu coupe le texte. Adopter la couleur bleu sobre uniquement pour les titres du document et de chaque page ainsi que les notes données. Les notes doivent être encadrées avec un cadre à angle droit proportionné à la largeur. »): section 5.3 (sober blue), section 6.6 (boxed scores), section 4 (annex). Bilingual mode (section 2.1, Gilles, 2 January 2027, 16:11 UTC: « il s'agissait d'un entretien ayant pour but d'évaluer le niveau d'anglais … l'entretien se déroule en français et en anglais »; 16:13 UTC: « le retour portera donc sur une évaluation du niveau »).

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
2. The template writes every fixed string in the interview language: part titles, table headers, labels, the reading guide, the disclaimer, the signature line, the page numbers. A dictionary holds these strings per language (French and English at first; a new language is added to the dictionary before it is offered).
3. The writing rules of section 10 apply in the interview language, with the examples of that language.
4. The automated check rejects a report whose fixed strings are not in the interview language (for example an English report containing « Pourquoi cette question est posée »).

### 2.1 Bilingual mode: interview to assess the level of English

On page 2 the visitor can choose « Entretien en français et en… » (none, English, Spanish, German, Italian). When a foreign language is chosen, the interview has one purpose: to assess the candidate's level of English. The interview runs in French and in English. The report is written entirely in French and gives a centred assessment of the English level.

| Element | Rule |
| --- | --- |
| Opening | In French, states the purpose: « Aujourd'hui, l'entretien se déroule en français et en anglais, pour évaluer votre niveau d'anglais. » |
| Conduct | French first; in the first third the recruiter asks in French; then at least two behavioural questions in English (one-minute self-presentation, a difficult decision, the first 90 days), answered fully in English, one short comment in English, then back to French. The recruiter speaks only French or English. |
| Content language | Every model-written field in French, whatever the language of a turn. Exact quotations of the recruiter and of the candidate stay in their original language. |
| Summary line | The summary sentence starts with « Niveau d'anglais estimé : B2 » (A2 to C2), followed by a 20-word justification. |
| Fixed strings | French dictionary, including the new part title « Niveau d'anglais estimé ». |
| Free e-mail | French; starts with the line « Niveau d'anglais estimé : X ». |
| Facts table | Language field: « Français et anglais ». |

New part « Niveau d'anglais estimé » (section number 4 when present; later parts shift by one; « Profile by criterion » part becomes 8 and is still added only under 20 pages):

| Block | Content | Budget |
| --- | --- | --- |
| Level table | CEFR level with one-sentence estimate, and the level a recruiter would expect for the role | 40 words |
| Summary | Overall oral impression, fluency, confidence in English | 120 words |
| Five criteria | Grammatical accuracy, vocabulary, fluency and pronunciation, ability to argue in a professional setting, comprehension of questions; each with a CEFR level and one exact candidate quote in English | 25 words per quote |
| Three priorities | What to work on, in order | 40 words each |
| Key phrases | Five sentences a candidate for this role should be able to say in English, French version and English version ready to say | 20 and 25 words |

The evaluation rests only on the candidate's English turns, measured against an executive presenting himself or herself internationally; an average French speaker sits between B1 and B2. The question analysis, base answers, differentiating answers and advice stay in French; English quotes from the candidate may appear in the question part where they show the actual level. When more than 30 % of the plan is written in English, one translation task rewrites every non-quoted field in French before layout. The automated language check (section 9) applies to the French dictionary. Acceptance checks 1 to 7 of section 13 also apply to a bilingual report, plus: the summary and the e-mail contain the level line, the new part is present with a CEFR level A2 to C2, and the facts table says « Français et anglais ».

## 3. Changes from v3, and why

| Gilles' remark (2 January 2027, 15:52 UTC) | Decision in v4.0 |
| --- | --- |
| « trop de variétés de tailles et de types de fontes sur une même page » | exactly three text styles in the whole document: Title, Body, Body bold (section 5) |
| « des fontes qui sont petites et grises, qui rentrent en concurrence » | no text below 11 pt; every text in ink (#111111); grey kept only for rules (section 5.3) |
| « pas plus de trois types de fontes, que toutes soient lisibles » | one font family (Liberation Sans), three styles, minimum 11 pt (section 5) |
| « les cadres avec des angles ronds … comme des étiquettes » | no rounded corner anywhere; no pill or label shape; boxes are square-cornered or removed (section 6) |
| « des éléments qui ne sont pas des éléments de ponctuation, comme … des flèches » | forbidden glyph list and mechanical replacement; arrows become commas or « puis » (section 7) |
| « des espaces qui sont aussi irréguliers » | spacing normalization of French and English punctuation, single spaces between words (section 8) |
| « refaire toute la spécification … la langue de la spécification doit être l'anglais, mais la restitution se fera dans la langue demandée de l'entretien » | this document; section 2 |

## 4. Document structure and page budget

| # | Part | Content | Pages (target) |
| --- | --- | --- | --- |
| cover | Title page | product line, title (role), company and place, candidate, facts table, disclaimer, reading guide | 1 |
| | Summary | level, one-sentence judgement, key advice, three demands, three strengths, three priorities, five scores | 1 |
| | Table of contents | numbered parts and every question, page numbers | 1 |
| 1 | Role and shared data | facts table, origin of the information, company and role seen from outside, job description summary, three cross readings | 2 to 3 |
| 2 | The company's view | what the company looks for and why the role matters, 4 to 6 indicators with the reason they are followed, 4 to 6 market issues and what they impose on the role | 2 to 3 |
| 3 | Question-by-question analysis | how to read the scores, then for each question: heading, the question quoted with time, why it is asked, base answer, differentiating answer, the candidate's answer, reading of the answer, score table, advice if the question comes back | 10 to 12 |
| 4 | Questions to prepare | 4 likely questions: why, base answer, differentiating answer | 2 to 3 |
| 3b | Level of English estimated | bilingual mode only, after the question analysis (section 2.1) | 2 to 3 |
| 5 | Pitfalls to avoid | table: pitfall observed, what to do instead (4 to 6 rows) | 1 |
| 6 | Conclusion | synthesis, three strengths, three actions, seven-day plan, disclaimer, signature | 1 to 2 |
| 7 | Profile by criterion and training plan | added once, without any model call, only when parts 1 to 6 end under 20 pages | 0 to 1 |
| annex | Interview transcript | recruiter and candidate turns with time, two columns separated by a 24 mm gutter, no vertical rule (the rule crossed the text), speaker and time in Body bold | 1 to 2 |

Question headings are written by the template: « Question 1 · Ouverture » for a question asked by the recruiter, « Sujet implicite · Réalisation chiffrée » for a topic opened by the candidate (« Question 1 · Opening », « Implicit topic · … » in English). The model gives a short noun phrase without number or type.

## 5. Typography: three text styles

### 5.1 The three styles

| Style | Used for | Font | Size | Weight | Line height |
| --- | --- | --- | --- | --- | --- |
| Title | cover title, part headings, question headings, names of the main blocks on the cover | Liberation Sans | 16 pt | Bold | 1.2 × size |
| Body | every sentence: paragraphs, tables, boxes, annex, page numbers, reading guide, disclaimer | Liberation Sans | 11 pt | Regular | 1.5 × size |
| Body bold | labels of blocks, table header cells, first column of tables, candidate and recruiter names, scores, key advice, page number of the current part in the table of contents | Liberation Sans | 11 pt | Bold | 1.5 × size |

That is one family, three styles, two weights, three sizes. No other size or weight is drawn anywhere in the document.

### 5.2 Spacing

Paragraph spacing is fixed: 6 pt before a paragraph that follows another paragraph, 10 pt between a paragraph and a table, 14 pt above a Title that follows text. The line height never changes inside a style. Leading is never stretched or reduced to fill a page.

### 5.3 Colours

| Element | Colour |
| --- | --- |
| Document title (role on the cover) and every part title | sober blue #1F4E79 |
| Scores (figure and frame of every score) | sober blue #1F4E79 |
| All other text | ink #111111 |
| Rules (table lines, under a part heading, left rule of a quote) | rule grey #6B7280 |
| Everything else | white |

No grey text, no other colour, no filled background behind text. The automated check accepts exactly two text colours, ink and sober blue, and any other colour fails the report.

### 5.4 Layout

A4, 20 mm margins on all four sides, text column 481.9 pt wide. Fonts are embedded; the PDF never relies on a system font.

## 6. Page furniture, boxes, lists and tables

### 6.1 Header and footer

The cover has no header or footer. Every other page carries one page number at the bottom centre, in Body, format « 12 / 20 ». No running title, no company name in the header.

### 6.2 Boxes

There is one box type: the quote. It holds the question as the recruiter asked it and the candidate's answer, with a Body bold label above it (« Recruteur · 00:21 », « Candidat · 00:45 »). The quote is indented 12 pt from the text column and marked by a 2 pt ink rule on its left; no fill, no border on the other sides.

All other boxes of v3 (grey information box, action box, coloured boxes) are removed. Their content becomes a normal paragraph introduced by a Body bold label, for example « Retour de pratique », « À retenir ».

### 6.3 Corners

No shape in the document has rounded corners. No pill, no label shape, no tag, no badge. If a background or border is ever used, its corners are square.

### 6.4 Lists

A list item starts with a 3 × 3 pt square in ink, aligned on the first line, 6 pt after the left edge of the column, with the text starting 16 pt from that edge and hanging-indented. No round bullets, no dashes used as bullets, no numbered lists other than the part numbers and the question numbers drawn by the template.

### 6.5 Tables

Table header row in Body bold with a 0.8 pt rule above and below; rows separated by a 0.3 pt rule; no background fill, no zebra stripes. The first column is Body bold. Column widths are fixed per table type. A table header repeats on the next page when a table breaks. Cell padding: 4 pt left and right, 5 pt top and bottom.

### 6.6 Scores

A score is written in Body bold, sober blue, as « 3.3 / 5 » and framed by a square-cornered rectangle with a 0.8 pt sober blue outline, no radius, white inside. The frame is proportional to the score: its width is the text width plus 5.2 mm, its height one line plus 1.2 mm; the text is indented 2.6 mm inside the frame.

- Grid of a question, score table of the conclusion, criterion table of the profile and the five scores of the summary: one frame per score.
- Mean row (« Note de la question ») and global score: framed in the same way.
- Summary: the overall score stands alone above the level sentence in Title (16 pt) bold blue inside a frame 10 mm wider than the text and 1.55 lines high; the text column below it is shifted by the frame height.

The level text (« Niveau attendu ») stays in ink after the score.

## 7. Prohibited elements

| Prohibited | Example | Replacement |
| --- | --- | --- |
| Arrows of any kind | « audit → contrôle de gestion → direction financière » | « audit, contrôle de gestion, puis direction financière » |
| Non-punctuation symbols used as signs | •, ✓, ★, ►, ⇒, ✔, ☐, › | none |
| Emoji | any | none |
| Em dash and en dash | « — », « – » | comma or full stop |
| Rounded corners, pills, tags, badges | blue label « Fish » | removed (v3 already) |
| Text under 11 pt, grey text, coloured text | grey 9 pt header, grey labels | Body or Body bold in ink |
| Markdown, HTML, brackets used as markup | `**`, `##`, `<b>` | plain text |
| Repeated spaces, space before a comma or a full stop, no space after a comma or a full stop | « chiffres , projets » | single spaces, regular punctuation (section 8) |

## 8. Text normalization and typographic checks

Every string passes through `normalizeText()` before layout. The function is mechanical and language-aware:

1. Non-breaking space before « ; », « : », « ? », « ! » and inside « « » in French; a normal space in English.
2. No space before « , », « . », « ) »; exactly one space after « , », « . », « ; », « : ».
3. Single spaces between words; no space at the start or end of a line or paragraph.
4. Forbidden glyphs of section 7 replaced as listed.
5. Apostrophes: one form (’ or ') per language, the same everywhere.

The check reports any string still containing a prohibited glyph, two consecutive spaces, a space before a comma or a full stop, or a line that begins with a punctuation mark other than an opening quote. A report that fails this check is not sent; the failing fields are rewritten once by the model, then the report is regenerated.

## 9. Automated acceptance checks

Every PDF is checked before storage; the results are stored with the PDF (`report_pdfs.info`). A report that fails a blocking check is not sent to the visitor.

| Check | Rule | Blocking |
| --- | --- | --- |
| Pages | 20 or more | yes |
| Font family | Liberation Sans only, embedded | yes |
| Text styles | at most 3 distinct (size, weight) pairs drawn | yes |
| Smallest text | 11 pt or more | yes |
| Text colour | ink only | yes |
| Rounded shapes | none | yes |
| Prohibited glyphs and spacing | section 8 clean | yes |
| Overlaps | no two text boxes overlap | yes |
| Overflow | no text outside the text column | yes |
| Short pages | no page under 65 % (cover, table of contents, last content page and annex excepted) | yes |
| Colours | ink and sober blue only; blue only on titles and scores | yes |
| Annex | no vertical rule between the columns; text width = column width − 6 mm | yes |
| Last content page | at least 40 % | yes |
| Language of fixed strings | all fixed strings in the interview language | yes |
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
| repair | defective passages of an answer | same | same + 200 |

Total: 8 500 to 10 000 words. At Body 11 pt, 1.5 line height, this fills 20 pages or more with the page budget of section 4.

Stage 2, layout. One deterministic template (`pdf/layout.ts`, `pdf/compose.ts`). Two passes only: a first pass without page numbers to place the table of contents, a second pass with them. If the result is under 20 pages, part 7 is added once and the two passes run again. If a content call fails, its part is left out and disappears from the table of contents; the report is still produced.

## 12. Timing

Target: the PDF link is ready within 6 minutes after the interview ends. Content runs in two waves of 4 calls plus one repair wave; layout is a pure in-memory pass. The stored times (`report_pdfs.info.ms`: content, total) are reviewed after each production run. The e-mail goes out as soon as the PDF job is queued.

## 13. Change control and acceptance

The template lives in code, not in prompts. A change to the grid, the checks or the writing rules requires a change to this specification and a regression run on the reference plans (`backend/worker/test/fillcheck.ts`): 20 pages or more, overlaps 0, overflow 0, at most 3 text styles, smallest text 11 pt, no grey text, no rounded shape, no prohibited glyph, table of contents correct. Reports are never adjusted by hand.

Acceptance of v4.0 (all must hold on the new test report):

1. A reader finds at most three text styles on any page, all clearly legible.
2. No text is grey or under 11 pt.
3. No rounded corner, pill or tag.
4. No arrow, bullet sign, check mark or emoji in the text; lists use the square bullet of section 6.4.
5. Spacing is regular everywhere: single spaces, French punctuation spacing in French, English punctuation spacing in English.
6. The report is written in the interview language, fixed strings included.
7. All blocking checks of section 9 pass on the PDF actually delivered.

## 14. Implementation notes (2 January 2027, release v4.26)

Files: `backend/worker/src/pdf/layout.ts` (template, `Eng.defects()`), `pdf/compose.ts` (document from the plan, `checkPdf`), `pdf/strings.ts` (fixed strings `R` for the report, `E` for the free e-mail, fr/en/es/de/it; `fmt1`, `langOf`, `LANG_NAME`), `langfr.ts` (`normalizeText(lang)`, `lintDeep(v, lang)`, `RULES_PROMPT(lang)`), `reportplan.ts` (language of the plan in `meta.lang`, budgets of section 11, criteria names from the dictionary), `report.ts` (e-mail in the interview language, subject « Votre compte rendu d'entretien de cadre » / "Your executive interview summary", date, duration and reference written in that language) and `reportpdf.ts` (normalisation before layout, `blocking()` checks, results stored in `report_pdfs.info`).

Layout choices: each section heading flows with at least three following lines instead of forcing a page break; only the annex starts on a new page. Questions start on a new page only when their title, quotation and first paragraph do not fit. Lists keep a hanging indent. Annex speakers are recognised in the five languages. Annex: two columns with a 24 mm gutter, no vertical rule, text wrapped 6 mm short of the column edge. 2 January 2027, 17:00 UTC: sober blue #1F4E79 for the cover title, part titles and scores; every score inside a square 0.8 pt blue frame proportional to the text; overall score of the summary in a 16 pt frame.

Blocking checks of section 9 are evaluated before storage. The template checks (styles, size, ink, corners, glyphs) are deterministic; when a blocking check fails on a model-built plan, the plan is regenerated once and the version with fewer failures is kept. `report_pdfs.info.blocked` lists the failures, empty when the report passes.

Reference run, English interview (SaxeCap, Vice President, AI Deployment and Strategy), plan written by the model, template run on the Worker: 24 pages, 3 text styles, smallest text 11 pt, ink only, no rounded shape, 0 prohibited glyph, overlaps 0, overflow 0, no short page, last content page 67 % full, total 0.3 s for the layout.

Bilingual mode (release v4.27, 2 January 2027): `session.ts` (`FOREIGN`, `isBilingual`, `OPENINGS_BILINGUAL`, language lock `LOCK_BI` per language), `reportplan.ts` (task F « Évaluation du niveau », `SCHEMA_LANG`, `normalizeLang`, `englishShare` > 0.3 triggers task G translation `mergeFr`, `meta.language` « Français et anglais »), `report.ts` (`biLine` in the free e-mail, PDF language « fr »), `pdf/compose.ts` (part `lr`, `secNum`, page-break keep rules) and `pdf/strings.ts` (`LR_FR`). Page 2 offers the choice in `fr/index.html` (`#lang`). Typography fixes found on the first bilingual report: `frSpacing` inserts the French space before « : » and « ; » even when the model wrote none (URLs untouched, times such as 10:30 untouched), the square bullet sits on the first line of the item, and table header cells wrap inside their column. Reference plan: `plan/v5_body_bi.json` (simulated French-speaking candidate with a good but imperfect English level).
