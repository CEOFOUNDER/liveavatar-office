/**
 * Composes the detailed report (spec v4.0, docs/rapport-detaille-v4.md) from the plan JSON produced by the model.
 * The plan is written in the language of the interview; every fixed string comes from the dictionary in strings.ts.
 * Every page decision goes through the layout engine; the plan never controls fonts, sizes, colours or breaks.
 */
import { Eng, S, M, W, BOTTOM, TOP, levelOf, fmtScore, C } from "./layout";
import { stripTitle, normalizeText } from "../langfr";
import { R, LR_FR, langOf, type Lang, type ReportStr } from "./strings";

export interface PlanMeta { role: string; company: string; location: string; candidate: string; seniority: string; company_type: string; stage: string; skills: string; focus: string; interview_date: string; duration: string; language: string; reference: string; lang?: string }
export interface PlanQuestion { kind: string; title: string; time: string; quote: string; why: string; base_answer: string; strong_answer: string; your_answer: string; analysis: string; scores: number[]; reasons: string[]; if_returns: string[] }
export interface Plan {
  meta: PlanMeta;
  summary: { overall: number; level: string; sentence: string; demands: string[]; strengths: string[]; priorities: string[]; axes: { name: string; score: number }[]; message: string };
  role_data: { company_synthesis: string; jd_summary: string; jd_note: string; cross: string[] };
  context: { wants: string; kpis: { kpi: string; why: string }[]; stakes: { stake: string; happening: string; imposed: string }[]; fit: string };
  reading_guide: string;
  questions: PlanQuestion[];
  prepare: { question: string; why: string; base_answer: string; strong_answer: string }[];
  pitfalls: { pitfall: string; instead: string }[];
  conclusion: { synthesis: string; strengths: string[]; actions: string[]; plan: { day: string; action: string; result: string }[]; message: string };
  annex: { time: string; who: string; text: string }[];
  /** Bilingual mode (interview in French and in a foreign language): level assessment of that language. */
  language_review?: LangReview;
}
export interface LangReview { cefr: string; sentence: string; expected: string; summary: string; criteria: { name: string; level: string; evidence: string }[]; priorities: string[]; phrases?: { fr: string; en: string }[] }

export const planLang = (p: { meta?: { lang?: string } }): Lang => langOf(p?.meta?.lang);
export const qMean = (q: PlanQuestion) => q.scores.reduce((a, b) => a + b, 0) / Math.max(1, q.scores.length);
/** Overall = mean of the questions analysed (spec §10.6); the plan's own value is ignored. */
export const overall = (p: Plan) => { const qs = p.questions.filter((q) => q.scores.length === 5); return qs.length ? qs.reduce((a, q) => a + qMean(q), 0) / qs.length : p.summary.overall; };

/** Heading of a question: the template draws the type and the number (spec v4.0 §5). */
export function qHeads(p: Plan, L: ReportStr = R.fr): string[] {
  let n = 0;
  return p.questions.map((q) => {
    const t = stripTitle(q.title, L === R.fr ? "fr" : "en"), num = q.kind === "implicit" ? L.implicitWord : `${L.qWord} ${++n}`;
    return t ? `${num}, ${t}` : num;
  });
}
/** The quotation label of a question (speaker and time). */
const qSpeaker = (q: PlanQuestion, L: ReportStr) => `${q.kind === "implicit" ? L.implicitIntro : L.interviewer}, ${q.time}`;
const scoreCell = (v: number, l: Lang) => ({ text: fmtScore(v, l), bold: true, box: true });
const levelText = (v: number, L: ReportStr) => L.levels[levelOf(v)];

