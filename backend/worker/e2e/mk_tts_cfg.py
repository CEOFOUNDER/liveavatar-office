import json
base = "http://127.0.0.1:8080/frtest/index.html"
cfgs = {
    "s12_drh_fr": dict(name="Karim", wizard=dict(
        role="DRH", seniority="c-level", company="grand groupe", stage="rh",
        skills="transformation RH; dialogue social", weak="résultats chiffrés", lang="fr",
        jd_text="Directeur RH Groupe France (9 000 salariés, industrie) : piloter la transformation RH (SIRH, IA RH, people analytics), "
                "harmoniser la politique sociale après acquisitions, négocier avec les partenaires sociaux, développer les talents "
                "et la succession des cadres dirigeants.")),
    "s13_dg_fr": dict(name="Hélène", wizard=dict(
        role="Directeur général / Directrice générale", seniority="c-level", company="ETI", stage="final",
        skills="redressement; croissance internationale", weak="accroche", lang="fr")),
    "s14_rd_fr": dict(name="Thomas", wizard=dict(
        role="DSI / CTO", seniority="director", company="startup / scale-up", stage="direction",
        skills="IA industrielle; pilotage d'équipes", weak="leadership", lang="fr")),
}
for i, (d, c) in enumerate(cfgs.items()):
    c.update(url=base + "?x=" + str(20270101 + i), email="gilles.bonelli@gmail.com",
             out="/home/ubuntu/lvwork/e2e/" + d, audio=f"/home/ubuntu/lvwork/e2e/tts_{d}.wav",
             run_seconds=115, mode="end")
    json.dump(c, open(d + "/cfg.json", "w"), ensure_ascii=False, indent=1)
print("ok")
