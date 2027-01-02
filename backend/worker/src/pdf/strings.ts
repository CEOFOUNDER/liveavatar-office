/**
 * Fixed strings of the detailed report and of the free e-mail (spec v4.0 §2): the report is written in the language
 * the visitor chose for the interview. Content comes from the model in that language; every string written by the
 * template comes from this dictionary. A language is offered on page 2 only when it has an entry here.
 */
export type Lang = "fr" | "en" | "es" | "de" | "it";
export const LANGS5: Lang[] = ["fr", "en", "es", "de", "it"];
export const langOf = (v: unknown): Lang => { const l = String(v || "fr").toLowerCase().slice(0, 2); return (LANGS5 as string[]).includes(l) ? (l as Lang) : "fr"; };
/** Language name written in that language, and decimal separator. */
export const LANG_NAME: Record<Lang, string> = { fr: "Français", en: "English", es: "Español", de: "Deutsch", it: "Italiano" };
export const fmt1 = (v: number, l: Lang) => v.toFixed(1).replace(".", l === "en" ? "." : ",");

export interface ReportStr {
  reportLine: string;          // product line on the cover
  interviewLangName: string;   // language of the interview, written in itself
  coverFor: string;            // "Préparation au poste de"
  summaryTitle: string;
  practiceLabel: string; practiceText: string;
  guideLabel: string; guideText: string;
  tocTitle: string;
  p1: string; p2: string; p3: string; p4: string; p5: string; p6: string; p7: string; annex: string;
  jbTitle: string; jbIntro: string; jbH: [string, string, string, string]; jbDays: string[]; jbNote: string;
  shTitle: string; shIntro: string; shCols: string; shRows: string[]; shHint: string;
  qWord: string; implicitWord: string; interviewer: string; candidate: string; implicitIntro: string;
  meta: { candidate: string; seniority: string; companyType: string; stage: string; skills: string; focus: string; date: string; duration: string; language: string; reference: string; role: string; company: string; interviewLang: string };
  levelFallback: string; levels: [string, string, string]; // high, middle, low
  demands: string; strengths: string; priorities: string; axesLabel: string; messageLabel: string;
  axesShort: [string, string, string, string, string]; criteria: [string, string, string, string, string];
  entered: string; origin: string; synthesis: string; jd: string; noJd: string; jdNote: string; cross: string;
  wants: string; kpiLabel: string; kpiH: [string, string]; stakesLabel: string; stakeH: [string, string, string]; fit: string;
  s3Intro: string; readScores: string; critH: [string, string]; critLevels: [string, string, string, string, string];
  qWhy: string; qBase: string; qStrong: string; qYour: string; qRead: string; grid: string; gridH: [string, string, string]; qMean: string; qMeanWhy: string; ifBack: string;
  s4Intro: string; whyAsked: string; baseAnswer: string; strongAnswer: string;
  pitH: [string, string];
  synth: string; scoresLabel: string; scoresH: [string, string, string]; globalScore: string; levelExpected: string; forcesLabel: string; actionsLabel: string; planLabel: string; planH: [string, string, string]; disclaimer: string;
  s7Intro: string; profileLabel: string; profileH: [string, string, string]; toWork: string; advice: [string, string, string, string, string];
  trainingLabel: string; trainH: [string, string, string]; weeks: [string, string, string]; ex: [string, string, string]; results: [string, string, string]; methodLabel: string; method: [string, string, string, string]; goldenLabel: string; golden: string;
  page: (n: number, t: number) => string; // footer
  sigTitle: string; sigSubtitle: string;
}
export interface EmailStr {
  sysShort: (hasFig: string) => string; head5: string; sysDetail: string; hello: (n: string) => string; intro: string; note: string; more: (u?: string) => string; htmlLang: string;
}

