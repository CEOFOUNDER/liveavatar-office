"""Construit, pour chaque scénario, transcript.md : contexte saisi + échanges étiquetés (Recruteur / Candidat).
Source : exchange.md (capturé par e2e2.py depuis la requête de compte rendu) ; sinon captions.txt étiqueté
par recoupement avec transcript.txt (transcription LiveAvatar du candidat)."""
import difflib, glob, json, os, re, sys

E = "/home/ubuntu/lvwork/e2e"
SC = ["s00_trial_fr"] + sorted(os.path.basename(p) for p in glob.glob(f"{E}/s[01]*") if re.match(r"s\d\d_", os.path.basename(p)))


def norm(t):
    t = re.sub(r"[^\w\sà-ÿ]", " ", t.lower())
    return re.sub(r"\s+", " ", t).strip()


def label_captions(cap_lines, cand_lines):
    cand = [norm(l) for l in cand_lines]
    out = []
    for line in cap_lines:
        m = re.match(r"\[(.*?)\]\s*(.*)", line)
        if not m:
            continue
        t = m.group(2).strip()
        if len(t) < 3:
            continue
        n = norm(t)
        best = 0.0
        for c in cand:
            if not c:
                continue
            if n[:40] and n[:40] in c:
                best = 1.0
                break
            best = max(best, difflib.SequenceMatcher(None, n, c).ratio())
        out.append((m.group(1), "Candidat" if best >= 0.72 else "Recruteur", t, best))
    # drop consecutive duplicates (caption box repeats the last line)
    res, last = [], None
    for c, w, t, b in out:
        key = (w, norm(t))
        if key == last:
            continue
        res.append((c, w, t, b))
        last = key
    return res


def build(name):
    d = f"{E}/{name}"
    if not os.path.isdir(d):
        return None
    r = json.load(open(f"{d}/result.json")) if os.path.exists(f"{d}/result.json") else {}
    w = (r.get("request") or {}).get("wizard") or {}
    lines = [f"# Entretien {name}", "", "## Contexte saisi (page 2)"]
    for k in ("first_name", "role", "seniority", "company_type", "interview_stage", "language", "skills", "weak_areas", "company_url", "job_description"):
        if w.get(k):
            v = str(w[k]).replace("\n", " ")
            lines.append(f"- {k} : {v[:400]}")
    lines.append(f"- session : {(r.get('session') or {}).get('session_id')} · durée accordée : {(r.get('session') or {}).get('grant_minutes')} min")
    lines += ["", "## Échanges (transcription en direct du recruteur et du candidat)"]
    if os.path.exists(f"{d}/exchange.md"):
        lines.append("_Source : échanges envoyés au service de compte rendu._")
        lines += ["", "```", open(f"{d}/exchange.md").read().strip()[:12000], "```"]
    else:
        cap = open(f"{d}/captions.txt").read().splitlines() if os.path.exists(f"{d}/captions.txt") else []
        tr = [l.split(" : ", 1)[1] for l in (open(f"{d}/transcript.txt").read().splitlines() if os.path.exists(f"{d}/transcript.txt") else []) if " : " in l]
        lines.append("_Source : recoupement des sous-titres avec la transcription LiveAvatar (étiquetage automatique, à vérifier)._")
        lines.append("")
        for c, who, t, _b in label_captions(cap, tr):
            lines.append(f"- **{who}** [{c}] : {t}")
    open(f"{d}/transcript.md", "w").write("\n".join(lines) + "\n")
    return name


if __name__ == "__main__":
    names = sys.argv[1:] or SC
    for n in names:
        print(build(n))
