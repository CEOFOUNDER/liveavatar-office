/**
 * Writing and typography rules for the detailed report and the free e-mail (spec v4.0 §6).
 * The text is written in the language of the interview; the rules apply to that language.
 *
 * normalizeText() removes the defects that can be repaired mechanically: dashes and arrows become a comma,
 * bullet glyphs and separators are removed, punctuation spacing follows the language, no Markdown, no emoji.
 * lint() lists the remaining defects; reportplan.ts asks the model for one repair when lint() is not empty.
 */
import { type Lang } from "./pdf/strings";

export interface Issue { rule: string; text: string; hint: string }

/** Glyphs that are not punctuation (spec v4.0 §6). */
const GLYPHS = /[→←↑↓↔⇒⇔•◦▪▫‣⁃➤▶►✔✓✗✘★☆●◆|]/gu;
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;

interface Rules { em_dash: string; contrast: RegExp; contrastHint: string; passive: RegExp; passiveHint: string; slogans: RegExp; slogansHint: string; filler: RegExp; fillerHint: string; vague: RegExp; vagueHint: string; superlative: RegExp; superlativeHint: string; imperative: RegExp; imperativeHint: string; imperativeOk: Set<string> }
const RULES: Record<"fr" | "other", Rules> = {
  fr: {
    em_dash: "pas de tiret cadratin ni demi-cadratin",
    contrast: /(ce n'est (pas|qu'un|qu'une)|il ne s'agit pas|non pas\b|n'est pas (un |une |le |la )?[^.]{2,50}? mais\b|pas seulement|ne se limit\w+ pas|ne consiste pas|ce qui compte, c'est|la vraie (question|clé))/i, contrastHint: "pas de tournure « ce n'est pas X, c'est Y » ni « il ne s'agit pas de »",
    passive: /\b(a|ont|avait|avaient) été\b|\b(est|sont|reste|restent) (évalué|jugé|perçu|reconnu|considéré|utilisé|attendu|vu comme)/i, passiveHint: "voix active",
    slogans: /\b(véritable\w*|clé de voûte|levier\w*|atout\w*|incontournable\w*|crucial\w*|essentiel\w*|in fine|paradigme|game[- ]?changer|se démarquer|propuls\w+|holistique|décoder|plongée|révolution\w*|catalyseur\w*|synergi\w*|accélérateur\w*|transformateur\w*|clé du succès|arme fatale|sans faille|en profondeur)/i, slogansHint: "pas de slogans ni de superlatifs",
    filler: /\b(à l'ère|dans le monde (de|d'|du)|dans le paysage|écosystème|à l'heure (de|du|où)|n'hésitez pas|force est de constater|il est important de|il convient de|notons que|soulignons que|rappelons que|ajoutons que|en effet,|en somme|pour conclure,|pour résumer,)\b/i, fillerHint: "pas de formule « à l'ère de… » ni de remplissage (n'hésitez pas, il est important de)",
    vague: /\b(entre autres|etc\.|plusieurs aspects|divers\w*|de manière générale|en quelque sorte|une multitude|nombreux aspects|à bien des égards)\b/i, vagueHint: "pas de mots vagues",
    superlative: /\b(extrêmement|incroyablement|absolument|vraiment|totalement|parfaitement)\b/i, superlativeHint: "pas d'intensifieurs vides",
    imperative: /(^|[.!?;:]\s+|«\s*)(Concentrez|Montrez|Délivrez|Mentionnez|Reprenez|Terminez|Évitez|Liez|Ajoutez|Choisissez|Soyez|Allez|Faites|Citez|Précisez|Quantifiez|Démontrez|Expliquez|Illustrez|Rappelez|Mettez|Utilisez|Vérifiez|Reliez|Commencez|Construisez|Travaillez|Structurez|Appuyez|Ancrez|Donnez|Clarifiez|Reformulez|Priorisez|Préparez|Développez|Valorisez|Pointez|Listez|Repérez|Entraînez|Chiffrez|Étayez|Nommez|Formulez|Pensez)\b/,
    imperativeHint: "constat au présent, pas d'impératif dans ce champ",
    imperativeOk: new Set(["if_returns", "instead", "actions", "plan"]),
  },
  other: {
    em_dash: "no em or en dash",
    contrast: /\b(not\b[^.]{1,40}\bbut\b|it's not\b|it is not\b|isn't about\b|is not about\b|more than just\b|not only\b[^.]{1,40}\bbut also\b|what really matters\b|the real (question|key)\b|rather than a\b)/i, contrastHint: "no \"it's not X, it's Y\" construction, no \"not only ... but also\"",
    passive: /\b(is|are|was|were|has been|have been|had been|been|being) (assessed|judged|perceived|recognised|recognized|considered|used|expected|seen|measured|valued|evaluated|rated)\b|\b(was|were) (asked|given|told|shown)\b/i, passiveHint: "active voice",
    slogans: /\b(genuine|key pillar|lever(age)?|asset|must-have|game[- ]?changer|paradigm|unlock\w*|unleash\w*|holistic|revolution\w*|catalyst\w*|synerg\w*|transformative|secret sauce|silver bullet|seamless\w*|empower\w*|journey|dive deep|deep dive)\b/i, slogansHint: "no slogans, no buzzwords",
    filler: /\b(in today's world|in the world of|in the landscape|ecosystem|at the era|in this fast[- ]paced|it is important to|it should be noted|it is worth noting|needless to say|in conclusion|to sum up|let's)\b/i, fillerHint: "no empty formulas (it is important to, in today's world)",
    vague: /\b(among others|etc\.|several aspects|various|in general|in a way|a multitude|numerous aspects|in many respects)\b/i, vagueHint: "no vague words",
    superlative: /\b(extremely|incredibly|absolutely|truly|totally|perfectly|very much)\b/i, superlativeHint: "no empty intensifiers",
    imperative: /(^|[.!?;:]\s+|["“]\s*)(Concentrate|Show|Highlight|Mention|Revisit|End|Avoid|Link|Add|Choose|Be|Go|Make|Cite|Specify|Quantify|Demonstrate|Explain|Illustrate|Remember|Put|Use|Check|Connect|Start|Build|Work|Structure|Support|Anchor|Give|Clarify|Reformulate|Prioritise|Prioritize|Prepare|Develop|Emphasise|Emphasize|Point|List|Identify|Train|Quantify|Back|Name|Phrase|Think|Practise|Practice|Rehearse|Record|Write)\b/,
    imperativeHint: "statement in the present tense, no imperative in this field",
    imperativeOk: new Set(["if_returns", "instead", "actions", "plan"]),
  },
};

const NBSP = "\u00A0";
/** French punctuation spacing (narrow no-break space before ; : ? ! and inside guillemets). */
export const frSpacing = (s: string) => s.replace(/(\p{L}) *(?!:\/)([:;])/gu, "$1" + NBSP + "$2").replace(/([^\s]) *([?!])/g, "$1" + NBSP + "$2").replace(/«\s*/g, "«" + NBSP).replace(/\s*»/g, NBSP + "»");

/** Mechanical typography (spec v4.0 §6), language-aware. */
export function normalizeText(t: string, lang: Lang = "fr"): string {
  let s = String(t ?? "")
    .normalize("NFC")
    .replace(/\\n/g, " ")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*(?:→|=>|⇒|->)\s*/g, ", ")
    .replace(/\s*[·•◦▪▫‣⁃➤▶►|]\s*/g, ", ")
    .replace(GLYPHS, "")
    .replace(EMOJI, "")
    .replace(/\*\*|__|`|^#{1,6}\s+/gm, "")
    .replace(/\s*!\s*/g, ". ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/,\s*,+/g, ",")
    .replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")
    .replace(/\s*\(\)\s*/g, " ")
    .replace(/^[\s,;:]+/, "")
    .trim();
  s = lang === "fr" ? frSpacing(s) : s.replace(/\s+([,.;:])/g, "$1");
  return s;
}
/** Kept for compatibility: French text. */
export const fixText = (t: string) => normalizeText(t, "fr");

export function lintText(key: string, t: string, out: Issue[], lang: Lang = "fr") {
  const s = String(t ?? "");
  if (!s) return;
  const R = lang === "fr" ? RULES.fr : RULES.other;
  const add = (rule: string, i: number, hint: string) => out.push({ rule, text: snippet(s, i), hint });
  if (/[—–]/.test(s)) add("em_dash", s.search(/[—–]/), R.em_dash);
  let m: RegExpExecArray | null;
  if ((m = R.contrast.exec(s))) add("contrast", m.index, R.contrastHint);
  if ((m = R.passive.exec(s))) add("passive", m.index, R.passiveHint);
  if ((m = R.slogans.exec(s))) add("slogan", m.index, R.slogansHint);
  if ((m = R.filler.exec(s))) add("filler", m.index, R.fillerHint);
  if ((m = R.vague.exec(s))) add("vague", m.index, R.vagueHint);
  if ((m = R.superlative.exec(s))) add("superlative", m.index, R.superlativeHint);
  if (/!/.test(s)) add("exclamation", s.indexOf("!"), lang === "fr" ? "pas de point d'exclamation" : "no exclamation mark");
  if (GLYPHS.test(s)) add("glyph", 0, lang === "fr" ? "pas de flèches, puces ni symboles" : "no arrows, bullets or symbols");
  GLYPHS.lastIndex = 0;
  if (!R.imperativeOk.has(key)) { const i = s.search(R.imperative); if (i >= 0) add("imperative", Math.max(0, i), R.imperativeHint); }
}

function snippet(s: string, i: number) { const a = Math.max(0, i - 30), b = Math.min(s.length, i + 50); return (a ? "…" : "") + s.slice(a, b).replace(/\s+/g, " ") + (b < s.length ? "…" : ""); }

export function lintDeep(v: any, lang: Lang = "fr", key = "", out: Issue[] = []): Issue[] {
  if (typeof v === "string") lintText(key, v, out, lang);
  else if (Array.isArray(v)) v.forEach((x) => lintDeep(x, lang, key, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) lintDeep(x, lang, k, out);
  return out;
}

export function fixDeep<T>(v: T, lang: Lang = "fr"): T {
  if (typeof v === "string") return normalizeText(v, lang) as any;
  if (Array.isArray(v)) return v.map((x) => fixDeep(x, lang)) as any;
  if (v && typeof v === "object") { const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = fixDeep(x, lang); return o; }
  return v;
}

/** Removes inline origin tags ([[fiche]], [[typique]], [[hypothèse]]) and normalises the text. */
export function stripTags(t: string, lang: Lang = "fr"): string {
  return normalizeText(String(t ?? "")
    .replace(/\s*\[\[(fiche|typique|hypothèse|hypothese|typical|estimate|assumption)\]\]\s*/gi, " ")
    .replace(/\s*\[(fiche|typique|hypothèse|typical|estimate|assumption)\]\s*/gi, " "), lang);
}

const TITLE_PREFIX = /^\s*(question|sujet implicite|sujet|th[eè]me|implicit topic|topic|thème)\s*\d*\s*[.:,)\-—–·]+\s*/i;
export function stripTitle(t: string, lang: Lang = "fr"): string {
  const s = normalizeText(String(t ?? "").replace(TITLE_PREFIX, ""), lang).replace(/[,.;:]+$/, "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Style instructions given to the model, in the interview language. */
export function RULES_PROMPT(lang: Lang = "fr"): string {
  if (lang === "fr") return (
    "Style obligatoire (texte en français). Phrases simples, voix active, présent ou passé. Aucun tiret cadratin ni demi-cadratin. " +
    "Interdits : « ce n'est pas X, c'est Y », « il ne s'agit pas de », « non pas … mais », « pas seulement », « ce qui compte, c'est » ; " +
    "slogans et superlatifs (véritable, clé de voûte, levier, atout, incontournable, crucial, essentiel, révolution, catalyseur) ; " +
    "formules creuses (à l'ère de, dans le monde de, dans le paysage, écosystème) ; mots vagues (divers, plusieurs aspects, entre autres, etc.) ; " +
    "intensifieurs (extrêmement, vraiment, absolument) ; formules de remplissage (n'hésitez pas, il est important de, il convient de, notons que) ; voix passive (a été, ont été, est jugé) ; point d'exclamation ; emoji ; Markdown ; étiquettes ; flèches, puces et symboles. " +
    "L'impératif n'est autorisé que dans les champs « if_returns », « instead », « actions » et « plan ». Ailleurs, des constats : « La réponse cite trois projets, sans chiffre » et non « Ne citez pas trois projets sans chiffre »."
  );
  return (
    `Mandatory style (text written in ${lang === "en" ? "English" : "the interview language, " + lang}). Simple sentences, active voice, present or past tense. No em dash or en dash. ` +
    "Banned: \"it's not X, it's Y\", \"it is not about\", \"not only ... but also\", \"what really matters\"; " +
    "slogans and buzzwords (genuine, key pillar, lever, asset, must-have, game changer, revolution, catalyst, seamless, journey); " +
    "empty formulas (in today's world, in the world of, in the landscape, ecosystem); vague words (various, several aspects, among others, etc.); " +
    "intensifiers (extremely, incredibly, truly, absolutely); filler (it is important to, it should be noted, needless to say); passive voice (has been, have been, was judged); exclamation mark; emoji; Markdown; labels; arrows, bullets and symbols. " +
    "The imperative is allowed only in the fields \"if_returns\", \"instead\", \"actions\" and \"plan\". Elsewhere, statements: \"The answer cites three projects, with no figure\", not \"Do not cite three projects with no figure\"."
  );
}