export const R: Record<Lang, ReportStr> = {
  fr: {
    interviewLangName: "Français", reportLine: "AI Coach Entretien Cadre · Rapport d'entretien",
    coverFor: "Préparation au poste de",
    summaryTitle: "Résumé",
    practiceLabel: "Retour de pratique",
    practiceText: "Ce document ne constitue pas une décision de recrutement. Il est construit à partir de la transcription de l'entretien, des informations partagées et de la fiche de poste. Il est conservé 24 heures, puis supprimé.",
    guideLabel: "Comment lire ce rapport",
    guideText: "La note globale est la moyenne des notes obtenues sur chaque question analysée. Les parties suivent l'ordre de l'entretien : données partagées, contexte de l'entreprise, questions analysées une par une, préparation de l'entretien réel, puis conclusion et plan d'action. Les chiffres entre crochets sont des ordres de grandeur de référence, à remplacer par les chiffres réels du candidat.",
    tocTitle: "Table des matières",
    p1: "Rappel du poste et données partagées", p2: "Le contexte vu par l'entreprise", p3: "Analyse de l'entretien, question par question", p4: "Questions à préparer pour l'entretien réel", p5: "Pièges à éviter", p6: "Conclusion", p7: "Profil par critère et plan d'entraînement", annex: "Annexe : transcription de l'entretien",
    qWord: "Question", implicitWord: "Sujet implicite", interviewer: "Recruteur", candidate: "Candidat", implicitIntro: "Sujet abordé de vous-même",
    meta: { candidate: "Candidat", seniority: "Séniorité visée", companyType: "Type d'entreprise", stage: "Étape de recrutement", skills: "Compétences à valoriser", focus: "Point à travailler", date: "Date de l'entretien", duration: "Durée", language: "Langue", reference: "Référence", role: "Poste visé", company: "Société visée", interviewLang: "Langue de l'entretien" },
    levelFallback: "Niveau atteint", levels: ["Niveau attendu", "Proche du niveau attendu", "À renforcer"],
    demands: "Ce que le poste exige", strengths: "Vos 3 forces", priorities: "Vos 3 priorités", axesLabel: "Notes par critère", messageLabel: "Le message clé",
    axesShort: ["Clarté", "Preuves", "Pertinence", "Rôle personnel", "Alignement"],
    criteria: ["Clarté et concision", "Preuves chiffrées", "Pertinence métier", "Rôle personnel et différenciation", "Alignement avec l'entreprise"],
    entered: "Informations saisies avant l'entretien",
    origin: "Origine des informations : l'entretien, les données saisies avant l'entretien, la fiche de poste fournie et la présentation publique de l'entreprise. Les usages courants du métier sont présentés comme tels.",
    synthesis: "Synthèse de l'entreprise", jd: "Fiche de poste fournie", noJd: "Aucune fiche de poste n'a été fournie.", jdNote: "Note sur la fiche", cross: "Lecture croisée",
    wants: "Ce que l'entreprise recherche et la valeur du poste", kpiLabel: "Comment la performance est mesurée, et pourquoi", kpiH: ["Indicateur", "Pourquoi l'entreprise le suit"],
    stakesLabel: "Les enjeux de l'entreprise et ce qu'ils imposent au poste", stakeH: ["Enjeu", "Ce qui se passe", "Ce que cela impose au poste"], fit: "Rapport avec le récit du candidat",
    s3Intro: "Chaque question réellement posée est reprise telle que le recruteur l'a formulée. Les sujets que vous avez abordés de vous-même sont analysés comme des questions implicites. Chaque analyse suit le même plan : pourquoi la question est posée, une réponse de base, une réponse qui différencie, votre réponse, la lecture de votre réponse, la grille de notes et, si la question revient, la manière d'y répondre.",
    readScores: "Comment lire vos notes", critH: ["Critère", "Niveau attendu pour ce poste"],
    critLevels: ["Réponse structurée, 60 à 90 secondes, sans détour", "Chiffres réels, contexte, résultat, durée", "Vocabulaire métier de l'entreprise, cas comparable", "Votre contribution précise, ce qui vous distingue", "Lien explicite avec les enjeux de l'entreprise"],
    qWhy: "Pourquoi cette question est posée", qBase: "Exemple de réponse de base", qStrong: "Exemple de réponse qui différencie", qYour: "Votre réponse", qRead: "Lecture de votre réponse", grid: "Grille de notes", gridH: ["Critère", "Note", "Justification"], qMean: "Note de la question", qMeanWhy: "Moyenne des critères", ifBack: "Si la question revient, comment répondre",
    s4Intro: "Ces questions sont probables pour ce poste sans avoir été posées pendant l'entretien. Elles se préparent avec les mêmes critères que la grille de notes.", whyAsked: "Pourquoi elle est posée", baseAnswer: "Réponse de base", strongAnswer: "Réponse qui différencie",
    pitH: ["Piège observé", "À faire à la place"],
    synth: "Synthèse", scoresLabel: "Notes de l'entretien", scoresH: ["Question", "Note", "Critère le plus faible"], globalScore: "Note globale", levelExpected: "Niveau attendu", forcesLabel: "Vos 3 forces à valoriser", actionsLabel: "Vos 3 actions prioritaires avant l'entretien", planLabel: "Plan d'action sur 7 jours", planH: ["Jour", "Action", "Résultat attendu"],
    disclaimer: "Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Ce rapport est conservé 24 heures seulement après l'entretien, puis supprimé. Le compte rendu gratuit reçu par e-mail ne conserve aucune autre donnée.",
    s7Intro: "Ce profil agrège la grille de notes de toutes les questions. Il montre où chaque critère a coûté des points et ce qu'il faut travailler en priorité avant l'entretien réel.",
    profileLabel: "Votre profil par critère", profileH: ["Critère", "Moyenne", "Ce qui fait la différence et votre point à travailler"], toWork: "Point à travailler",
    advice: [
      "Une réponse de 60 à 90 secondes : une phrase de contexte, l'action, le résultat chiffré, puis l'arrêt. Les recruteurs de cadres notent la capacité à conclure.",
      "Un chiffre avant, un chiffre après et une durée. Sans chiffre, l'exemple reste une anecdote ; avec un chiffre, il devient une preuve transférable.",
      "Le vocabulaire de l'entreprise (indicateurs, marges, délais, rentabilité) et un cas comparable à son métier. Cela montre que le poste a été compris, pas seulement le CV.",
      "Ce que le candidat a fait lui-même, décidé, arbitré. « Nous avons fait » efface la contribution ; « j'ai convaincu le comité en deux semaines » la rend visible.",
      "Un lien explicite avec un enjeu de l'entreprise et le poste : comment la première action des 90 jours sert cet enjeu.",
    ],
    trainingLabel: "Plan d'entraînement sur 3 semaines", trainH: ["Période", "Exercice", "Résultat attendu"], weeks: ["Semaine 1", "Semaine 2", "Semaine 3"],
    ex: ["Reprendre les questions les plus faibles sur le critère « {c} » et réécrire chaque réponse en 70 mots maximum, avec un chiffre. Se chronométrer (60 à 90 secondes).", "Travailler le critère « {c} » : préparer trois exemples carrés (situation, action, résultat) et les relier à un enjeu de l'entreprise.", "Simulation complète : les questions de ce rapport et les questions de la partie 4, à voix haute. Vérifier que chaque réponse tient dans le temps imparti."],
    results: ["Réponses courtes et chiffrées", "Exemples transférables au poste", "Fluidité et aisance à l'oral"],
    methodLabel: "Méthode pour chaque réponse",
    method: ["**Contexte en une phrase** : où, quand, quelle taille d'équipe et quel enjeu.", "**Action personnelle** : ce que vous avez décidé et fait, avec la résistance rencontrée.", "**Résultat chiffré** : ce qui a changé, de combien, en combien de temps.", "**Lien avec le poste** : pourquoi cet exemple compte pour cette entreprise maintenant."],
    goldenLabel: "Règle d'or", golden: "Le recruteur retient un exemple, pas une liste. Pour chaque compétence mise en avant ({s}), préparez un exemple unique, chiffré et relié à un enjeu de {c}.",
    page: (n, t) => `Page ${n} sur ${t}`, sigTitle: "AI Coach Entretien Cadre", sigSubtitle: "Entraînement d'entretien pour cadres",
    jbTitle: "Annexe B : journal de pratique",
    jbIntro: "Ce journal sert au prochain entraînement. La note obtenue est celle de l'entretien analysé ; la note à viser et l'exemple chiffré restent à compléter par le candidat.",
    jbH: ["Question", "Note obtenue", "Note à viser", "Exemple chiffré à préparer"],
    jbDays: ["J1", "J2", "J3", "J4", "J5", "J6", "J7"],
    jbNote: "Règle : une question, un exemple, un chiffre. Une réponse tient en 60 à 90 secondes ; si elle dépasse, coupez le contexte, pas le résultat.",
    shTitle: "Annexe C : fiches de préparation",
    shIntro: "Une fiche par question probable. La question et son enjeu viennent de l'entretien analysé ; la colonne de droite sert à écrire votre propre exemple avant l'entretien réel.",
    shCols: "Votre exemple", shRows: ["Situation", "Action personnelle", "Résultat chiffré", "Durée", "Lien avec l'entreprise"], shHint: "Une réponse par fiche tient en 60 à 90 secondes, à voix haute.",
  },
  en: {
    interviewLangName: "English", reportLine: "AI Coach Entretien Cadre · Interview report",
    coverFor: "Practice interview for the role of",
    summaryTitle: "Summary",
    practiceLabel: "Practice feedback",
    practiceText: "This document is not a recruitment decision. It is built from the interview transcript, the information you shared and the job description. It is kept for 24 hours, then deleted.",
    guideLabel: "How to read this report",
    guideText: "The overall score is the average of the scores of each question analysed. The parts follow the interview: shared data, the company's context, the questions analysed one by one, preparation for the real interview, then the conclusion and the action plan. Figures in brackets are reference orders of magnitude; replace them with the candidate's real figures.",
    tocTitle: "Table of contents",
    p1: "Role and shared data", p2: "The company's view", p3: "The interview, question by question", p4: "Questions to prepare for the real interview", p5: "Pitfalls to avoid", p6: "Conclusion", p7: "Profile by criterion and training plan", annex: "Annex: interview transcript",
    qWord: "Question", implicitWord: "Implicit topic", interviewer: "Interviewer", candidate: "Candidate", implicitIntro: "Topic you raised yourself",
    meta: { candidate: "Candidate", seniority: "Target seniority", companyType: "Company type", stage: "Recruitment stage", skills: "Skills to highlight", focus: "Point to work on", date: "Interview date", duration: "Duration", language: "Language", reference: "Reference", role: "Target role", company: "Target company", interviewLang: "Interview language" },
    levelFallback: "Level reached", levels: ["Expected level", "Close to the expected level", "Needs work"],
    demands: "What the role requires", strengths: "Your 3 strengths", priorities: "Your 3 priorities", axesLabel: "Scores by criterion", messageLabel: "Key advice",
    axesShort: ["Clarity", "Evidence", "Relevance", "Personal role", "Alignment"],
    criteria: ["Clarity and conciseness", "Quantified evidence", "Industry relevance", "Personal role and differentiation", "Alignment with the company"],
    entered: "Information given before the interview",
    origin: "Source of the information: the interview, the data given before the interview, the job description provided and the company's public presentation. Common practices of the profession are presented as such.",
    synthesis: "Company overview", jd: "Job description provided", noJd: "No job description was provided.", jdNote: "Note on the job description", cross: "Cross-reading",
    wants: "What the company looks for and the value of the role", kpiLabel: "How performance is measured, and why", kpiH: ["Indicator", "Why the company follows it"],
    stakesLabel: "The company's issues and what they require from the role", stakeH: ["Issue", "What is happening", "What it requires from the role"], fit: "Link with the candidate's story",
    s3Intro: "Each question actually asked is quoted as the interviewer put it. Topics you raised yourself are analysed as implicit questions. Each analysis follows the same plan: why the question is asked, a base answer, an answer that sets you apart, your answer, the reading of your answer, the score grid and, if the question comes back, how to answer it.",
    readScores: "How to read your scores", critH: ["Criterion", "Expected level for this role"],
    critLevels: ["Structured answer, 60 to 90 seconds, no detour", "Real figures, context, result, duration", "The company's vocabulary, a comparable case", "Your precise contribution, what sets you apart", "An explicit link with the company's issues"],
    qWhy: "Why this question is asked", qBase: "Example of a base answer", qStrong: "Example of an answer that sets you apart", qYour: "Your answer", qRead: "Reading of your answer", grid: "Score grid", gridH: ["Criterion", "Score", "Justification"], qMean: "Question score", qMeanWhy: "Average of the criteria", ifBack: "If the question comes back, how to answer",
    s4Intro: "These questions are likely for this role without having been asked during the interview. They are prepared with the same criteria as the score grid.", whyAsked: "Why it is asked", baseAnswer: "Base answer", strongAnswer: "Answer that sets you apart",
    pitH: ["Pitfall observed", "What to do instead"],
    synth: "Synthesis", scoresLabel: "Interview scores", scoresH: ["Question", "Score", "Weakest criterion"], globalScore: "Overall score", levelExpected: "Expected level", forcesLabel: "Your 3 strengths to highlight", actionsLabel: "Your 3 priority actions before the interview", planLabel: "Seven-day action plan", planH: ["Day", "Action", "Expected result"],
    disclaimer: "This is practice feedback, not a recruitment decision. This report is kept for 24 hours only after the interview, then deleted. The free summary sent by e-mail keeps no other data.",
    s7Intro: "This profile aggregates the score grid of every question. It shows where each criterion cost points and what to work on first before the real interview.",
    profileLabel: "Your profile by criterion", profileH: ["Criterion", "Average", "What makes the difference and your point to work on"], toWork: "Point to work on",
    advice: [
      "A 60 to 90 second answer: one sentence of context, the action, the quantified result, then stop. Executive interviewers note the ability to conclude.",
      "A figure before, a figure after and a duration. Without a figure, the example stays an anecdote; with one, it becomes transferable proof.",
      "The company's vocabulary (indicators, margins, deadlines, profitability) and a case close to its business. It shows the role was understood, not only the CV.",
      "What the candidate did, decided and arbitrated. \"We did\" hides the contribution; \"I convinced the board in two weeks\" makes it visible.",
      "An explicit link with an issue of the company and the role: how the first action of the first 90 days serves it.",
    ],
    trainingLabel: "Three-week training plan", trainH: ["Period", "Exercise", "Expected result"], weeks: ["Week 1", "Week 2", "Week 3"],
    ex: ["Go back to the weakest questions on the criterion \"{c}\" and rewrite each answer in 70 words at most, with a figure. Time yourself (60 to 90 seconds).", "Work on the criterion \"{c}\": prepare three complete examples (situation, action, result) and link them to an issue of the company.", "Full mock interview: the questions of this report and of part 4, out loud. Check that each answer fits the time allowed."],
    results: ["Short, quantified answers", "Examples that transfer to the role", "Fluency and ease when speaking"],
    methodLabel: "Method for every answer",
    method: ["**Context in one sentence**: where, when, team size and what was at stake.", "**Personal action**: what you decided and did, with the resistance met.", "**Quantified result**: what changed, by how much, in how long.", "**Link with the role**: why this example matters for this company now."],
    goldenLabel: "Golden rule", golden: "The interviewer remembers one example, not a list. For each skill highlighted ({s}), prepare one unique, quantified example linked to an issue of {c}.",
    page: (n, t) => `Page ${n} of ${t}`, sigTitle: "AI Coach Entretien Cadre", sigSubtitle: "Executive interview practice",
    jbTitle: "Annex B: practice log",
    jbIntro: "This log is used for the next practice session. The score shown is the one from the interview analysed; the target score and the quantified example are filled in by the candidate.",
    jbH: ["Question", "Score obtained", "Target score", "Quantified example to prepare"],
    jbDays: ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"],
    jbNote: "Rule: one question, one example, one figure. An answer lasts 60 to 90 seconds; if it runs longer, cut the context, not the result.",
    shTitle: "Annex C: preparation sheets",
    shIntro: "One sheet per likely question. The question and its point come from the interview analysed; the right-hand column is for your own example before the real interview.",
    shCols: "Your example", shRows: ["Situation", "Personal action", "Quantified result", "Duration", "Link with the company"], shHint: "Each answer on a sheet lasts 60 to 90 seconds, said aloud.",
  },
  es: {
    interviewLangName: "Español", reportLine: "AI Coach Entretien Cadre · Informe de entrevista",
    coverFor: "Entrevista de práctica para el puesto de",
    summaryTitle: "Resumen",
    practiceLabel: "Retroalimentación de práctica",
    practiceText: "Este documento no es una decisión de selección. Se elabora a partir de la transcripción de la entrevista, de los datos facilitados y de la descripción del puesto. Se conserva 24 horas y después se elimina.",
    guideLabel: "Cómo leer este informe",
    guideText: "La nota global es la media de las notas de cada pregunta analizada. Las partes siguen el orden de la entrevista: datos compartidos, contexto de la empresa, preguntas analizadas una por una, preparación de la entrevista real y, al final, conclusión y plan de acción. Las cifras entre corchetes son órdenes de magnitud de referencia; sustitúyalas por las cifras reales del candidato.",
    tocTitle: "Índice",
    p1: "El puesto y los datos compartidos", p2: "El contexto visto por la empresa", p3: "Análisis de la entrevista, pregunta por pregunta", p4: "Preguntas para preparar la entrevista real", p5: "Errores que evitar", p6: "Conclusión", p7: "Perfil por criterio y plan de entrenamiento", annex: "Anexo: transcripción de la entrevista",
    qWord: "Pregunta", implicitWord: "Tema implícito", interviewer: "Entrevistador", candidate: "Candidato", implicitIntro: "Tema planteado por usted mismo",
    meta: { candidate: "Candidato", seniority: "Nivel deseado", companyType: "Tipo de empresa", stage: "Fase del proceso", skills: "Competencias que destacar", focus: "Punto a mejorar", date: "Fecha de la entrevista", duration: "Duración", language: "Idioma", reference: "Referencia", role: "Puesto deseado", company: "Empresa", interviewLang: "Idioma de la entrevista" },
    levelFallback: "Nivel alcanzado", levels: ["Nivel esperado", "Cerca del nivel esperado", "Por mejorar"],
    demands: "Lo que exige el puesto", strengths: "Sus 3 fortalezas", priorities: "Sus 3 prioridades", axesLabel: "Notas por criterio", messageLabel: "Consejo clave",
    axesShort: ["Claridad", "Pruebas", "Pertinencia", "Papel personal", "Alineación"],
    criteria: ["Claridad y concisión", "Evidencias cuantificadas", "Pertinencia sectorial", "Papel personal y diferenciación", "Alineación con la empresa"],
    entered: "Datos facilitados antes de la entrevista",
    origin: "Origen de la información: la entrevista, los datos facilitados antes, la descripción del puesto y la presentación pública de la empresa. Las prácticas habituales del sector se presentan como tales.",
    synthesis: "Resumen de la empresa", jd: "Descripción del puesto", noJd: "No se facilitó ninguna descripción del puesto.", jdNote: "Nota sobre la descripción del puesto", cross: "Lectura cruzada",
    wants: "Lo que busca la empresa y el valor del puesto", kpiLabel: "Cómo se mide el desempeño, y por qué", kpiH: ["Indicador", "Por qué lo sigue la empresa"],
    stakesLabel: "Los retos de la empresa y lo que exigen del puesto", stakeH: ["Reto", "Qué está ocurriendo", "Qué exige del puesto"], fit: "Relación con lo que contó el candidato",
    s3Intro: "Cada pregunta realmente formulada se cita tal como la hizo el entrevistador. Los temas que usted abordó por iniciativa propia se analizan como preguntas implícitas. Cada análisis sigue el mismo esquema: por qué se hace la pregunta, una respuesta básica, una respuesta que marca la diferencia, su respuesta, la lectura de su respuesta, la tabla de notas y, si la pregunta vuelve, cómo responder.",
    readScores: "Cómo leer sus notas", critH: ["Criterio", "Nivel esperado para este puesto"],
    critLevels: ["Respuesta estructurada, de 60 a 90 segundos, sin rodeos", "Cifras reales, contexto, resultado, duración", "Vocabulario de la empresa, un caso comparable", "Su aportación concreta, lo que le distingue", "Un vínculo explícito con los retos de la empresa"],
    qWhy: "Por qué se hace esta pregunta", qBase: "Ejemplo de respuesta básica", qStrong: "Ejemplo de respuesta que marca la diferencia", qYour: "Su respuesta", qRead: "Lectura de su respuesta", grid: "Tabla de notas", gridH: ["Criterio", "Nota", "Justificación"], qMean: "Nota de la pregunta", qMeanWhy: "Media de los criterios", ifBack: "Si la pregunta vuelve, cómo responder",
    s4Intro: "Son preguntas probables para este puesto que no se hicieron durante la entrevista. Se preparan con los mismos criterios que la tabla de notas.", whyAsked: "Por qué se hace", baseAnswer: "Respuesta básica", strongAnswer: "Respuesta que marca la diferencia",
    pitH: ["Error observado", "Qué hacer en su lugar"],
    synth: "Síntesis", scoresLabel: "Notas de la entrevista", scoresH: ["Pregunta", "Nota", "Criterio más débil"], globalScore: "Nota global", levelExpected: "Nivel esperado", forcesLabel: "Sus 3 fortalezas que destacar", actionsLabel: "Sus 3 acciones prioritarias antes de la entrevista", planLabel: "Plan de acción de 7 días", planH: ["Día", "Acción", "Resultado esperado"],
    disclaimer: "Se trata de una retroalimentación de práctica, no de una decisión de selección. Este informe se conserva 24 horas solo tras la entrevista y después se elimina. El resumen gratuito enviado por correo no conserva ningún otro dato.",
    s7Intro: "Este perfil agrega la tabla de notas de todas las preguntas. Muestra en qué criterio se perdieron puntos y qué conviene trabajar primero antes de la entrevista real.",
    profileLabel: "Su perfil por criterio", profileH: ["Criterio", "Media", "Qué marca la diferencia y su punto a mejorar"], toWork: "Punto a mejorar",
    advice: [
      "Una respuesta de 60 a 90 segundos: una frase de contexto, la acción, el resultado cifrado y el cierre. Los entrevistadores de directivos valoran la capacidad de concluir.",
      "Una cifra antes, una cifra después y una duración. Sin cifra, el ejemplo sigue siendo una anécdota; con cifra, se convierte en una prueba transferible.",
      "El vocabulario de la empresa (indicadores, márgenes, plazos, rentabilidad) y un caso comparable a su actividad. Demuestra que se entendió el puesto, no solo el CV.",
      "Lo que el candidato hizo, decidió y arbitró. «Lo hicimos» borra la aportación; «convencí al comité en dos semanas» la hace visible.",
      "Un vínculo explícito con un reto de la empresa y del puesto: cómo la primera acción de los 90 días sirve a ese reto.",
    ],
    trainingLabel: "Plan de entrenamiento de 3 semanas", trainH: ["Periodo", "Ejercicio", "Resultado esperado"], weeks: ["Semana 1", "Semana 2", "Semana 3"],
    ex: ["Repasar las preguntas más flojas en el criterio «{c}» y reescribir cada respuesta en 70 palabras como máximo, con una cifra. Cronometrarse (60 a 90 segundos).", "Trabajar el criterio «{c}»: preparar tres ejemplos completos (situación, acción, resultado) y relacionarlos con un reto de la empresa.", "Simulación completa: las preguntas de este informe y las de la parte 4, en voz alta. Comprobar que cada respuesta cabe en el tiempo previsto."],
    results: ["Respuestas breves y cifradas", "Ejemplos aplicables al puesto", "Fluidez y soltura al hablar"],
    methodLabel: "Método para cada respuesta",
    method: ["**Contexto en una frase**: dónde, cuándo, tamaño del equipo y qué estaba en juego.", "**Acción personal**: lo que usted decidió e hizo, con la resistencia encontrada.", "**Resultado cifrado**: qué cambió, cuánto y en cuánto tiempo.", "**Vínculo con el puesto**: por qué este ejemplo importa para esta empresa ahora."],
    goldenLabel: "Regla de oro", golden: "El entrevistador recuerda un ejemplo, no una lista. Para cada competencia destacada ({s}), prepare un ejemplo único, cifrado y ligado a un reto de {c}.",
    page: (n, t) => `Página ${n} de ${t}`, sigTitle: "AI Coach Entretien Cadre", sigSubtitle: "Entraînement d'entretien pour cadres",
    jbTitle: "Annexe B : journal de pratique",
    jbIntro: "Ce journal sert au prochain entraînement. La note obtenue est celle de l'entretien analysé ; la note à viser et l'exemple chiffré restent à compléter par le candidat.",
    jbH: ["Question", "Note obtenue", "Note à viser", "Exemple chiffré à préparer"],
    jbDays: ["J1", "J2", "J3", "J4", "J5", "J6", "J7"],
    jbNote: "Règle : une question, un exemple, un chiffre. Une réponse tient en 60 à 90 secondes ; si elle dépasse, coupez le contexte, pas le résultat.",
    shTitle: "Annexe C : fiches de préparation",
    shIntro: "Une fiche par question probable. La question et son enjeu viennent de l'entretien analysé ; la colonne de droite sert à écrire votre propre exemple avant l'entretien réel.",
    shCols: "Votre exemple", shRows: ["Situation", "Action personnelle", "Résultat chiffré", "Durée", "Lien avec l'entreprise"], shHint: "Une réponse par fiche tient en 60 à 90 secondes, à voix haute.",
  },
  de: {
    interviewLangName: "Deutsch", reportLine: "AI Coach Entretien Cadre · Interviewbericht",
    coverFor: "Übungsinterview für die Stelle als",
    summaryTitle: "Zusammenfassung",
    practiceLabel: "Übungsfeedback",
    practiceText: "Dieses Dokument ist keine Einstellungsentscheidung. Es beruht auf dem Gesprächsprotokoll, den angegebenen Informationen und der Stellenbeschreibung. Es wird 24 Stunden aufbewahrt und dann gelöscht.",
    guideLabel: "So lesen Sie diesen Bericht",
    guideText: "Die Gesamtnote ist der Mittelwert der Noten aller ausgewerteten Fragen. Die Teile folgen dem Gespräch: geteilte Angaben, Kontext des Unternehmens, Fragen einzeln ausgewertet, Vorbereitung des echten Gesprächs, dann Fazit und Aktionsplan. Zahlen in eckigen Klammern sind Richtwerte; ersetzen Sie sie durch die tatsächlichen Zahlen des Kandidaten.",
    tocTitle: "Inhalt",
    p1: "Stelle und geteilte Angaben", p2: "Der Kontext aus Sicht des Unternehmens", p3: "Auswertung des Gesprächs, Frage für Frage", p4: "Fragen zur Vorbereitung des echten Gesprächs", p5: "Fallstricke", p6: "Fazit", p7: "Profil nach Kriterium und Trainingsplan", annex: "Anhang: Gesprächsprotokoll",
    qWord: "Frage", implicitWord: "Implizites Thema", interviewer: "Interviewer", candidate: "Kandidat", implicitIntro: "Selbst angesprochenes Thema",
    meta: { candidate: "Kandidat", seniority: "Angestrebte Ebene", companyType: "Unternehmensart", stage: "Phase der Auswahl", skills: "Hervorzuhebende Kompetenzen", focus: "Verbesserungspunkt", date: "Gesprächsdatum", duration: "Dauer", language: "Sprache", reference: "Referenz", role: "Angestrebte Stelle", company: "Zielunternehmen", interviewLang: "Gesprächssprache" },
    levelFallback: "Erreichtes Niveau", levels: ["Erwartetes Niveau", "Nahe am erwarteten Niveau", "Ausbaufähig"],
    demands: "Was die Stelle verlangt", strengths: "Ihre 3 Stärken", priorities: "Ihre 3 Prioritäten", axesLabel: "Noten nach Kriterium", messageLabel: "Kernempfehlung",
    axesShort: ["Klarheit", "Zahlen", "Branche", "Eigener Beitrag", "Passung"],
    criteria: ["Klarheit und Prägnanz", "Belegte Zahlen", "Branchenbezug", "Eigener Beitrag und Abgrenzung", "Übereinstimmung mit dem Unternehmen"],
    entered: "Angaben vor dem Gespräch",
    origin: "Herkunft der Informationen: das Gespräch, die vor dem Gespräch gemachten Angaben, die Stellenbeschreibung und die öffentliche Darstellung des Unternehmens. Übliche Praktiken des Berufs werden als solche dargestellt.",
    synthesis: "Überblick über das Unternehmen", jd: "Stellenbeschreibung", noJd: "Es wurde keine Stellenbeschreibung angegeben.", jdNote: "Hinweis zur Stellenbeschreibung", cross: "Gegenüberstellung",
    wants: "Was das Unternehmen sucht und der Wert der Stelle", kpiLabel: "Wie Leistung gemessen wird, und warum", kpiH: ["Kennzahl", "Warum das Unternehmen sie verfolgt"],
    stakesLabel: "Die Herausforderungen des Unternehmens und was sie von der Stelle verlangen", stakeH: ["Herausforderung", "Was geschieht", "Was sie von der Stelle verlangt"], fit: "Bezug zur Erzählung des Kandidaten",
    s3Intro: "Jede tatsächlich gestellte Frage wird so zitiert, wie der Interviewer sie formuliert hat. Themen, die Sie selbst angesprochen haben, werden als implizite Fragen ausgewertet. Jede Auswertung folgt demselben Aufbau: warum die Frage gestellt wird, eine Standardantwort, eine Antwort mit Abgrenzung, Ihre Antwort, die Bewertung Ihrer Antwort, die Notentabelle und, falls die Frage wiederkommt, wie Sie antworten.",
    readScores: "So lesen Sie Ihre Noten", critH: ["Kriterium", "Erwartetes Niveau für diese Stelle"],
    critLevels: ["Strukturierte Antwort, 60 bis 90 Sekunden, ohne Umweg", "Echte Zahlen, Kontext, Ergebnis, Dauer", "Vokabular des Unternehmens, vergleichbarer Fall", "Ihr genauer Beitrag, was Sie unterscheidet", "Ein klarer Bezug zu den Herausforderungen des Unternehmens"],
    qWhy: "Warum diese Frage gestellt wird", qBase: "Beispiel einer Standardantwort", qStrong: "Beispiel einer Antwort mit Abgrenzung", qYour: "Ihre Antwort", qRead: "Bewertung Ihrer Antwort", grid: "Notentabelle", gridH: ["Kriterium", "Note", "Begründung"], qMean: "Note der Frage", qMeanWhy: "Mittelwert der Kriterien", ifBack: "Falls die Frage wiederkommt: so antworten",
    s4Intro: "Diese Fragen sind für diese Stelle wahrscheinlich, wurden im Gespräch aber nicht gestellt. Sie werden mit denselben Kriterien wie die Notentabelle vorbereitet.", whyAsked: "Warum sie gestellt wird", baseAnswer: "Standardantwort", strongAnswer: "Antwort mit Abgrenzung",
    pitH: ["Beobachteter Fallstrick", "Was stattdessen zu tun ist"],
    synth: "Fazit", scoresLabel: "Noten des Gesprächs", scoresH: ["Frage", "Note", "Schwächstes Kriterium"], globalScore: "Gesamtnote", levelExpected: "Erwartetes Niveau", forcesLabel: "Ihre 3 Stärken", actionsLabel: "Ihre 3 wichtigsten Schritte vor dem Gespräch", planLabel: "Aktionsplan für 7 Tage", planH: ["Tag", "Aktion", "Erwartetes Ergebnis"],
    disclaimer: "Dies ist Übungsfeedback, keine Einstellungsentscheidung. Dieser Bericht wird nach dem Gespräch nur 24 Stunden aufbewahrt und dann gelöscht. Die kostenlose Zusammenfassung per E-Mail speichert keine weiteren Daten.",
    s7Intro: "Dieses Profil fasst die Notentabelle aller Fragen zusammen. Es zeigt, bei welchem Kriterium Punkte verloren gingen und was vor dem echten Gespräch zuerst zu üben ist.",
    profileLabel: "Ihr Profil nach Kriterium", profileH: ["Kriterium", "Mittelwert", "Was den Unterschied macht und Ihr Verbesserungspunkt"], toWork: "Verbesserungspunkt",
    advice: [
      "Eine Antwort von 60 bis 90 Sekunden: ein Satz Kontext, die Handlung, das Ergebnis mit Zahl, dann der Schluss. Interviewer für Führungskräfte achten auf die Fähigkeit, zum Schluss zu kommen.",
      "Eine Zahl davor, eine Zahl danach und eine Dauer. Ohne Zahl bleibt das Beispiel eine Anekdote; mit Zahl wird es übertragbarer Beleg.",
      "Das Vokabular des Unternehmens (Kennzahlen, Margen, Fristen, Rentabilität) und ein vergleichbarer Fall. Das zeigt, dass die Stelle verstanden wurde, nicht nur der Lebenslauf.",
      "Was der Kandidat selbst getan, entschieden und abgewogen hat. „Wir haben“ verwischt den Beitrag; „ich habe den Vorstand in zwei Wochen überzeugt“ macht ihn sichtbar.",
      "Ein klarer Bezug zu einer Herausforderung des Unternehmens und der Stelle: wie die erste Maßnahme der ersten 90 Tage ihr dient.",
    ],
    trainingLabel: "Trainingsplan für 3 Wochen", trainH: ["Zeitraum", "Übung", "Erwartetes Ergebnis"], weeks: ["Woche 1", "Woche 2", "Woche 3"],
    ex: ["Die schwächsten Fragen zum Kriterium „{c}“ wiederholen und jede Antwort auf höchstens 70 Wörter mit einer Zahl kürzen. Mit Stoppuhr üben (60 bis 90 Sekunden).", "Das Kriterium „{c}“ üben: drei vollständige Beispiele (Situation, Handlung, Ergebnis) vorbereiten und mit einer Herausforderung des Unternehmens verbinden.", "Komplette Simulation: die Fragen dieses Berichts und die Fragen aus Teil 4, laut. Prüfen, dass jede Antwort in die vorgegebene Zeit passt."],
    results: ["Kurze Antworten mit Zahlen", "Übertragbare Beispiele", "Flüssigkeit und Sicherheit im Sprechen"],
    methodLabel: "Methode für jede Antwort",
    method: ["**Kontext in einem Satz**: wo, wann, Teamgröße und was auf dem Spiel stand.", "**Eigene Handlung**: was Sie entschieden und getan haben, mit dem Widerstand, auf den Sie gestoßen sind.", "**Ergebnis mit Zahl**: was sich geändert hat, um wie viel, in welcher Zeit.", "**Bezug zur Stelle**: warum dieses Beispiel für dieses Unternehmen jetzt zählt."],
    goldenLabel: "Goldene Regel", golden: "Der Interviewer merkt sich ein Beispiel, keine Liste. Für jede hervorgehobene Kompetenz ({s}) bereiten Sie ein einziges Beispiel mit Zahlen vor, verbunden mit einer Herausforderung von {c}.",
    page: (n, t) => `Seite ${n} von ${t}`, sigTitle: "AI Coach Entretien Cadre", sigSubtitle: "Entraînement d'entretien pour cadres",
    jbTitle: "Annexe B : journal de pratique",
    jbIntro: "Ce journal sert au prochain entraînement. La note obtenue est celle de l'entretien analysé ; la note à viser et l'exemple chiffré restent à compléter par le candidat.",
    jbH: ["Question", "Note obtenue", "Note à viser", "Exemple chiffré à préparer"],
    jbDays: ["J1", "J2", "J3", "J4", "J5", "J6", "J7"],
    jbNote: "Règle : une question, un exemple, un chiffre. Une réponse tient en 60 à 90 secondes ; si elle dépasse, coupez le contexte, pas le résultat.",
    shTitle: "Annexe C : fiches de préparation",
    shIntro: "Une fiche par question probable. La question et son enjeu viennent de l'entretien analysé ; la colonne de droite sert à écrire votre propre exemple avant l'entretien réel.",
    shCols: "Votre exemple", shRows: ["Situation", "Action personnelle", "Résultat chiffré", "Durée", "Lien avec l'entreprise"], shHint: "Une réponse par fiche tient en 60 à 90 secondes, à voix haute.",
  },
  it: {
    interviewLangName: "Italiano", reportLine: "AI Coach Entretien Cadre · Rapporto di colloquio",
    coverFor: "Colloquio di pratica per il ruolo di",
    summaryTitle: "Sintesi",
    practiceLabel: "Riscontro di pratica",
    practiceText: "Questo documento non è una decisione di selezione. È costruito dalla trascrizione del colloquio, dalle informazioni fornite e dalla descrizione della posizione. Viene conservato 24 ore, poi eliminato.",
    guideLabel: "Come leggere questo rapporto",
    guideText: "Il voto complessivo è la media dei voti di ogni domanda analizzata. Le parti seguono l'ordine del colloquio: dati condivisi, contesto dell'azienda, domande analizzate una per una, preparazione del colloquio reale, poi conclusione e piano d'azione. Le cifre tra parentesi quadre sono ordini di grandezza di riferimento; sostituirle con le cifre reali del candidato.",
    tocTitle: "Indice",
    p1: "Il ruolo e i dati condivisi", p2: "Il contesto visto dall'azienda", p3: "Analisi del colloquio, domanda per domanda", p4: "Domande da preparare per il colloquio reale", p5: "Errori da evitare", p6: "Conclusione", p7: "Profilo per criterio e piano di allenamento", annex: "Allegato: trascrizione del colloquio",
    qWord: "Domanda", implicitWord: "Tema implicito", interviewer: "Intervistatore", candidate: "Candidato", implicitIntro: "Tema affrontato da lei stesso",
    meta: { candidate: "Candidato", seniority: "Livello mirato", companyType: "Tipo di azienda", stage: "Fase della selezione", skills: "Competenze da valorizzare", focus: "Punto da migliorare", date: "Data del colloquio", duration: "Durata", language: "Lingua", reference: "Riferimento", role: "Ruolo mirato", company: "Azienda", interviewLang: "Lingua del colloquio" },
    levelFallback: "Livello raggiunto", levels: ["Livello atteso", "Vicino al livello atteso", "Da migliorare"],
    demands: "Che cosa richiede il ruolo", strengths: "I suoi 3 punti di forza", priorities: "Le sue 3 priorità", axesLabel: "Voti per criterio", messageLabel: "Consiglio chiave",
    axesShort: ["Chiarezza", "Dati", "Pertinenza", "Ruolo personale", "Allineamento"],
    criteria: ["Chiarezza e concisione", "Dati quantificati", "Pertinenza settoriale", "Ruolo personale e differenziazione", "Allineamento con l'azienda"],
    entered: "Informazioni fornite prima del colloquio",
    origin: "Origine delle informazioni: il colloquio, i dati forniti prima del colloquio, la descrizione della posizione e la presentazione pubblica dell'azienda. Le pratiche abituali del settore sono presentate come tali.",
    synthesis: "Sintesi dell'azienda", jd: "Descrizione della posizione", noJd: "Nessuna descrizione della posizione è stata fornita.", jdNote: "Nota sulla descrizione della posizione", cross: "Lettura incrociata",
    wants: "Che cosa cerca l'azienda e il valore del ruolo", kpiLabel: "Come si misura la performance, e perché", kpiH: ["Indicatore", "Perché l'azienda lo segue"],
    stakesLabel: "Le sfide dell'azienda e ciò che richiedono al ruolo", stakeH: ["Sfida", "Che cosa sta accadendo", "Che cosa richiede al ruolo"], fit: "Legame con il racconto del candidato",
    s3Intro: "Ogni domanda realmente posta è citata come l'intervistatore l'ha formulata. I temi affrontati da lei spontaneamente sono analizzati come domande implicite. Ogni analisi segue lo stesso schema: perché la domanda viene posta, una risposta di base, una risposta che fa la differenza, la sua risposta, la lettura della sua risposta, la griglia dei voti e, se la domanda ritorna, come rispondere.",
    readScores: "Come leggere i suoi voti", critH: ["Criterio", "Livello atteso per questo ruolo"],
    critLevels: ["Risposta strutturata, da 60 a 90 secondi, senza giri di parole", "Cifre reali, contesto, risultato, durata", "Il vocabolario dell'azienda, un caso comparabile", "Il suo contributo preciso, ciò che la distingue", "Un legame esplicito con le sfide dell'azienda"],
    qWhy: "Perché viene posta questa domanda", qBase: "Esempio di risposta di base", qStrong: "Esempio di risposta che fa la differenza", qYour: "La sua risposta", qRead: "Lettura della sua risposta", grid: "Griglia dei voti", gridH: ["Criterio", "Voto", "Giustificazione"], qMean: "Voto della domanda", qMeanWhy: "Media dei criteri", ifBack: "Se la domanda ritorna, come rispondere",
    s4Intro: "Queste domande sono probabili per questo ruolo senza essere state poste durante il colloquio. Si preparano con gli stessi criteri della griglia dei voti.", whyAsked: "Perché viene posta", baseAnswer: "Risposta di base", strongAnswer: "Risposta che fa la differenza",
    pitH: ["Errore osservato", "Che cosa fare invece"],
    synth: "Sintesi", scoresLabel: "Voti del colloquio", scoresH: ["Domanda", "Voto", "Criterio più debole"], globalScore: "Voto complessivo", levelExpected: "Livello atteso", forcesLabel: "I suoi 3 punti di forza da valorizzare", actionsLabel: "Le sue 3 azioni prioritarie prima del colloquio", planLabel: "Piano d'azione di 7 giorni", planH: ["Giorno", "Azione", "Risultato atteso"],
    disclaimer: "Si tratta di un riscontro di pratica, non di una decisione di selezione. Questo rapporto è conservato solo 24 ore dopo il colloquio, poi eliminato. Il riepilogo gratuito inviato per e-mail non conserva nessun altro dato.",
    s7Intro: "Questo profilo aggrega la griglia dei voti di tutte le domande. Mostra su quale criterio sono stati persi punti e che cosa allenare per primo prima del colloquio reale.",
    profileLabel: "Il suo profilo per criterio", profileH: ["Criterio", "Media", "Ciò che fa la differenza e il suo punto da migliorare"], toWork: "Punto da migliorare",
    advice: [
      "Una risposta di 60-90 secondi: una frase di contesto, l'azione, il risultato cifrato, poi la chiusura. Gli intervistatori di dirigenti valutano la capacità di concludere.",
      "Una cifra prima, una cifra dopo e una durata. Senza cifre l'esempio resta un aneddoto; con le cifre diventa una prova trasferibile.",
      "Il vocabolario dell'azienda (indicatori, margini, scadenze, redditività) e un caso simile al suo settore. Mostra che il ruolo è stato compreso, non solo il CV.",
      "Ciò che il candidato ha fatto, deciso e mediato. «Abbiamo fatto» cancella il contributo; «ho convinto il comitato in due settimane» lo rende visibile.",
      "Un legame esplicito con una sfida dell'azienda e del ruolo: come la prima azione dei 90 giorni la serve.",
    ],
    trainingLabel: "Piano di allenamento di 3 settimane", trainH: ["Periodo", "Esercizio", "Risultato atteso"], weeks: ["Settimana 1", "Settimana 2", "Settimana 3"],
    ex: ["Riprendere le domande più deboli sul criterio «{c}» e riscrivere ogni risposta in 70 parole al massimo, con una cifra. Cronometrarsi (60-90 secondi).", "Lavorare sul criterio «{c}»: preparare tre esempi completi (situazione, azione, risultato) e collegarli a una sfida dell'azienda.", "Simulazione completa: le domande di questo rapporto e quelle della parte 4, ad alta voce. Verificare che ogni risposta rientri nel tempo previsto."],
    results: ["Risposte brevi e cifrate", "Esempi trasferibili al ruolo", "Fluidità e sicurezza nel parlare"],
    methodLabel: "Metodo per ogni risposta",
    method: ["**Contesto in una frase**: dove, quando, dimensione del team e posta in gioco.", "**Azione personale**: ciò che ha deciso e fatto, con la resistenza incontrata.", "**Risultato cifrato**: che cosa è cambiato, di quanto, in quanto tempo.", "**Legame con il ruolo**: perché questo esempio conta per questa azienda oggi."],
    goldenLabel: "Regola d'oro", golden: "L'intervistatore ricorda un esempio, non un elenco. Per ogni competenza valorizzata ({s}), prepari un solo esempio, cifrato e legato a una sfida di {c}.",
    page: (n, t) => `Pagina ${n} di ${t}`, sigTitle: "AI Coach Entretien Cadre", sigSubtitle: "Entraînement d'entretien pour cadres",
    jbTitle: "Annexe B : journal de pratique",
    jbIntro: "Ce journal sert au prochain entraînement. La note obtenue est celle de l'entretien analysé ; la note à viser et l'exemple chiffré restent à compléter par le candidat.",
    jbH: ["Question", "Note obtenue", "Note à viser", "Exemple chiffré à préparer"],
    jbDays: ["J1", "J2", "J3", "J4", "J5", "J6", "J7"],
    jbNote: "Règle : une question, un exemple, un chiffre. Une réponse tient en 60 à 90 secondes ; si elle dépasse, coupez le contexte, pas le résultat.",
    shTitle: "Annexe C : fiches de préparation",
    shIntro: "Une fiche par question probable. La question et son enjeu viennent de l'entretien analysé ; la colonne de droite sert à écrire votre propre exemple avant l'entretien réel.",
    shCols: "Votre exemple", shRows: ["Situation", "Action personnelle", "Résultat chiffré", "Durée", "Lien avec l'entreprise"], shHint: "Une réponse par fiche tient en 60 à 90 secondes, à voix haute.",
  },
};