/** Section keys in page order; the number shown before each title is its rank (the language section shifts the rest). */
const SEC = ["p1", "p2", "p3", "lr", "p4", "p5", "p6", "p7"] as const;
const secNum = (p: Plan, k: string) => { const ks = p.language_review ? [...SEC] : SEC.filter((x) => x !== "lr"); const i = ks.indexOf(k as any); return String(i + 1); };
export function tocLabels(p: Plan, extended = false, L: ReportStr = R.fr, review?: string, journal = false, sheets = false) {
  const N = (k: string) => `${secNum(p, k)}  `;
  return [
    { level: 0, label: L.summaryTitle },
    { level: 0, label: N("p1") + L.p1 },
    { level: 0, label: N("p2") + L.p2 },
    { level: 0, label: N("p3") + L.p3 },
    ...qHeads(p, L).map((label) => ({ level: 1, label })),
    ...(p.language_review ? [{ level: 0, label: N("lr") + LR_FR.title(review || "en") }] : []),
    { level: 0, label: N("p4") + L.p4 },
    { level: 0, label: N("p5") + L.p5 },
    { level: 0, label: N("p6") + L.p6 },
    ...(extended ? [{ level: 0, label: N("p7") + L.p7 }] : []),
    ...(journal ? [{ level: 0, label: L.jbTitle }] : []),
    ...(sheets && p.prepare.length ? [{ level: 0, label: L.shTitle }] : []),
    { level: 0, label: L.annex },
  ];
}

