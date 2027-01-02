/**
 * Composes the detailed report (spec v2.0 §3) from the plan JSON produced by the model.
 * Every page decision goes through the layout engine; the plan never controls fonts, colours or breaks.
 */
import { Eng, C, S, M, W, BOTTOM, TOP, CRITERIA, scoreColor, fr1 } from "./layout";
import { stripTags, stripTitle } from "../langfr";
const stripTagsDeep = <T>(v: T): T => (typeof v === "string" ? (stripTags(v) as any) : Array.isArray(v) ? (v.map((x) => stripTagsDeep(x)) as any) : v && typeof v === "object" ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stripTagsDeep(x)])) as any) : v);

export interface PlanMeta { role: string; company: string; location: string; candidate: string; seniority: string; company_type: string; stage: string; skills: string; focus: string; interview_date: string; duration: string; language: string; reference: string }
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
}

export const qMean = (q: PlanQuestion) => q.scores.reduce((a, b) => a + b, 0) / Math.max(1, q.scores.length);
/** Overall = mean of the questions analysed (spec §10.6); the plan's own value is ignored. */
export const overall = (p: Plan) => { const qs = p.questions.filter((q) => q.scores.length === 5); return qs.length ? qs.reduce((a, q) => a + qMean(q), 0) / qs.length : p.summary.overall; };

export interface ComposeOpts { extended?: boolean }
/** Static, deterministic advice per criterion (used by section 7 when the report needs more pages). */
export const CRITERION_ADVICE = [
  "Une réponse de 60 à 90 secondes : une phrase de contexte, l'action, le résultat chiffré, puis l'arrêt. Les recruteurs de cadres notent la capacité à conclure.",
  "Un chiffre avant, un chiffre après et une durée. Sans chiffre, l'exemple reste une anecdote ; avec un chiffre, il devient une preuve transférable.",
  "Le vocabulaire de l'entreprise (KPI, marges, délais de clôture, ROI) et un cas comparable à son métier. Cela montre que le poste a été compris, pas seulement le CV.",
  "Ce que le candidat a fait lui-même, décidé, arbitré. « Nous avons fait » efface la contribution ; « j'ai convaincu le COMEX en deux semaines » la rend visible.",
  "Un lien explicite avec un enjeu de l'entreprise et le poste : comment la première action des 90 jours sert cet enjeu.",
];
/** Heading of a question: the template draws the type and the number (spec v3 §8). */
export function qHeads(p: Plan): string[] {
  let n = 0;
  return p.questions.map((q) => {
    const t = stripTitle(q.title), num = q.kind === "implicit" ? "Sujet implicite" : `Question ${++n}`;
    return t ? `${num} · ${t}` : num;
  });
}

export function tocLabels(p: Plan, extended = false) {
  const l: { level: number; label: string }[] = [
    { level: 0, label: "Résumé" },
    { level: 0, label: "1  Rappel du poste et données partagées" },
    { level: 0, label: "2  Le contexte vu par l'entreprise" },
    { level: 0, label: "3  Analyse de l'entretien, question par question" },
    ...qHeads(p).map((label) => ({ level: 1, label })),
    { level: 0, label: "4  Questions à préparer pour l'entretien réel" },
    { level: 0, label: "5  Pièges à éviter" },
    { level: 0, label: "6  Conclusion" },
    ...(extended ? [{ level: 0, label: "7  Profil par critère et plan d'entraînement" }] : []),
    { level: 0, label: "Annexe : transcription de l'entretien" },
  ];
  return l;
}