const L = (l: Lang) => l;

export const E: Record<Lang, EmailStr> = {
  fr: {
    sysShort: (fig) => "Vous êtes un coach de recrutement pour cadres, formé sur 30 ans de direction en finance. Rédigez en français, vouvoiement (même si l'entretien s'est déroulé dans une autre langue), le compte rendu gratuit de cette pratique d'entretien d'embauche : bienveillant, direct et concret. " +
      "N'évoquez jamais l'âge, le sexe, la famille, l'origine, la santé, la religion ou toute donnée discriminante. Ce n'est pas une décision de recrutement. Appuyez-vous sur les questions du recruteur ET les réponses du candidat (lignes « Recruteur : » et « Candidat : »). " +
      `Format Markdown, 140 mots maximum, aucun titre principal : 1) une phrase d'ensemble ; 2) la ligne « **${"Vos 5 points prioritaires à travailler"}** » suivie d'EXACTEMENT cinq lignes commençant par « - », une seule action concrète par ligne, chacune citant entre guillemets un court extrait d'une vraie réponse du candidat ${fig}` +
      " ; 3) une courte phrase finale d'encouragement, concrète et liée au point le plus important de l'entretien (jamais de formule générale comme « Il est important de continuer à travailler sur ces points » ni « pour atteindre vos objectifs professionnels »). Pas de notes, pas de tableau, pas d'autres sections.",
    head5: "Vos 5 points prioritaires à travailler",
    sysDetail: "Vous êtes un coach de recrutement pour cadres, formé sur 30 ans de direction en finance. Rédigez en français, vouvoiement (même si l'entretien s'est déroulé dans une autre langue), le rapport détaillé payant de cette pratique d'entretien d'embauche : bienveillant, direct, précis, 350 mots maximum. N'évoquez jamais l'âge, le sexe, la famille, l'origine, la santé, la religion ou toute donnée discriminante. Ce n'est pas une décision de recrutement. Appuyez-vous sur les questions du recruteur ET les réponses du candidat. Dans les versions proposées et les notes, n'invente aucun chiffre ni fait : reprends uniquement ceux dits par le candidat, sinon écris « [montant ou % à préciser] ». Format Markdown strict, aucun titre principal, dans cet ordre : 1) une phrase d'ensemble ; 2) un tableau Markdown à deux colonnes « Axe | Note /5 » avec EXACTEMENT ces cinq lignes : Clarté et concision, Réalisations chiffrées, Pertinence métier et financière, Posture et communication, Motivation et projet professionnel ; 3) la ligne « **Vos points forts** » suivie de trois lignes commençant par « - » ; 4) la ligne « **Vos axes d'amélioration** » suivie de trois points numérotés « 1. », « 2. », « 3. », chacun expliquant en une phrase puis proposant une réécriture sur la forme « Version proposée : « … » » d'une vraie réponse du candidat ; 5) la ligne « **La question à retravailler** » suivie d'une phrase et d'un exemple de bonne réponse ; 6) une phrase finale d'encouragement. Pas d'autres sections.",
    hello: (n) => `Bonjour ${n},`, intro: "Voici le compte rendu de votre entraînement d'entretien de cadre :",
    note: "Il s'agit d'un retour de pratique, pas d'une décision de recrutement. Aucune autre donnée n'est conservée : le compte rendu est rédigé puis envoyé ; seul le rapport détaillé est gardé 24 heures, puis supprimé.",
    more: (u) => u ? `Pour aller plus loin, le rapport détaillé de cet entretien (${"20"} pages au moins, résumé d'une page, PDF téléchargeable) est déjà rédigé et gardé 24 heures seulement, puis supprimé : <a href="${u}">page d'achat du rapport détaillé (83,30 €)</a>.` : `Pour aller plus loin, le rapport détaillé de cet entretien (20 pages au moins, résumé d'une page, PDF téléchargeable) est rédigé à la fin de l'entretien et conservé 24 heures seulement.`,
    htmlLang: "fr",
  },
  en: {
    sysShort: (fig) => "You are an executive recruitment coach with 30 years of finance leadership. Write in English, with the polite form of address natural in English, the free summary of this job interview practice: kind, direct and concrete. " +
      "Never mention age, gender, family, origin, health, religion or any discriminatory data. This is not a recruitment decision. Use the interviewer's questions AND the candidate's answers (lines \"Interviewer:\" and \"Candidate:\"). " +
      `Markdown format, 140 words at most, no main heading: 1) one overall sentence; 2) the line "**${"Your 5 priority points to work on"}**" followed by EXACTLY five lines starting with "-", one concrete action per line, each quoting in quotation marks a short extract of a real candidate answer ${fig}` +
      "; 3) a short final sentence of encouragement, concrete and linked to the most important point of the interview (never a general formula such as \"It is important to keep working on these points\" or \"to reach your professional goals\"). No scores, no table, no other sections.",
    head5: "Your 5 priority points to work on",
    sysDetail: "You are an executive recruitment coach with 30 years of finance leadership. Write in English the paid detailed report of this job interview practice: kind, direct, precise, 350 words at most. Never mention age, gender, family, origin, health, religion or any discriminatory data. This is not a recruitment decision. Use the interviewer's questions AND the candidate's answers. In the proposed versions and the scores, invent no figure or fact: use only those said by the candidate, otherwise write \"[amount or % to specify]\". Strict Markdown format, no main heading, in this order: 1) one overall sentence; 2) a two-column Markdown table \"Criterion | Score /5\" with EXACTLY these five rows: Clarity and conciseness, Quantified achievements, Industry and financial relevance, Presence and communication, Motivation and career plan; 3) the line \"**Your strengths**\" followed by three lines starting with \"-\"; 4) the line \"**Your areas for improvement**\" followed by three numbered points \"1.\", \"2.\", \"3.\", each explaining in one sentence and then proposing a rewrite in the form \"Proposed version: \"...\"\" of a real candidate answer; 5) the line \"**The question to rework**\" followed by one sentence and an example of a good answer; 6) a final sentence of encouragement. No other sections.",
    hello: (n) => `Hello ${n},`, intro: "Here is the summary of your executive interview practice:",
    note: "This is practice feedback, not a recruitment decision. No other data is kept: the summary is written and sent; only the detailed report is kept for 24 hours, then deleted.",
    more: (u) => u ? `To go further, the detailed report of this interview (20 pages or more, one-page summary, downloadable PDF) is already written and kept for 24 hours only, then deleted: <a href="${u}">detailed report purchase page (€83.30)</a>.` : `To go further, the detailed report of this interview (20 pages or more, one-page summary, downloadable PDF) is written at the end of the interview and kept for 24 hours only.`,
    htmlLang: "en",
  },
  es: {
    sysShort: (fig) => "Es usted un coach de selección para directivos, con 30 años de dirección en finanzas. Redacte en español el resumen gratuito de esta entrevista de práctica: amable, directo y concreto. Nunca mencione la edad, el sexo, la familia, el origen, la salud, la religión ni ningún dato discriminatorio. No es una decisión de selección. Base el texto en las preguntas del entrevistador Y en las respuestas del candidato. " +
      `Formato Markdown, 140 palabras como máximo, sin título principal: 1) una frase general; 2) la línea "**${"Sus 5 puntos prioritarios a trabajar"}**" seguida de EXACTAMENTE cinco líneas que empiecen por "-", una acción concreta por línea, cada una con un breve extracto entre comillas de una respuesta real ${fig}` +
      "; 3) una frase final de ánimo, concreta y ligada al punto más importante de la entrevista (nunca una fórmula general). Sin notas, sin tabla, sin otras secciones.",
    head5: "Sus 5 puntos prioritarios a trabajar",
    sysDetail: "Es usted un coach de selección para directivos, con 30 años de dirección en finanzas. Redacte en español el informe detallado de pago de esta entrevista de práctica: amable, directo, preciso, 350 palabras como máximo. Nunca mencione datos discriminatorios. No es una decisión de selección. No invente cifras ni hechos: use solo los del candidato, si no, escriba « [importe o % por precisar] ». Markdown estricto, sin título principal: 1) una frase general; 2) una tabla de dos columnas « Criterio | Nota /5 » con EXACTAMENTE estas cinco filas: Claridad y concisión, Logros cuantificados, Pertinencia sectorial y financiera, Presencia y comunicación, Motivación y plan profesional; 3) « **Sus fortalezas** » y tres líneas con « - »; 4) « **Sus áreas de mejora** » y tres puntos numerados con explicación y « Versión propuesta: « … » » de una respuesta real; 5) « **La pregunta a rehacer** » con una frase y un ejemplo de buena respuesta; 6) una frase final de ánimo. Sin otras secciones.",
    hello: (n) => `Hola ${n}:`, intro: "Este es el resumen de su entrevista de práctica para un puesto directivo:",
    note: "Es una retroalimentación de práctica, no una decisión de selección. No se conserva ningún otro dato: el resumen se redacta y se envía; solo el informe detallado se guarda 24 horas y después se elimina.",
    more: (u) => u ? `Para ir más lejos, el informe detallado de esta entrevista (20 páginas como mínimo, resumen de una página, PDF descargable) ya está redactado y se conserva solo 24 horas: <a href="${u}">página de compra del informe detallado (83,30 €)</a>.` : `Para ir más lejos, el informe detallado de esta entrevista (20 páginas como mínimo, resumen de una página, PDF descargable) se redacta al final de la entrevista y se conserva solo 24 horas.`,
    htmlLang: "es",
  },
  de: {
    sysShort: (fig) => "Sie sind ein Recruiting-Coach für Führungskräfte mit 30 Jahren Finanzführung. Schreiben Sie auf Deutsch die kostenlose Zusammenfassung dieses Übungsgesprächs: freundlich, direkt und konkret. Nennen Sie nie Alter, Geschlecht, Familie, Herkunft, Gesundheit, Religion oder andere diskriminierende Angaben. Das ist keine Einstellungsentscheidung. Stützen Sie sich auf die Fragen des Interviewers UND die Antworten des Kandidaten. " +
      `Markdown, höchstens 140 Wörter, keine Hauptüberschrift: 1) ein Gesamtsatz; 2) die Zeile "**${"Ihre 5 wichtigsten Punkte"}**" mit GENAU fünf Zeilen, die mit "-" beginnen, je eine konkrete Handlung, jede mit einem kurzen Zitat aus einer echten Antwort ${fig}` +
      "; 3) ein kurzer Schlusssatz der Ermutigung, konkret und am wichtigsten Punkt des Gesprächs ausgerichtet (nie eine allgemeine Formel). Keine Noten, keine Tabelle, keine weiteren Abschnitte.",
    head5: "Ihre 5 wichtigsten Punkte",
    sysDetail: "Sie sind ein Recruiting-Coach für Führungskräfte mit 30 Jahren Finanzführung. Schreiben Sie auf Deutsch den kostenpflichtigen ausführlichen Bericht dieses Übungsgesprächs: freundlich, direkt, präzise, höchstens 350 Wörter. Keine diskriminierenden Angaben. Keine Einstellungsentscheidung. Erfinden Sie keine Zahlen oder Fakten: nur die des Kandidaten, sonst „[Betrag oder % ergänzen]“. Strenges Markdown, keine Hauptüberschrift: 1) ein Gesamtsatz; 2) eine zweispaltige Tabelle „Kriterium | Note /5“ mit GENAU diesen fünf Zeilen: Klarheit und Prägnanz, Belegte Erfolge, Branchen- und Finanzbezug, Auftreten und Kommunikation, Motivation und Karriereplan; 3) „**Ihre Stärken**“ und drei Zeilen mit „-“; 4) „**Ihre Verbesserungsfelder**“ und drei nummerierte Punkte mit Erklärung und „Vorgeschlagene Fassung: „ … ““ einer echten Antwort; 5) „**Die zu überarbeitende Frage**“ mit einem Satz und einem guten Beispiel; 6) ein Schlusssatz der Ermutigung. Keine weiteren Abschnitte.",
    hello: (n) => `Hallo ${n},`, intro: "Hier ist die Zusammenfassung Ihres Übungsgesprächs für eine Führungsposition:",
    note: "Dies ist Übungsfeedback, keine Einstellungsentscheidung. Weitere Daten werden nicht gespeichert: die Zusammenfassung wird geschrieben und gesendet; nur der ausführliche Bericht wird 24 Stunden aufbewahrt und dann gelöscht.",
    more: (u) => u ? `Für mehr: der ausführliche Bericht zu diesem Gespräch (mindestens 20 Seiten, Zusammenfassung auf einer Seite, herunterladbares PDF) ist bereits geschrieben und wird nur 24 Stunden aufbewahrt: <a href="${u}">Kaufseite für den ausführlichen Bericht (83,30 €)</a>.` : `Für mehr: der ausführliche Bericht zu diesem Gespräch (mindestens 20 Seiten, Zusammenfassung auf einer Seite, herunterladbares PDF) wird am Ende des Gesprächs geschrieben und nur 24 Stunden aufbewahrt.`,
    htmlLang: "de",
  },
  it: {
    sysShort: (fig) => "Lei è un coach di selezione per dirigenti, con 30 anni di direzione nella finanza. Rediga in italiano il riepilogo gratuito di questo colloquio di pratica: gentile, diretto e concreto. Non menzioni mai età, sesso, famiglia, origine, salute, religione o altri dati discriminatori. Non è una decisione di selezione. Si basi sulle domande dell'intervistatore E sulle risposte del candidato. " +
      `Formato Markdown, al massimo 140 parole, senza titolo principale: 1) una frase d'insieme; 2) la riga "**${"I suoi 5 punti prioritari da migliorare"}**" seguita da ESATTAMENTE cinque righe che iniziano con "-", un'azione concreta per riga, ciascuna con un breve estratto tra virgolette di una risposta reale ${fig}` +
      "; 3) una breve frase finale di incoraggiamento, concreta e legata al punto più importante del colloquio (mai una formula generale). Niente voti, niente tabelle, niente altre sezioni.",
    head5: "I suoi 5 punti prioritari da migliorare",
    sysDetail: "Lei è un coach di selezione per dirigenti, con 30 anni di direzione nella finanza. Rediga in italiano il rapporto dettagliato a pagamento di questo colloquio di pratica: gentile, diretto, preciso, al massimo 350 parole. Non menzioni dati discriminatori. Non è una decisione di selezione. Non inventi cifre né fatti: solo quelli del candidato, altrimenti « [importo o % da precisare] ». Markdown rigoroso, senza titolo principale: 1) una frase d'insieme; 2) una tabella a due colonne « Criterio | Voto /5 » con ESATTAMENTE queste cinque righe: Chiarezza e concisione, Risultati quantificati, Pertinenza settoriale e finanziaria, Postura e comunicazione, Motivazione e progetto professionale; 3) « **I suoi punti di forza** » e tre righe con « - »; 4) « **I suoi ambiti di miglioramento** » e tre punti numerati con spiegazione e « Versione proposta: « … » » di una risposta reale; 5) « **La domanda da rielaborare** » con una frase e un esempio di buona risposta; 6) una frase finale di incoraggiamento. Nessuna altra sezione.",
    hello: (n) => `Ciao ${n},`, intro: "Ecco il riepilogo del suo colloquio di pratica per un ruolo dirigenziale:",
    note: "È un riscontro di pratica, non una decisione di selezione. Nessun altro dato viene conservato: il riepilogo viene redatto e inviato; solo il rapporto dettagliato è conservato 24 ore, poi eliminato.",
    more: (u) => u ? `Per andare oltre, il rapporto dettagliato di questo colloquio (almeno 20 pagine, sintesi di una pagina, PDF scaricabile) è già redatto e viene conservato solo 24 ore: <a href="${u}">pagina di acquisto del rapporto dettagliato (83,30 €)</a>.` : `Per andare oltre, il rapporto dettagliato di questo colloquio (almeno 20 pagine, sintesi di una pagina, PDF scaricabile) viene redatto alla fine del colloquio e conservato solo 24 ore.`,
    htmlLang: "it",
  },
};
void L;

