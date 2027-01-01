"""Mesures par scénario : langue du recruteur, références au contexte (poste, entreprise, fiche de poste), solde, compte rendu.
Usage: python3 metrics.py  -> metrics.json + table sur stdout."""
import glob, json, os, re

E = "/home/ubuntu/lvwork/e2e"
STOP = {
    "de": r"\b(und|Sie|der|die|das|ist|nicht|mit|für|wir|Ihre)\b",
    "es": r"\b(usted|para|con|pero|una|nosotros|su|más|también|qué)\b",
    "it": r"\b(Lei|per|con|una|che|non|molto|sua|sono|della)\b",
    "en": r"\b(the|you|your|and|with|have|about|what|how)\b",
    "fr": r"\b(vous|votre|des|une|avec|pour|quand|quel|comment|nous)\b",
}
CTX = {
    "s00_trial_fr": (["clôture", "finance", "transformation", "IA"], ["grand groupe", "industri"]),
    "s01_cfo_en": (["finance", "clôture", "trésor", "cash", "fiscal", "contrôle", "comité", "board", "plants", "sites"], ["airbus", "aviation", "aérospat"]),
    "s02_dg_fr": (["stratég", "croissance", "international", "performance", "gouvernance"], ["seethenextmove", "seethenextmove", "diagnostic", "transformation"]),
    "s03_drh_jd_file": (["compétence", "marque employeur", "mobilité", "partenaires sociaux", "développement", "4 800", "4800", "9 sites", "négoci"], ["ETI", "industri"]),
    "s04_commercial_es": (["revenus", "récurrent", "partenariat", "salaire", "candidata"], ["startup", "scale-up"]),
    "s05_cto_de": (["SI", "cyber", "modernisation", "TCO", "système", "informatique"], ["sap", "ERP"]),
    "s06_ops_it": (["due diligence", "création de valeur", "fondo", "operativ", "portfolio", "portfolio"], ["fonds", "investissement"]),
    "s07_transfo_fr_jd": (["transformation", "changement", "bénéfices", "clients", "ERP", "consultants"], ["cabinet", "conseil"]),
    "s08_ops_en": (["operations", "scaling", "process", "leadership", "team"], ["stripe", "payments"]),
    "s09_ai_transfo_fr": (["IA", "processus", "ROI", "gouvernance", "données", "cas d'usage"], ["PME", "250"]),
    "s10_industriel_fr": (["industriel", "sécurité", "performance", "production", "usine", "site"], ["grand groupe"]),
}


def recruiter_lines(d):
    if os.path.exists(f"{d}/exchange.md"):
        return [l.split(" : ", 1)[1] for l in open(f"{d}/exchange.md").read().splitlines() if l.startswith("Recruteur : ")]
    cap = open(f"{d}/captions.txt").read() if os.path.exists(f"{d}/captions.txt") else ""
    tr = open(f"{d}/transcript.txt").read().lower() if os.path.exists(f"{d}/transcript.txt") else ""
    out = []
    for m in re.finditer(r"^\[(.*?)\]\s*(.*)$", cap, re.M):
        t = m.group(2).strip()
        if len(t) > 5 and t[:35].lower() not in tr:
            out.append(t)
    return out


def words(md):
    return len(re.findall(r"\S+", md))


def bullets(md):
    i = md.lower().find("points prioritaires")
    if i < 0:
        return 0
    n = 0
    for l in md[i:].splitlines()[1:]:
        if re.match(r"^\s*[-*•]\s+\S", l):
            n += 1
        elif l.strip() and n:
            break
    return n


res = {}
for d in sorted(glob.glob(f"{E}/s[01][0-9]_*")):
    name = os.path.basename(d)
    if not os.path.exists(f"{d}/result.json"):
        continue
    r = json.load(open(f"{d}/result.json"))
    w = (r.get("request") or {}).get("wizard") or {}
    lang = (w.get("language") or "fr")[:2]
    rec = "\n".join(recruiter_lines(d))
    low = rec.lower()
    lang_hits = {k: len(re.findall(p, rec, re.I)) for k, p in STOP.items()}
    role_kw, comp_kw = CTX.get(name, ([], []))
    rep = r.get("report") or {}
    md = rep.get("markdown") or ""
    cand = open(f"{d}/transcript.txt").read() if os.path.exists(f"{d}/transcript.txt") else ""
    res[name] = {
        "lang": lang,
        "recruiter_lines": len(recruiter_lines(d)),
        "lang_hits": lang_hits,
        "recruiter_uses_lang": max(lang_hits, key=lang_hits.get) if rec else None,
        "role_hits": sorted({k for k in role_kw if k.lower() in low}),
        "role_kw_total": len(set(role_kw)),
        "company_hits": sorted({k for k in comp_kw if k.lower() in low}),
        "candidate_chars": len(cand),
        "session": (r.get("session") or {}).get("grant_minutes"),
        "balance_after": r.get("minNoteEnd"),
        "report_sent": rep.get("sent"),
        "report_words": words(md),
        "report_bullets": bullets(md),
        "report_chars": len(md),
    }
json.dump(res, open(f"{E}/metrics.json", "w"), ensure_ascii=False, indent=1)
for k, v in res.items():
    print(k, json.dumps(v, ensure_ascii=False))