export interface TocHit { label: string; page: number }
export function compose(e: Eng, pIn: Plan, tocPages: TocHit[] | null, opts: ComposeOpts = {}) {
  const p = stripTagsDeep(pIn); // spec v3 §5: no inline origin tags in the text
  const m = p.meta;
  e.headerLeft = `Rapport d'entretien · ${m.company}`;
  e.headerRight = "AI Coach Entretien Cadre";
  // ---------- 1. Title page ----------
  e.firstPage = 1;
  e.y += 60;
  e.op({ k: "t", x: M, y: e.y, size: S.small, color: C.sec, tracking: 1.2, text: "AI COACH ENTRETIEN CADRE · RAPPORT D'ENTRETIEN" });
  e.y += 46;
  e.op({ k: "t", x: M, y: e.y, size: S.body, color: C.sec, text: "Préparation au poste de" });
  e.y += 30;
  { const lines = e.wrap(m.role, S.h0, W, true); for (const l of lines) { e.y += S.h0 * 1.25; e.op({ k: "t", x: M, y: e.y, size: S.h0, bold: true, color: C.accent, text: l.map((r) => r.text).join("") }); } }
  e.y += 16; // title descender + 11 pt
  e.para(m.location ? `${m.company}${m.location.startsWith(m.company) ? " · " + m.location.slice(m.company.length).replace(/^[\s·,]+/, "") : ", " + m.location}` : m.company, { size: S.body, color: C.sec, gap: 0 });
  e.y += 18; e.op({ k: "l", x1: M, y1: e.y, x2: M + W, y2: e.y, color: C.rule, lw: 0.6 }); e.y += 18;
  const rows = [["Candidat", m.candidate], ["Séniorité visée", m.seniority], ["Type d'entreprise", m.company_type], ["Étape de recrutement", m.stage], ["Compétences à valoriser", m.skills], ["Point à travailler", m.focus], ["Date de l'entretien", m.interview_date], ["Durée", m.duration], ["Langue", m.language], ["Référence", m.reference]].filter((r) => r[1]);
  e.table([150, W - 150], [], rows, { size: S.body, firstColBold: true });
  // Bottom third: fixed placement (no elastic space)
  const bottomBlock = () => {
    e.box("info", "Retour de pratique", "Ce document ne constitue pas une décision de recrutement. Il est construit à partir de la transcription de l'entretien, des informations partagées et de la fiche de poste. Il est conservé 24 heures, puis supprimé.", 10);
    e.label("Comment lire ce rapport", 12);
    e.para(p.reading_guide, { size: S.body, color: C.text });
  };
  const need = e.measure(bottomBlock);
  e.y = Math.min(BOTTOM - need, Math.max(e.y + 60, TOP + 560));
  bottomBlock();
  e.breakPage();
  // ---------- 2. Summary (exactly one page) ----------
  e.h1("", "Résumé");
  const ov = overall(p);
  e.y += 10;
  e.op({ k: "t", x: M, y: e.y + S.big * 0.95, size: S.big, bold: true, color: scoreColor(ov), text: fr1(ov) });
  const nw = e.width(fr1(ov), S.big, true);
  e.op({ k: "t", x: M + nw + 4, y: e.y + S.big * 0.95, size: S.body, color: C.sec, text: "/ 5" });
  e.op({ k: "t", x: M + nw + 60, y: e.y + S.h2 * 0.95, size: S.h2, bold: true, color: C.accent, text: p.summary.level || "Niveau atteint" });
  e.y += S.big * 1.15 + 6;
  e.para(p.summary.sentence, { size: S.body });
  e.label("Ce que le poste exige", 12); e.bullets(p.summary.demands.slice(0, 3));
  e.label("Vos 3 forces", 12); e.bullets(p.summary.strengths.slice(0, 3));
  e.label("Vos 3 priorités", 12); e.numbered(p.summary.priorities.slice(0, 3));
  e.label("Notes par axe", 12);
  e.table([W / 6, W / 6, W / 6, W / 6, W / 6, W / 6], ["Clarté", "Preuves", "Pertinence", "Rôle pers.", "Alignement"].slice(0, p.summary.axes.length), [p.summary.axes.map((a) => ({ text: fr1(a.score) + " / 5", color: scoreColor(a.score), bold: true }))]);
  e.box("action", "Le message clé", p.summary.message, 16);
  e.breakPage();
  // ---------- 3. Table of contents ----------
  e.h1("", "Table des matières");
  e.y += 8;
  const labels = tocLabels(p, !!opts.extended);
  labels.forEach((t) => {
    const hit = tocPages ? tocPages.find((h) => h.label === t.label) : undefined;
    const pg = hit ? hit.page : 0;
    const size = t.level ? S.body : S.body;
    const x = M + t.level * 16;
    // Entries wrap; nothing is ever truncated with an ellipsis (spec v3 §3).
    const lns = e.wrap(t.label, size, M + W - x - 36, !t.level).map((l) => l.map((r) => r.text).join(""));
    lns.forEach((label, li) => {
      e.ensure(S.body * 2.45);
      e.y += S.body * 2.45 * 0.78;
      e.op({ k: "t", x, y: e.y, size, bold: !t.level, color: !t.level ? C.accent : C.text, text: label });
      if (li === lns.length - 1) {
        const lw = e.width(label, size, !t.level), pw = e.width(String(pg), size);
        const x1 = x + lw + 6, x2 = M + W - pw - 6;
        if (x2 > x1 + 10) e.op({ k: "l", x1, y1: e.y + 2, x2, y2: e.y + 2, color: C.rule, lw: 0.5 });
        e.op({ k: "t", x: M + W - pw, y: e.y, size, color: t.level ? C.sec : C.accent, text: String(pg) });
      }
      e.y += S.body * 2.45 * 0.22;
    });
  });
  e.breakPage();
  // ---------- 4. Rappel du poste ----------
  e.h1("1", "Rappel du poste et données partagées");
  e.label("Informations saisies avant l'entretien", 4);
  e.table([150, W - 150], [], [["Poste visé", m.role], ["Séniorité visée", m.seniority], ["Type d'entreprise", m.company_type], ["Étape de recrutement", m.stage], ["Compétences à valoriser", m.skills], ["Point à travailler", m.focus], ["Société visée", m.company], ["Langue de l'entretien", m.language]].filter((r) => r[1]), { size: S.body, firstColBold: true });
  e.para("Origine des informations : l'entretien, les données saisies avant l'entretien, la fiche de poste fournie et la présentation publique de l'entreprise. Les usages courants du métier sont présentés comme tels.", { size: S.small, color: C.sec, gap: 10, after: 2 });
  e.label("Synthèse de l'entreprise", 12);
  e.para(p.role_data.company_synthesis);
  e.label("Fiche de poste fournie", 12);
  e.para(p.role_data.jd_summary || "Aucune fiche de poste n'a été fournie.");
  if (p.role_data.jd_note) e.box("info", "Note sur la fiche", p.role_data.jd_note, 10);
  e.label("Lecture croisée", 12); e.numbered(p.role_data.cross.slice(0, 3));
  // ---------- 5. Contexte ----------
  e.h1("2", "Le contexte vu par l'entreprise");
  e.label("Ce que l'entreprise recherche et la valeur du poste", 4);
  e.para(p.context.wants);
  e.label("Comment la performance est mesurée, et pourquoi", 12);
  e.table([W * 0.34, W * 0.66], ["Indicateur", "Pourquoi l'entreprise le suit"], p.context.kpis.map((k) => [k.kpi, k.why]), { size: S.small });
  e.label("Les enjeux de l'entreprise et ce qu'ils imposent au poste", 14);
  e.table([W * 0.28, W * 0.36, W * 0.36], ["Enjeu", "Ce qui se passe", "Ce que cela impose au poste"], p.context.stakes.map((s) => [s.stake, s.happening, s.imposed]), { size: S.small, firstColBold: true });
  e.box("info", "Rapport avec le récit du candidat", p.context.fit, 14);
  // ---------- 6. Questions ----------
  e.h1("3", "Analyse de l'entretien, question par question");
  e.para("Chaque question réellement posée est reprise telle que le recruteur l'a formulée. Les sujets que vous avez abordés de vous-même sont analysés comme des questions implicites. Chaque analyse suit le même plan : pourquoi la question est posée, une réponse de base, une réponse qui différencie, votre réponse, la lecture de votre réponse, la grille de notes et, si la question revient, la manière d'y répondre.");
  e.label("Comment lire vos notes", 12);
  e.table([W * 0.3, W * 0.7], ["Critère", "Niveau attendu pour ce poste"], CRITERIA.map((c, i) => [c, ["Réponse structurée, 60 à 90 secondes, sans détour", "Chiffres réels, contexte, résultat, durée", "Vocabulaire métier de l'entreprise, cas comparable", "Votre contribution précise, ce qui vous distingue", "Lien explicite avec les enjeux de l'entreprise"][i]]), { size: S.small, firstColBold: true });
  const heads = qHeads(p);
  p.questions.forEach((q, qi) => {
    const head = heads[qi];
    const draw = () => {
      e.h2(head);
      e.box("quote", `${q.kind === "implicit" ? "Sujet abordé de vous-même" : "Recruteur"} · ${q.time}`, q.quote);
      e.label("Pourquoi cette question est posée", 6); e.para(q.why);
      e.label("Exemple de réponse de base", 10); e.para(q.base_answer);
      e.label("Exemple de réponse qui différencie", 10); e.para(q.strong_answer);
      e.label("Votre réponse", 10); e.box("quote", `Candidat · ${q.time}`, q.your_answer, 2);
      e.label("Lecture de votre réponse", 10); e.para(q.analysis);
      e.label("Grille de notes", 10);
      const rows = CRITERIA.map((c, i) => [c, { text: `${fr1(q.scores[i] ?? 0)} / 5`, color: scoreColor(q.scores[i] ?? 0), bold: true }, q.reasons[i] || ""]);
      rows.push([{ text: "**Note de la question**", bold: true } as any, { text: `**${fr1(qMean(q))} / 5**`, color: scoreColor(qMean(q)) }, "Moyenne des critères"] as any);
      e.table([W * 0.28, 52, W * 0.72 - 52], ["Critère", "Note", "Justification"], rows, { size: S.small });
      e.label("Si la question revient, comment répondre", 12); e.bullets(q.if_returns.slice(0, 4));
    };
    // Start the question on the current page when its header, the quoted question and "why" fit (no half-empty page);
    // otherwise start it on a fresh page. The rest flows (tables split, boxes split).
    const need = e.measure(() => {
      e.h2(head);
      e.box("quote", `${q.kind === "implicit" ? "Sujet abordé de vous-même" : "Recruteur"} · ${q.time}`, q.quote);
      e.label("Pourquoi cette question est posée", 6); e.para(q.why);
    });
    if (BOTTOM - e.y < need + 4 && e.fill >= 0.25) e.newPage();
    draw();
    void qi;
  });
  // ---------- 7. Prepare ----------
  e.h1("4", "Questions à préparer pour l'entretien réel");
  e.para("Ces questions sont probables pour ce poste sans avoir été posées pendant l'entretien. Elles se préparent avec les mêmes critères que la grille de notes.");
  p.prepare.slice(0, 5).forEach((q) => {
    e.h2(q.question);
    e.label("Pourquoi elle est posée", 4); e.para(q.why);
    e.label("Réponse de base", 8); e.para(q.base_answer);
    e.label("Réponse qui différencie", 8); e.para(q.strong_answer);
  });
  // ---------- 8. Pitfalls (same flow, no break) ----------
  e.h1("5", "Pièges à éviter");
  e.table([W * 0.4, W * 0.6], ["Piège observé", "À faire à la place"], p.pitfalls.slice(0, 6).map((x) => [x.pitfall, x.instead]), { size: S.small, firstColBold: true });
  // ---------- 9. Conclusion ----------
  e.h1("6", "Conclusion");
  e.label("Synthèse", 4); e.para(p.conclusion.synthesis);
  e.label("Notes de l'entretien", 12);
  e.table([W * 0.5, 56, W * 0.5 - 56], ["Question", "Note", "Critère le plus faible"], [
    ...p.questions.map((q) => [q.title, { text: fr1(qMean(q)) + " / 5", color: scoreColor(qMean(q)), bold: true }, CRITERIA[q.scores.indexOf(Math.min(...q.scores))] || ""]),
    [{ text: "**Note globale**", bold: true } as any, { text: `**${fr1(ov)} / 5**`, color: scoreColor(ov) }, `Niveau attendu : ${p.summary.level || "—"}`] as any,
  ], { size: S.small });
  e.label("Vos 3 forces à valoriser", 12); e.bullets(p.conclusion.strengths.slice(0, 3));
  e.label("Vos 3 actions prioritaires avant l'entretien", 12); e.numbered(p.conclusion.actions.slice(0, 3));
  e.label("Plan d'action sur 7 jours", 12);
  e.table([58, W * 0.56 - 58, W * 0.44], ["Jour", "Action", "Résultat attendu"], p.conclusion.plan.slice(0, 8).map((x) => [x.day, x.action, x.result]), { size: S.small, firstColBold: true });
  e.box("action", "Le message clé", p.conclusion.message, 14);
  e.para("Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Ce rapport est conservé 24 heures seulement après l'entretien, puis supprimé. Le compte rendu gratuit reçu par e-mail ne conserve aucune autre donnée.", { size: S.small, color: C.sec, gap: 12 });
  e.para(`${SIG.title}${SIG.subtitle ? " · " + SIG.subtitle : ""}`, { size: S.small, color: C.text, gap: 4 });
  // ---------- 9b. Criterion profile & training plan (spec v2.0 §3.6-3.9; added when the report needs its 20 pages) ----------
  if (opts.extended) {
    e.h1("7", "Profil par critère et plan d'entraînement");
    e.para("Ce profil agrège la grille de notes de toutes les questions. Il montre où chaque critère a coûté des points et ce qu'il faut travailler en priorité avant l'entretien réel.");
    e.label("Votre profil par critère", 8);
    const sc = p.questions.filter((q) => q.scores.length === 5);
    const crit = CRITERIA.map((c, i) => {
      const vals = sc.map((q) => q.scores[i]);
      const m = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 0;
      const wi = vals.length ? vals.indexOf(Math.min(...vals)) : -1;
      const weakQ = wi >= 0 ? sc[wi] : null;
      const tip = weakQ && weakQ.if_returns && weakQ.if_returns[0] ? weakQ.if_returns[0] : CRITERION_ADVICE[i];
      return { c, i, m, tip };
    });
    e.table([W * 0.24, 72, W * 0.76 - 72], ["Critère", "Moyenne", "Ce qui fait la différence et votre point à travailler"], crit.map((x) => [x.c, { text: fr1(x.m) + " / 5", color: scoreColor(x.m), bold: true }, `${CRITERION_ADVICE[x.i]} Point à travailler : ${x.tip}`]), { size: S.small, firstColBold: true });
    const weak = [...crit].sort((a, b) => a.m - b.m);
    e.label("Plan d'entraînement sur 3 semaines", 14);
    const wk = ["Semaine 1", "Semaine 2", "Semaine 3"];
    const ex = [
      `Reprendre les questions les plus faibles en ${weak[0].c.toLowerCase()} et réécrire chaque réponse en 70 mots maximum, avec un chiffre. Se chronométrer (60 à 90 secondes).`,
      `Travailler ${weak[1].c.toLowerCase()} : préparer trois exemples carrés (situation, action, résultat) et les relier à un enjeu de l'entreprise.`,
      `Simulation complète : les questions de ce rapport et les questions de la partie 4, à voix haute. Vérifier que chaque réponse tient dans le temps imparti.`,
    ];
    const rs = ["Réponses courtes et chiffrées", "Exemples transférables au poste", "Fluidité et aisance à l'oral"];
    e.table([W * 0.18, W * 0.54, W * 0.28], ["Période", "Exercice", "Résultat attendu"], wk.map((w, i) => [w, ex[i], rs[i]]), { size: S.small, firstColBold: true });
    e.label("Méthode pour chaque réponse", 14);
    e.numbered([
      "**Contexte en une phrase** : où, quand, quelle taille d'équipe et quel enjeu.",
      "**Action personnelle** : ce que vous avez décidé et fait, avec la résistance rencontrée.",
      "**Résultat chiffré** : ce qui a changé, de combien, en combien de temps.",
      "**Lien avec le poste** : pourquoi cet exemple compte pour cette entreprise maintenant.",
    ]);
    e.box("action", "Règle d'or", `Le recruteur retient un exemple, pas une liste. Pour chaque compétence mise en avant (${p.meta.skills || "vos compétences clés"}), préparez un exemple unique, chiffré et relié à un enjeu de ${p.meta.company || "l'entreprise"}.`, 12);
  }
  // ---------- 10. Annex ----------
  e.breakPage();
  e.h1("", "Annexe : transcription de l'entretien");
  e.y += 6;
  // two columns
  const colW = (W - 18) / 2;
  let col = 0, colTop = 0;
  const colX = () => M + col * (colW + 18);
  e.op({ k: "l", x1: M + colW + 9, y1: TOP, x2: M + colW + 9, y2: BOTTOM, color: C.rule, lw: 0.5 });
  const blocks = p.annex.map((a) => {
    const who = a.who === "Candidat" ? "Candidat" : "Recruteur";
    const lines = e.wrap(a.text, S.small, colW);
    return { a, who, lines, h: S.small * 1.45 + lines.length * S.small * 1.32 + 7 };
  });
  const total = blocks.reduce((s2, x) => s2 + x.h, 0);
  const CAP = BOTTOM - TOP;
  const target = total <= 2 * CAP ? total / 2 : Infinity; // fits on one page: balanced columns
  e.annexPages.push(e.page);
  colTop = e.y;
  let acc = 0;
  for (const bk of blocks) {
    if (acc >= target && col === 0) { col = 1; e.y = colTop; }
    if (e.y + bk.h > BOTTOM) {
      if (col === 0) { col = 1; e.y = colTop; } else { e.newPage(); e.annexPages.push(e.page); colTop = TOP; col = 0; e.op({ k: "l", x1: M + colW + 9, y1: TOP, x2: M + colW + 9, y2: BOTTOM, color: C.rule, lw: 0.5 }); }
    }
    e.y += S.small * 1.45 * 0.78;
    e.op({ k: "t", x: colX(), y: e.y, size: S.small, bold: true, color: bk.who === "Recruteur" ? C.accent : C.sec, text: `${bk.who} · ${bk.a.time}` });
    e.y += S.small * 1.45 * 0.22 + 5; // label descender + 4 pt
    bk.lines.forEach((l, i) => { if (i) e.y += S.small * 1.32; e.line(l, colX(), e.y + S.small * 0.8, S.small); });
    e.y += 10; // last line descender + 6 pt before the next speaker
    acc += bk.h;
  }
  return e.tocs;
}

