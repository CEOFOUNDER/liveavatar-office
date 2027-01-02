/**
 * Writing rules for the detailed report (spec v3, §5). The report is written in French: the rules below apply to the
 * French text produced by the model, whatever the language of the specification.
 *
 * Two functions: fixText() removes the defects that can be repaired mechanically (em dash, exclamation mark, repeated
 * spaces); lint() lists the remaining defects. reportplan.ts asks the model for one repair when lint() is not empty.
 */

export interface Issue { rule: string; text: string; hint: string }

const RULES: { rule: string; re: RegExp; hint: string }[] = [
  { rule: "em_dash", re: /[—–]/, hint: "pas de tiret cadratin ni demi-cadratin" },
  { rule: "contrast", re: /(ce n'est (pas|qu'un|qu'une)|il ne s'agit pas|non pas\b|n'est pas (un |une |le |la )?[^.]{2,50}? mais\b|pas seulement|ne se limit\w+ pas|ne consiste pas|ce qui compte, c'est|la vraie (question|clé))/i, hint: "pas de tournure « ce n'est pas X, c'est Y » ni « il ne s'agit pas de »" },
  { rule: "passive", re: /\b(a|ont|avait|avaient) été\b|\b(est|sont|reste|restent) (évalué|jugé|perçu|reconnu|considéré|utilisé|attendu|vu comme)/i, hint: "voix active" },
  { rule: "slogan", re: /\b(véritable\w*|clé de voûte|levier\w*|atout\w*|incontournable\w*|crucial\w*|essentiel\w*|in fine|paradigme|game[- ]?changer|se démarquer|propuls\w+|holistique|décoder|plongée|révolution\w*|catalyseur\w*|synergi\w*|accélérateur\w*|transformateur\w*|clé du succès|arme fatale|sans faille|en profondeur)/i, hint: "pas de slogans ni de superlatifs" },
  { rule: "era", re: /\b(à l'ère|dans le monde (de|d'|du)|dans le paysage|écosystème|à l'heure (de|du|où))/i, hint: "pas de formule « à l'ère de… » ni « dans le monde de… »" },
  { rule: "vague", re: /\b(entre autres|etc\.|plusieurs aspects|divers\w*|de manière générale|en quelque sorte|une multitude|nombreux aspects|à bien des égards)\b/i, hint: "pas de mots vagues" },
  { rule: "superlative", re: /\b(extrêmement|incroyablement|absolument|vraiment|totalement|parfaitement)\b/i, hint: "pas d'intensifieurs vides" },
  { rule: "exclamation", re: /!/, hint: "pas de point d'exclamation" },
  { rule: "filler", re: /\b(n'hésitez pas|force est de constater|il est important de|il convient de|notons que|soulignons que|rappelons que|ajoutons que|en effet,|en somme|pour conclure,|pour résumer,)\b/i, hint: "pas de formule de remplissage" },
];

/** Imperative openers: allowed only in advice slots (if_returns, instead, actions, plan, strengths? no). */
const IMPERATIVE = /(^|[.!?;:]\s+|«\s*)(Concentrez|Montrez|Délivrez|Mentionnez|Reprenez|Terminez|Évitez|Liez|Ajoutez|Choisissez|Soyez|Allez|Faites|Citez|Précisez|Quantifiez|Démontrez|Expliquez|Illustrez|Rappelez|Mettez|Utilisez|Vérifiez|Reliez|Commencez|Construisez|Travaillez|Structurez|Appuyez|Ancrez|Donnez|Clarifiez|Reformulez|Priorisez|Préparez|Développez|Valorisez|Pointez|Listez|Repérez|Entraînez|Chiffrez|Étayez|Nommez|Formulez|Pensez)\b/;

/** Slots where the model writes constats (no imperative). */
const CONSTATIVE = new Set(["why", "analysis", "company_synthesis", "jd_summary", "jd_note", "wants", "synthesis", "sentence", "message", "base_answer", "strong_answer", "your_answer", "kpi", "why", "stake", "happening", "imposed", "fit", "pitfall", "strong_answer", "result"]);

export function fixText(t: string): string {
  return String(t ?? "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*!\s*/g, ". ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/,\s*,/g, ",")
    .trim();
}

export function lintText(key: string, t: string, out: Issue[]) {
  const s = String(t ?? "");
  if (!s) return;
  for (const r of RULES) { const m = r.re.exec(s); if (m) out.push({ rule: r.rule, text: snippet(s, m.index), hint: r.hint }); }
  if (CONSTATIVE.has(key) && IMPERATIVE.test(s)) out.push({ rule: "imperative", text: snippet(s, Math.max(0, s.search(IMPERATIVE))), hint: "constat au présent, pas d'impératif dans ce champ" });
}

function snippet(s: string, i: number) { const a = Math.max(0, i - 30), b = Math.min(s.length, i + 50); return (a ? "…" : "") + s.slice(a, b).replace(/\s+/g, " ") + (b < s.length ? "…" : ""); }

/** Walks every string of the plan (or of a raw model answer) and lists the defects. */
export function lintDeep(v: any, key = "", out: Issue[] = []): Issue[] {
  if (typeof v === "string") lintText(key, v, out);
  else if (Array.isArray(v)) v.forEach((x) => lintDeep(x, key, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) lintDeep(x, k, out);
  return out;
}

/** Mechanical repair of every string (in place, on a copy). */
export function fixDeep<T>(v: T): T {
  if (typeof v === "string") return fixText(v) as any;
  if (Array.isArray(v)) return v.map((x) => fixDeep(x)) as any;
  if (v && typeof v === "object") { const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = fixDeep(x); return o; }
  return v;
}

/** Removes the inline origin tags ([[fiche]], [[typique]], [[hypothèse]]) and their spacing. */
export function stripTags(t: string): string {
  return fixText(String(t ?? "")
    .replace(/\s*\[\[(fiche|typique|hypothèse|hypothese)\]\]\s*/gi, " ")
    .replace(/\s*\[(fiche|typique|hypothèse)\]\s*/gi, " ")
    .replace(/\s+([.,;:])/g, "$1"));
}

/** Question titles: the template draws the number and the type, so the title is a plain noun phrase. */
export function stripTitle(t: string): string {
  const s = String(t ?? "").replace(/^\s*(question|sujet implicite|sujet|th[eè]me)\s*\d*\s*[.:,·)\-—–]+\s*/i, "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export const RULES_PROMPT =
  "Style obligatoire (texte en français). Phrases simples, voix active, présent ou passé. Aucun tiret cadratin ni demi-cadratin. " +
  "Interdits : « ce n'est pas X, c'est Y », « il ne s'agit pas de », « non pas … mais », « pas seulement », « ce qui compte, c'est » ; " +
  "slogans et superlatifs (véritable, clé de voûte, levier, atout, incontournable, crucial, essentiel, révolution, catalyseur) ; " +
  "formules creuses (à l'ère de, dans le monde de, dans le paysage, écosystème) ; mots vagues (divers, plusieurs aspects, entre autres, etc.) ; " +
  "intensifieurs (extrêmement, vraiment, absolument) ; formules de remplissage (n'hésitez pas, il est important de, il convient de, notons que) ; voix passive (a été, ont été, est jugé) ; point d'exclamation ; emoji ; Markdown ; étiquettes. " +
  "L'impératif n'est autorisé que dans les champs « if_returns », « instead », « actions » et « plan ». Ailleurs, des constats : « La réponse cite trois projets, sans chiffre » et non « Ne citez pas trois projets sans chiffre ».";