export interface TocHit { label: string; page: number }
export interface ComposeOpts { extended?: boolean; journal?: boolean; sheets?: boolean }
export function compose(e: Eng, pIn: Plan, tocPages: TocHit[] | null, opts: ComposeOpts = {}) {
  const lang = planLang(pIn);
  const L = R[lang];
  const n = (s: string) => normalizeText(s ?? "", lang); // last guard: no forbidden glyph can reach the page
  e.lang = lang; e.pageStr = L.page;
  // The plan text has already been normalised by fixDeep(plan, lang) in reportplan/pdfFromPlan; normalise again here (idempotent).
  const p: Plan = { ...pIn, meta: { ...pIn.meta } };
  const m = p.meta;
  const role = n(m.role), company = n(m.company), location = n(m.location);
  // ---------- 1. Title page ----------
  e.firstPage = 1;
  e.y += 120;
  e.para(n(L.reportLine), { bold: true, after: 0 });
  e.y += 40;
  e.para(L.coverFor, { after: 0 });
  e.y += 10;
  { const lines = e.wrap(role, S.title, W, true); for (const l of lines) { e.y += S.title * 1.2; e.op({ k: "t", x: M, y: e.y - S.title * 0.25, size: S.title, bold: true, color: C.blue, text: l.map((r) => r.text).join("") }); } }
  e.y += 6;
  e.para(location ? `${company}${location.startsWith(company) ? ", " + location.slice(company.length).replace(/^[\s,]+/, "") : ", " + location}` : company, { after: 0 });
  e.rule(18, 0.8); e.y += 18;
  const T = L.meta;
  const rows = [[T.candidate, n(m.candidate)], [T.seniority, n(m.seniority)], [T.companyType, n(m.company_type)], [T.stage, n(m.stage)], [T.skills, n(m.skills)], [T.focus, n(m.focus)], [T.date, n(m.interview_date)], [T.duration, n(m.duration)], [T.interviewLang, L.interviewLangName], [T.reference, n(m.reference)]].filter((r) => r[1]);
  e.table([150, W - 150], [], rows, { firstColBold: true });
  // Bottom of the page: practice note and reading guide, in fixed order (no elastic spacing).
  const bottomBlock = () => {
    e.label(L.practiceLabel, 18);
    e.para(L.practiceText);
    e.label(L.guideLabel, 16);
    e.para(n(p.reading_guide) || L.guideText);
  };
  const need = e.measure(bottomBlock);
  e.y = Math.min(BOTTOM - need, Math.max(e.y + 60, TOP + 560));
  bottomBlock();
  e.breakPage();
  // ---------- 2. Summary (exactly one page) ----------
  e.h1("", L.summaryTitle);
  const ov = overall(p);
  e.y += 14;
  const bw = e.scoreBadge(fmtScore(ov, lang), M, e.y + S.title * 0.95, S.title);
  e.op({ k: "t", x: M, y: e.y + S.title + S.body * 1.4, size: S.body, color: "#111111", text: n(p.summary.level) || L.levelFallback });
  e.y += S.title * 1.55 + 2 + S.body * 1.4;
  e.para(n(p.summary.sentence));
  e.label(L.demands); e.bullets(p.summary.demands.slice(0, 3).map(n));
  e.label(L.strengths); e.bullets(p.summary.strengths.slice(0, 3).map(n));
  e.label(L.priorities); e.numbered(p.summary.priorities.slice(0, 3).map(n));
  e.label(L.axesLabel);
  e.table([W / 6, W / 6, W / 6, W / 6, W / 6, W / 6], L.axesShort.slice(0, p.summary.axes.length), [p.summary.axes.map((a) => scoreCell(a.score, lang))]);
  e.box("action", L.messageLabel, n(p.summary.message), 16);
  e.breakPage();
  // ---------- 3. Table of contents (label and page number, no leader dots) ----------
  e.h1("", L.tocTitle);
  e.y += 10;
  tocLabels(p, !!opts.extended, L, (p.meta as any).review, !!opts.journal, !!opts.sheets).forEach((t) => {
    const hit = tocPages ? tocPages.find((h) => h.label === t.label) : undefined;
    const pg = hit ? hit.page : 0;
    const x = M + t.level * 16, size = S.body, lh = size * 1.6;
    const lns = e.wrap(t.label, size, M + W - x - 36, !t.level).map((l) => l.map((r) => r.text).join(""));
    lns.forEach((label, li) => {
      e.ensure(lh * 2);
      e.y += lh * 0.78;
      e.op({ k: "t", x, y: e.y, size, bold: !t.level, color: "#111111", text: label });
      if (li === lns.length - 1) { const pw = e.width(String(pg), size); e.op({ k: "t", x: M + W - pw, y: e.y, size, color: "#111111", text: String(pg) }); }
      e.y += lh * 0.22;
    });
  });
  e.breakPage();
  // ---------- 4. Role and shared data ----------
  e.h1("1", L.p1);
  e.label(L.entered, 4);
  e.table([150, W - 150], [], [[T.role, role], [T.seniority, n(m.seniority)], [T.companyType, n(m.company_type)], [T.stage, n(m.stage)], [T.skills, n(m.skills)], [T.focus, n(m.focus)], [T.company, company], [T.interviewLang, L.interviewLangName]].filter((r) => r[1]), { firstColBold: true });
  e.para(L.origin, { gap: 10 });
  e.label(L.synthesis, 16);
  paras(e, p.role_data.company_synthesis, n);
  e.label(L.jd, 16);
  paras(e, p.role_data.jd_summary || L.noJd, n);
  if (p.role_data.jd_note) e.box("info", L.jdNote, n(p.role_data.jd_note), 12);
  e.label(L.cross, 16); e.numbered(p.role_data.cross.slice(0, 3).map(n));
  // ---------- 5. Context ----------
  e.h1("2", L.p2);
  e.label(L.wants, 4);
  paras(e, p.context.wants, n);
  e.label(L.kpiLabel, 16);
  e.table([W * 0.34, W * 0.66], L.kpiH, p.context.kpis.map((k) => [n(k.kpi), n(k.why)]));
  e.label(L.stakesLabel, 18);
  e.table([W * 0.28, W * 0.36, W * 0.36], L.stakeH, p.context.stakes.map((s) => [n(s.stake), n(s.happening), n(s.imposed)]), { firstColBold: true });
  e.box("info", L.fit, n(p.context.fit), 18);
  // ---------- 6. Questions ----------
  e.h1("3", L.p3);
  e.para(L.s3Intro);
  e.label(L.readScores);
  e.table([W * 0.3, W * 0.7], L.critH, L.criteria.map((c, i) => [c, L.critLevels[i]]), { firstColBold: true });
  const heads = qHeads(p, L);
  p.questions.forEach((q, qi) => {
    const head = heads[qi];
    const headBlock = () => {
      e.h2(head);
      e.box("quote", qSpeaker(q, L), n(q.quote));
      e.label(L.qWhy, 6); e.para(n(q.why));
    };
    const need = e.measure(headBlock);
    if (BOTTOM - e.y < need + 4 && e.fill >= 0.25) e.newPage();
    headBlock();
    e.label(L.qBase, 12); e.para(n(q.base_answer));
    e.label(L.qStrong, 12); e.para(n(q.strong_answer));
    e.label(L.qYour, 12); e.box("quote", `${L.candidate}, ${q.time}`, n(q.your_answer), 4);
    e.label(L.qRead, 12); e.para(n(q.analysis));
    e.label(L.grid, 12);
    const qm = qMean(q);
    const rows: any[][] = L.criteria.map((c, i) => [c, scoreCell(q.scores[i] ?? 0, lang), `${n(q.reasons[i] || "")} (${levelText(q.scores[i] ?? 0, L)})`]);
    rows.push([`**${L.qMean}**`, { text: fmtScore(qm, lang), bold: true, box: true }, `${L.qMeanWhy}, ${levelText(qm, L)}`]);
    e.table([W * 0.28, 60, W * 0.72 - 60], L.gridH, rows);
    e.label(L.ifBack, 16); e.bullets(q.if_returns.slice(0, 4).map(n));
  });
  // ---------- 6b. Level of the foreign language (bilingual mode) ----------
  if (p.language_review) {
    const LR = p.language_review, RN = LR_FR;
    if (BOTTOM - e.y < 260 && e.fill >= 0.25) e.newPage();
    e.y += 10;
    e.h1(secNum(p, "lr"), RN.title((p.meta as any).review || "en"));
    e.para(RN.intro);
    e.table([150, W - 150], [], [
      [RN.cefrLabel, `**${LR.cefr || "Non évalué"}**. ${n(LR.sentence) || RN.none}`],
      [RN.expectedLabel, n(LR.expected) || "non précisé"],
    ], { firstColBold: true });
    if (LR.summary) { e.label(RN.summaryLabel, 16); e.para(n(LR.summary)); }
    const keep = (blk: () => void) => { if (BOTTOM - e.y < e.measure(blk) && e.fill >= 0.25) e.newPage(); blk(); };
    if (LR.criteria.length) keep(() => {
      e.label(RN.critLabel, 16);
      e.table([W * 0.28, 52, W * 0.72 - 52], RN.critH, LR.criteria.map((c) => [n(c.name), { text: c.level || "n.a.", bold: true }, n(c.evidence)]), { firstColBold: true });
    });
    if (LR.priorities.length) { e.label(RN.prioLabel, 16); e.numbered(LR.priorities.slice(0, 3).map(n)); }
    if (LR.phrases && LR.phrases.length) keep(() => {
      e.label(RN.phrasesLabel, 18);
      e.table([W * 0.48, W * 0.52], RN.phrasesH, LR.phrases.slice(0, 5).map((x) => [n(x.fr), n(x.en)]), { firstColBold: true });
    });
    keep(() => {
      e.label(RN.refLabel, 18);
      e.table([52, W * 0.56 - 52, W * 0.44], RN.refH, RN.ref.map((r) => [r[0] === LR.cefr ? { text: r[0], bold: true } : r[0], n(r[1]), n(r[2])]), { firstColBold: true });
    });
    e.para(RN.note, { gap: 14 });
    e.y += 14;
  }
  // ---------- 7. Prepare ----------
  e.h1(secNum(p, "p4"), L.p4);
  e.para(L.s4Intro);
  p.prepare.slice(0, 5).forEach((q) => {
    e.h2(n(q.question));
    e.label(L.whyAsked, 4); e.para(n(q.why));
    e.label(L.baseAnswer, 12); e.para(n(q.base_answer));
    e.label(L.strongAnswer, 12); e.para(n(q.strong_answer));
  });
  // ---------- 8. Pitfalls ----------
  e.h1(secNum(p, "p5"), L.p5);
  e.table([W * 0.4, W * 0.6], L.pitH, p.pitfalls.slice(0, 6).map((x) => [n(x.pitfall), n(x.instead)]), { firstColBold: true });
  // ---------- 9. Conclusion ----------
  e.h1(secNum(p, "p6"), L.p6);
  e.label(L.synth, 4); paras(e, p.conclusion.synthesis, n);
  e.label(L.scoresLabel, 16);
  e.table([W * 0.5, 60, W * 0.5 - 60], L.scoresH, [
    ...p.questions.map((q) => [n(q.title), scoreCell(qMean(q), lang), L.criteria[q.scores.indexOf(Math.min(...q.scores))] || ""]),
    [`**${L.globalScore}**`, { text: fmtScore(ov, lang), bold: true, box: true }, `${L.levelExpected}, ${n(p.summary.level) || L.levelFallback}`],
  ]);
  e.label(L.forcesLabel, 16); e.bullets(p.conclusion.strengths.slice(0, 3).map(n));
  e.label(L.actionsLabel, 16); e.numbered(p.conclusion.actions.slice(0, 3).map(n));
  e.label(L.planLabel, 16);
  e.table([58, W * 0.56 - 58, W * 0.44], L.planH, p.conclusion.plan.slice(0, 7).map((x) => [n(x.day), n(x.action), n(x.result)]), { firstColBold: true });
  // The closing box and signature stay on one page (spec v4.0 §8: no page left half empty by a split).
  const closeBlock = () => {
    e.box("action", L.messageLabel, n(p.conclusion.message), 16);
    e.para(L.disclaimer, { gap: 14 });
    e.para(L.sigTitle, { bold: true, gap: 8 });
    e.para(L.sigSubtitle);
  };
  if (BOTTOM - e.y < e.measure(closeBlock) && e.fill >= 0.25) e.newPage();
  closeBlock();
  // ---------- 9b. Criterion profile and training plan (deterministic; added when the report needs its 20 pages) ----------
  if (opts.extended) {
    e.h1(secNum(p, "p7"), L.p7);
    e.para(L.s7Intro);
    e.label(L.profileLabel, 8);
    const sc = p.questions.filter((q) => q.scores.length === 5);
    const crit = L.criteria.map((c, i) => {
      const vals = sc.map((q) => q.scores[i]);
      const m2 = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
      const wi = vals.length ? vals.indexOf(Math.min(...vals)) : -1;
      const weakQ = wi >= 0 ? sc[wi] : null;
      const tip = weakQ && weakQ.if_returns && weakQ.if_returns[0] ? n(weakQ.if_returns[0]) : L.advice[i];
      return { c, i, m: m2, tip };
    });
    e.table([W * 0.24, 72, W * 0.76 - 72], L.profileH, crit.map((x) => [x.c, scoreCell(x.m, lang), `${L.advice[x.i]} ${L.toWork}: ${x.tip}`]), { firstColBold: true });
    const weak = [...crit].sort((a, b) => a.m - b.m);
    e.label(L.trainingLabel, 18);
    e.table([W * 0.18, W * 0.54, W * 0.28], L.trainH, L.weeks.map((w, i) => [w, L.ex[i].replace("{c}", weak[i].c), L.results[i]]), { firstColBold: true });
    e.label(L.methodLabel, 18);
    e.numbered(L.method.map((x) => x.replace(/^\*\*([^*]+)\*\*: /, "**$1**. ")));
    const skills = n(m.skills) || (lang === "fr" ? "vos compétences clés" : "your key skills");
    const comp = company || (lang === "fr" ? "l'entreprise" : "the company");
    e.box("action", L.goldenLabel, L.golden.replace("{s}", skills).replace("{c}", comp), 16);
  }
  // ---------- 9c. Practice log (deterministic; added only when the report still misses pages) ----------
  if (opts.journal) {
    e.breakPage();
    e.h1("", L.jbTitle);
    e.para(L.jbIntro, { gap: 10 });
    const rows: any[][] = p.questions.map((q) => [n(q.title), fmtScore(qMean(q), lang), "", ""]);
    L.jbDays.forEach((d) => rows.push([d, "", "", ""]));
    e.table([W * 0.4, 64, 64, W * 0.6 - 128], L.jbH, rows, { firstColBold: true });
    e.box("action", L.goldenLabel, L.jbNote, 16);
  }
  // ---------- 9d. Preparation sheets (deterministic; added only when the report still misses pages) ----------
  if (opts.sheets && p.prepare.length) {
    e.breakPage();
    e.h1("", L.shTitle);
    e.para(L.shIntro, { gap: 10 });
    p.prepare.slice(0, 5).forEach((q) => {
      const block = () => {
        e.h2(n(q.question));
        e.para(n(q.why), { gap: 8 });
        e.label(`${L.shCols} (${L.shRows[0]}, ${L.shRows[1].toLowerCase()}, ${L.shRows[2].toLowerCase()})`, 4);
        const rows = L.shRows.map((r) => [r, " "]);
        e.table([W * 0.34, W * 0.66], [], rows, { firstColBold: true });
        e.y += 8;
      };
      if (BOTTOM - e.y < e.measure(block) && e.fill >= 0.25) e.newPage();
      block();
    });
    e.para(L.shHint, { gap: 10 });
  }
  // ---------- 10. Annex ----------
  e.breakPage();
  e.h1("", L.annex);
  e.y += 8;
  const GUT = 24, colW = (W - GUT) / 2, tw = colW - 6, lh = S.body * 1.32;
  let col = 0, colTop = 0;
  const colX = () => M + col * (colW + GUT);
  const blocks = p.annex.map((a) => {
    const who = /^(candidat|candidate|candidato|kandidat)/i.test(a.who) ? L.candidate : L.interviewer;
    const lines = e.wrap(n(a.text), S.body, tw);
    return { a, who, lines, h: lh * 1.9 + lines.length * lh + 8 };
  });
  const total = blocks.reduce((s2, x) => s2 + x.h, 0);
  const CAP = BOTTOM - TOP;
  const target = total <= 2 * CAP ? total / 2 : Infinity;
  e.annexPages.push(e.page);
  colTop = e.y;
  let acc = 0;
  for (const bk of blocks) {
    if (acc >= target && col === 0) { col = 1; e.y = colTop; }
    if (e.y + bk.h > BOTTOM) {
      if (col === 0) { col = 1; e.y = colTop; } else { e.newPage(); e.annexPages.push(e.page); colTop = TOP; col = 0; }
    }
    e.y += lh * 1.25;
    e.op({ k: "t", x: colX(), y: e.y, size: S.body, bold: true, color: "#111111", text: `${bk.who}, ${bk.a.time === "—" || bk.a.time === "-" ? "" : bk.a.time}`.replace(/, $/, "") });
    e.y += lh * 0.35 + 6;
    bk.lines.forEach((l, i) => { if (i) e.y += lh; e.line(l, colX(), e.y + S.body * 0.78, S.body); });
    e.y += S.body * 0.3 + 10;
    acc += bk.h;
  }
  return e.tocs;
}

