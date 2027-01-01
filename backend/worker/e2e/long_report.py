"""Rapport détaillé (offre payante) pour chaque scénario : lit captions.txt + transcript.txt + result.json
et rédige le rapport long avec gpt-6.1-sol via le proxy OpenAI-compatible (sandbox uniquement, tests).
Usage: python3 long_report.py s01_dr_fr_airbus s02_dg_fr ...
"""
import json, os, sys
from openai import OpenAI

E = "/home/ubuntu/lvwork/e2e"
client = OpenAI()
MODEL = os.environ.get("LONG_MODEL", "gpt-6.1-sol")

SYSTEM = """Vous êtes Gilles Bonelli, FCCA : 30 ans de carrière en finance, consulting et IA, coach de préparation aux entretiens de cadres.
Rédigez le RAPPORT DÉTAILLÉ d'entretien (offre payante, spécification F13), en français, vouvoiement, ton direct et bienveillant, 350 mots maximum.
Aucune mention de l'âge, du sexe, de la famille, de l'origine, de la santé, de la religion (anti-discrimination). Ce rapport est un retour de pratique, pas une décision de recrutement.
Appuyez-vous sur les questions du recruteur ET les réponses du candidat (lignes « Recruteur : » et « Candidat : »), et sur le poste visé pour juger la pertinence. Si l'entretien a eu lieu dans une autre langue, analysez les réponses originales mais rédigez en français. N'inventez rien : ce que le candidat n'a pas dit reste un manque.

Format Markdown exact, dans cet ordre :
1) une phrase d'ensemble ;
2) un tableau Markdown à trois colonnes « Axe | Note /5 | Commentaire » avec exactement cinq lignes, axes : Clarté et concision ; Réalisations chiffrées ; Pertinence métier et financière ; Posture et communication ; Motivation et projet professionnel ;
3) « **Points forts** » : exactement trois puces ;
4) « **À améliorer** » : exactement trois puces, chacune avec « Réponse modèle : » et une réécriture de 2 phrases fondée sur une vraie réponse du candidat (entre guillemets) ;
5) « **Question à retravailler** » : la question du recruteur la plus utile à reprendre ;
6) une phrase de clôture."""



import urllib.request, urllib.parse


def company_info(url):
    """Même logique que companyInfo du Worker : résumé Wikipédia à partir du domaine."""
    if not url:
        return ""
    try:
        host = urllib.parse.urlparse(url if url.startswith("http") else "https://" + url).hostname or ""
        host = host.replace("www.", "")
        name = host.split(".")[0]
        q = urllib.parse.quote(name)
        u = f"https://fr.wikipedia.org/w/api.php?action=query&format=json&list=search&srlimit=1&srsearch={q}"
        req = urllib.request.Request(u, headers={"user-agent": "AI-Coach-Entretien/1.0"})
        d = json.load(urllib.request.urlopen(req, timeout=6))
        t = d["query"]["search"][0]["title"]
        req = urllib.request.Request(f"https://fr.wikipedia.org/api/rest_v1/page/summary/{urllib.parse.quote(t)}", headers={"user-agent": "AI-Coach-Entretien/1.0"})
        s = json.load(urllib.request.urlopen(req, timeout=6))
        return f"{s.get('title','')} : {s.get('extract','')[:400]}"
    except Exception:
        return ""


def load(d):
    r = json.load(open(f"{d}/result.json")) if os.path.exists(f"{d}/result.json") else {}
    w = (r.get("request") or {}).get("wizard") or {}
    cap = open(f"{d}/captions.txt").read() if os.path.exists(f"{d}/captions.txt") else ""
    tr = open(f"{d}/transcript.txt").read() if os.path.exists(f"{d}/transcript.txt") else ""
    ex = open(f"{d}/exchange.md").read() if os.path.exists(f"{d}/exchange.md") else ""
    return r, w, cap, tr


def run(name):
    d = f"{E}/{name}"
    r, w, cap, tr = load(d)
    ex = open(f"{d}/exchange.md").read().strip() if os.path.exists(f"{d}/exchange.md") else ""
    sess = r.get("session") or {}
    convo = ex[:14000] if ex else f"(sous-titres)\n{cap[-9000:]}\n\n(transcription LiveAvatar du candidat)\n{tr[:5000]}"
    info = company_info(w.get("company_url"))
    user = f"""Contexte saisi par le candidat : {json.dumps(w, ensure_ascii=False)}\nRecherche rapide sur la société : {info or "non disponible"}
Durée de l'entretien : {sess.get('grant_minutes')} min (session {sess.get('session_id')}).
Échanges (lignes « Recruteur : » et « Candidat : ») :
{convo}"""
    resp = client.chat.completions.create(
        model=MODEL, messages=[{"role": "system", "content": SYSTEM}, {"role": "user", "content": user}],
        max_completion_tokens=2000, extra_body={"reasoning": {"effort": "low"}},
    )
    md = (resp.choices[0].message.content or "").strip()
    open(f"{d}/report_long.md", "w").write(md + "\n")
    print(name, "words", len(md.split()), "finish", resp.choices[0].finish_reason, flush=True)


if __name__ == "__main__":
    for n in sys.argv[1:]:
        try:
            run(n)
        except Exception as e:
            print(n, "ERROR", str(e)[:200], flush=True)