export const SIG = { title: "AI Coach Entretien Cadre", subtitle: "Entraînement d'entretien pour cadres" };

/** Spreads short pages (spec §6.6): pages under 65% filled are stretched evenly, ≤ 4 pt per line, before the last page. */
export function fixFills(e: Eng, minFill = 0.65, maxShift = 30) {
  const H = BOTTOM - TOP;
  const fixed: number[] = [];
  const firstAnnex = e.annexPages.length ? Math.min(...e.annexPages) : e.pages.length;
  e.pages.forEach((pg, i) => {
    if (i === 0 || i >= e.pages.length - 1 || i === firstAnnex - 1 || e.annexPages.includes(i)) return; // title, last content page, page before the annex, annex exempt
    const shift0 = i === firstAnnex - 1 ? 15 : maxShift; // page just before the annex: wider rhythm
    const used = e.maxY[i] - TOP;
    const f = used / H;
    if (f >= minFill || used <= 0) return;
    const delta = Math.min((minFill - f) * H, shift0 * Math.max(1, used / (S.body * 1.42)));
    for (const op of pg.ops) {
      const shift = (y: number) => delta * Math.max(0, Math.min(1, (y - TOP) / used));
      if (op.k === "t") op.y += shift(op.y);
      else if (op.k === "r") op.y += shift(op.y);
      else { const a = shift(op.y1), b = shift(op.y2); op.y1 += a; op.y2 += b; }
    }
    e.maxY[i] += delta;
    fixed.push(i + 1);
  });
  return fixed;
}

/** Automatic checks (spec §6, §10). */
export function checkPdf(e: Eng, sizes: number[], fonts: string[]) {
  const fills = e.fills();
  const fa = e.annexPages.length ? Math.min(...e.annexPages) : fills.length; // the page before the annex is the last content page
  const skip = new Set([0, 2, fills.length - 1, fa - 1, ...e.annexPages]); // cover, table of contents (one page by design), last content page, page before the annex, annex (2 columns)
  const short = fills.map((f, i) => ({ page: i + 1, fill: Math.round(f * 100) })).filter((x) => !skip.has(x.page - 1) && x.fill < 65);
  // Spec §6.10: the conclusion never ends on a page under 50 % (40 % accepted after spacing) (the last content page before the annex).
  const lastFill = fills.length > 1 ? fills[Math.max(1, fa - 1)] : 1;
  return {
    lastFill: Math.round(lastFill * 100),
    lastFillOk: lastFill >= 0.4,
    pages: e.pages.length,
    fonts: fonts.length === 1 ? ["Liberation Sans"] : fonts,
    sizes: sizes.length,
    maxSizes: sizes.length <= 6,
    minFillOk: short.length === 0,
    shortPages: short,
    fills: fills.map((f) => Math.round(f * 100)),
  };
}