function paras(e: Eng, t: string, n: (s: string) => string) {
  for (const s of String(t || "").split(/\n\s*\n/).map(n).filter(Boolean)) e.para(s, { after: 0 }), (e.y += S.body * 0.5);
}

export const SIG = { title: "AI Coach Entretien Cadre", subtitle: "Entraînement d'entretien pour cadres" };

/** Automatic checks (spec v4.0 §7). */
export function checkPdf(e: Eng, sizes: number[], fonts: string[]) {
  const fills = e.fills();
  const fa = e.annexPages.length ? Math.min(...e.annexPages) : fills.length;
  const skip = new Set([0, 2, fills.length - 1, fa - 1, ...e.annexPages]);
  const short = fills.map((f, i) => ({ page: i + 1, fill: Math.round(f * 100) })).filter((x) => !skip.has(x.page - 1) && x.fill < 65);
  const lastFill = fills.length > 1 ? fills[Math.max(1, fa - 1)] : 1;
  const d = e.defects();
  return {
    lastFill: Math.round(lastFill * 100),
    lastFillOk: lastFill >= 0.4,
    pages: e.pages.length,
    fonts: fonts.length === 1 ? ["Liberation Sans"] : fonts,
    sizes: sizes.length,
    maxSizes: d.stylesOk && sizes.length <= 3,
    styles: d.styles, stylesOk: d.stylesOk, minSize: d.minSize, minSizeOk: d.minSizeOk, inkOnly: d.inkOnly, noRadius: d.radius, glyphs: d.glyphs.length,
    minFillOk: short.length === 0,
    shortPages: short,
    fills: fills.map((f) => Math.round(f * 100)),
  };
}
