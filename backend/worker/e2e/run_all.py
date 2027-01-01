"""Runs the interview variations for gilles.bonelli@gmail.com: delete -> recreate (3 min) -> interview -> report.
Usage: python3 run_all.py [scenario ids...]"""

import os
DEV_VARS = os.environ.get("DEV_VARS", os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".dev.vars"))
E2E_DIR = os.path.dirname(os.path.abspath(__file__))
import json, os, subprocess, sys, time
E = E2E_DIR
URL = "http://127.0.0.1:8080/frtest/index.html?x=" + str(int(time.time()))
FR, EN = f"{E}/ans_fr_loop.wav", f"{E}/ans_en_loop.wav"
S = [
 ("s01_cfo_en", "Claire", FR, 115, {"role": "Directrice / Directeur financier", "seniority": "c-level", "company": "grand groupe", "stage": "final", "skills": "pilotage de la clôture; IFRS; transformation IA de la finance", "weak": "résultats chiffrés", "lang": "en", "company_url": "https://www.airbus.com", "jd_text": "CFO France - Airbus: lead the finance function in France (closing, tax, treasury, cash, internal control), drive the finance transformation with AI, steer 15 plants, board reporting, talent development of a 400-person finance team."}),
 ("s02_dg_fr", "Marc", FR, 115, {"role": "Directeur général / Directrice générale", "seniority": "c-level", "company": "PME", "stage": "cabinet_recrutement", "skills": "vision stratégique; croissance internationale; pilotage de la performance", "weak": "résultats chiffrés", "lang": "fr", "company_url": "https://www.seethenextmove.com"}),
 ("s03_drh_jd_file", "Sophie", FR, 115, {"role": "DRH", "seniority": "director", "company": "ETI", "stage": "rh", "skills": "transformation des compétences; marque employeur", "weak": "arbitrages difficiles", "lang": "fr", "jd_file": f"{E}/jd_drh.txt"}),
 ("s04_commercial_es", "Claire", FR, 115, {"role": "Directrice / Directeur commercial", "seniority": "director", "company": "startup / scale-up", "stage": "manager", "skills": "revenus récurrents; partenariats", "lang": "es"}),
 ("s05_cto_de", "Marc", FR, 115, {"role": "DSI / CTO", "seniority": "director", "company": "grand groupe", "stage": "direction", "skills": "modernisation du SI; cybersécurité", "weak": "chiffrage du TCO", "lang": "de", "company_url": "https://www.sap.com"}),
 ("s06_ops_it", "Claire", FR, 115, {"role": "Directeur des opérations", "seniority": "director", "company": "fonds d'investissement", "stage": "final", "skills": "due diligence opérationnelle; plan de création de valeur", "lang": "it"}),
 ("s07_transfo_fr_jd", "Sophie", FR, 115, {"role": "Directeur transformation", "seniority": "head", "company": "cabinet de conseil", "stage": "manager", "skills": "conduite du changement; bénéfices mesurables", "weak": "leadership", "lang": "fr", "jd_text": "Responsable transformation - cabinet de conseil : piloter des programmes de transformation financière chez des clients grands comptes (ERP, IA, organisation finance), encadrer 6 consultants, garantir les bénéfices chiffrés, développer le portefeuille."}),
 ("s08_ops_en", "Marc", EN, 115, {"role": "Directeur des opérations", "seniority": "director", "company": "startup / scale-up", "stage": "rh", "skills": "scaling operations; process design", "weak": "leadership at scale", "lang": "en", "company_url": "https://stripe.com"}),
 ("s09_ai_transfo_fr", "Claire", FR, 115, {"role": "Autre poste de cadre", "seniority": "head", "company": "PME", "stage": "direction", "skills": "cas d'usage IA en finance; gouvernance des données", "weak": "gestion du temps", "lang": "fr", "company_url": "https://www.seethenextmove.com", "jd_text": "Responsable Transition IA (poste « Autre ») : cartographier les processus finance, prioriser les cas d'usage IA, piloter la conduite du changement, mesurer le ROI, former les équipes, PME de 250 personnes."}),
 ("s10_industriel_fr", "Sophie", FR, 115, {"role": "Directeur industriel", "seniority": "director", "company": "grand groupe", "stage": "final", "skills": "performance industrielle; sécurité", "lang": "fr"}),
]
open(f"{E}/jd_drh.txt", "w").write("Directrice / Directeur des ressources humaines - ETI industrielle (4 800 salariés, 9 sites)\nMissions : définir la politique RH groupe ; piloter le plan de développement des compétences lié à l'industrialisation et à l'IA ; négocier annuellement avec les partenaires sociaux ; faire de l'entreprise un employeur de référence (marque employeur, mobilité interne, égalité professionnelle) ; accompagner les transformations d'organisation.\nProfil : 10 ans d'expérience RH dont 5 en direction, expérience d'arbitrages sociaux difficiles, anglais courant.\n")
out = sys.argv[1:]
for name, nm, audio, secs, w in S:
    if out and name not in out:
        continue
    d = f"{E}/{name}"
    os.makedirs(d, exist_ok=True)
    json.dump({"url": URL, "email": "gilles.bonelli@gmail.com", "name": nm, "out": d, "audio": audio, "run_seconds": secs, "mode": "end", "wizard": w}, open(f"{d}/cfg.json", "w"), ensure_ascii=False, indent=1)
    subprocess.run(["python3", f"{E}/admin.py", "http://127.0.0.1:8787", "delete", "gilles.bonelli@gmail.com"], capture_output=True)
    t = time.time()
    with open(f"{d}/run.log", "w") as lg:
        subprocess.run(["python3", f"{E}/e2e2.py", f"{d}/cfg.json"], stdout=lg, stderr=subprocess.STDOUT, timeout=600)
    r = json.load(open(f"{d}/result.json")) if os.path.exists(f"{d}/result.json") else {}
    rep = r.get("report") or {}
    bal = subprocess.run(["python3", f"{E}/admin.py", "http://127.0.0.1:8787", "data", "gilles.bonelli@gmail.com"], capture_output=True, text=True).stdout
    print(f"{name}: {int(time.time()-t)}s session={r.get('session')} sent={rep.get('sent')} err={rep.get('email_error')} chars={len(rep.get('markdown') or '')} status={r.get('status','')[:80]!r} bal={bal.strip()[:160]}", flush=True)