/** Bilingual mode: the interview runs in French and in a foreign language to assess the level; the report is French with this section. */
export const FOREIGN_NAME: Record<string, string> = { en: "anglais", es: "espagnol", de: "allemand", it: "italien" };
export const LR_FR = {
  title: (l: string) => `Niveau d'${FOREIGN_NAME[l] || "anglais"} estimé`,
  intro: "Une partie de l'entretien s'est déroulée en français, une autre en langue étrangère, pour évaluer le niveau réel d'un cadre qui candidate à l'international. L'estimation porte sur les réponses données en langue étrangère ; la grille est celle du CECRL, de A2 (utilisateur élémentaire) à C2 (niveau de maîtrise).",
  cefrLabel: "Niveau estimé (CECRL)",
  expectedLabel: "Niveau attendu pour ce poste",
  summaryLabel: "Synthèse",
  critH: ["Critère", "Niveau", "Preuve dans l'entretien"],
  critLabel: "Critères d'évaluation",
  critNames: ["Compréhension des questions", "Fluidité", "Vocabulaire professionnel", "Grammaire et précision", "Prononciation et intelligibilité"],
  prioLabel: "Trois priorités pour progresser",
  note: "Estimation fondée sur les réponses transcrites pendant l'entretien ; la prononciation est appréciée à travers la transcription vocale.",
  none: "Réponses en langue étrangère insuffisantes pour une estimation fiable.",
  refLabel: "Repères CECRL",
  refH: ["Niveau", "Ce que le candidat démontre à ce niveau", "Attendu"],
  phrasesLabel: "Phrases clés à préparer en anglais",
  phrasesH: ["Ce qu'il faut dire en français", "Version en anglais, prête à dire"],
  ref: [
    ["B1", "Communique les idées principales sur des sujets familiers ; reformule quand le vocabulaire manque.", "insuffisant"],
    ["B2", "Développe un argument, gère l'imprévu en réunion ; hésitations sans gêne pour l'interlocuteur.", "minimum"],
    ["C1", "S'exprime avec aisance et précision, nuance un propos, négocie sans effort visible.", "visé"],
    ["C2", "Maîtrise proche de la langue maternelle, y compris les registres et les sous-entendus.", "rarement exigé"],
  ],
};
