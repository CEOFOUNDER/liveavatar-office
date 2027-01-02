# AI Coach Entretien Cadre — revue qualité du test de bout en bout (1er janvier 2027, soirée)

Compte d'essai : `gilles.bonelli@gmail.com` (utilisateur standard, supprimé et recréé avant chaque scénario).
Backend testé : le Worker du dépôt (`backend/worker/src`), lancé en local avec D1 locale ; page `fr/index.html` pointée sur ce Worker.
Recruteur : agent LiveAvatar `88861439-8322-4cee-a9ad-cb56c42c84c6`, contexte v1.5 `a63d6e50-b0ad-443e-9255-0cfc2325bbbf`.
Compte rendu court : Worker + modèle (proxy OpenAI-compatible pour les tests). E-mail : double de test compatible Resend (aucune clé Resend dans l'environnement de test).
Rapport long : format F13 (spécification), rédigé hors ligne avec le modèle gpt-6.1-sol à partir des mêmes échanges.

## Verdict en une page

| Zone | Verdict | Preuve principale | Réserve |
|---|---|---|---|
| **Discussion** (échanges typés) | **OK**, avec réserve | 15 entretiens réels (2 min d'essai) et 1 entretien payant (5 min 30) ; le recruteur ouvre toujours en langue choisie, cite les chiffres du candidat, relance sur son rôle personnel et recadre vers le poste visé (s10 : « je vais recentrer la suite sur la performance industrielle ») | En essai de 2 min, une seule relance après la présentation ; quand le candidat répète la même réponse, le recruteur reprobe au lieu de changer de sujet |
| **E-mail court (top 5)** | **OK** côté mécanisme | 15/15 comptes rendus envoyés (`sent=true`), 15/15 livrés (`delivered`) au destinataire, 5 puces dans 100 % des cas, en français quelle que soit la langue de l'entretien | La boîte réelle (Resend) n'a pas été testée ici : la clé Resend n'est pas dans l'environnement de test. Un envoi réel est à valider une fois le Worker déployé (`/api/fr/admin/email?id=` → `last_event=delivered`) |
| **Rapport long** | **OK** | 15/15 au format : 382–412 mots, tableau 5 axes /5, 3 points forts, 3 axes à améliorer avec réponse modèle, question à retravailler ; il utilise le poste, la fiche de poste et la société (« CFO France d'Airbus », « 15 sites et 400 personnes », « directeur des opérations chez Stripe ») | Le rapport long payant n'a pas encore d'endpoint côté Worker (mode `detailed` à construire avec le paiement) ; le test valide le format et le prompt, pas le tunnel payant |

## 1. Cycle du compte d'essai (vérifié avant les scénarios)

| Étape | Résultat |
|---|---|
| Création (1re visite) | 3 min créditées dont 2 offertes ; la page affiche « Essai gratuit : 2 min offertes sur 3 min créditées » |
| Démarrage d'entretien | Réserve 2 min (`grant_minutes=2`, `remaining_minutes=1`) ; compte à rebours 2:00 → 0:00 ; arrêt dur et fermeture de session |
| Après 120 s consommées | 1 min reste ; nouvelle tentative refusée (HTTP 403, `trial_done`, « essai gratuit terminé ») |
| Vue admin (`/api/fr/admin?token=…`, Gilles seulement) | `used 2 / remaining 1` |
| Suppression | Les minutes sont supprimées avec le compte ; l'ancien lien échoue |
| Recréation | Nouvelle visite → compte recréé avec 3 min (2 offertes) |
| Recharge manuelle (admin, +7 min) | Solde 10 min, entretien de 10 min accordé ; après 5 min 30 : solde 4,8 min |

## 2. Zone 1 — la discussion (échanges tapés envoyés au compte rendu)

Chaque scénario : contexte saisi en page 2 (poste, niveau, type d'entreprise, étape, compétences, points faibles, langue, URL de l'entreprise, fiche de poste), réponse du candidat en audio (boucle micro simulée), échanges complets dans `e2e/<scénario>/exchange.md` et `transcript.md`.

| Scénario | Contexte | Langue du recruteur | Relance du recruteur (extrait) | Discussion |
|---|---|---|---|---|
| s00_trial_fr | Essai, DAF, grand groupe | FR, « comment tallez-vous » | « Qu'avez-vous fait personnellement pour obtenir ce résultat ? » | OK |
| s01_cfo_en | CFO, Airbus (URL) | EN | « What did you personally do to bring the operations teams into the forecasting-tool project… » | OK |
| s02_dg_fr | DG, ETI | FR | Synthèse chiffrée puis relance sur la marge/coûts | OK |
| s03_drh_jd_file | DRH, fiche de poste RH + Airbus | FR | « quel arbitrage avez-vous dû assumer pour passer de 18 à 6 jours ? » | OK |
| s04_commercial_es | Directrice commerciale, ES | **ES** | « ¿Qué acciones concretas realizó personalmente para pasar de seis a once millones… ? » | OK |
| s05_cto_de | CTO, DE (réponses en allemand) | **DE** | « Welche konkreten Schritte haben Sie persönlich unternommen, um die 600 Anwendungen zu migrieren… ? » | OK |
| s06_ops_it | Directrice des opérations, IT | **IT** | « Da direttrice delle operazioni, quale decisione concreta ha preso per portare il margine operativo dal cinque all'undici per cento? » | OK |
| s07_transfo_fr_jd | Directeur transformation, fiche de poste | FR | « Quel était précisément votre rôle dans cette transformation ? » | OK |
| s08_ops_en | Directeur des opérations, Stripe (URL) | EN | Reprise de la leçon « involve operations early » + point faible leadership | OK |
| s09_ai_transfo_fr | Responsable transition IA | FR | « Pour le poste de Responsable Transition IA, le lien… » | OK |
| s10_industriel_fr | Directeur industriel (candidat financier) | FR | « Cet entraînement porte sur un poste de directeur industriel, donc je vais recentrer la suite… » | OK |
| s12_drh_fr | DRH, candidat DRH (voix dédiée) | FR | « quelle décision… a le plus directement contribué à cette baisse du turnover ? » | OK |
| s13_dg_fr | DG d'ETI, candidate DG (voix dédiée) | FR | « une décision que vous avez personnellement prise » (marge 3 → 11 %, acquisition) | OK |
| s14_rd_fr | DSI/CTO, candidat R&D IA (voix dédiée) | FR | « quel était votre rôle personnel dans la mise en production… ? » | OK |
| s11_paid_cfo_fr | Payant 10 min, CFO France Airbus + fiche de poste | FR | Deux relances successives sur le périmètre et les actions | OK avec réserve |

Observations :

1. **Langue non négociable** : avant le contexte v1.5, le recruteur basculait en français quand le candidat répondait en français (cas ES/DE/IT). Avec v1.5 et la phrase d'ouverture fournie par le Worker, les 4 langues testées (EN, ES, DE, IT) sont tenues jusqu'à la fin, y compris la question de relance et la conclusion. Vérifié dans `exchange.md` des scénarios s01, s04, s05, s06.
2. **Contextualisation** : chaque relance reprend au moins un chiffre du candidat et le relie au poste visé. La fiche de poste et la société sont utilisées (s09 « Responsable Transition IA », s11 « poste de CFO France », s12 « poste de DRH Groupe France »). La recherche rapide sur la société (page 2) alimente le recruteur et le compte rendu (« pour un grand groupe comme Airbus »).
3. **Recadrage** : en s10 (candidat financier, poste industriel), le recruteur reconnaît l'écart et annonce qu'il recentre l'entretien. C'est le comportement attendu d'un recruteur, pas une fuite de script.
4. **Réserve 1 — profondeur de l'essai** : avec 2 min, le recruteur n'a le temps que d'une présentation, d'une relance et d'une conclusion. Les points approfondis ne viennent qu'en format payant (s11 : deux relances en 5 min 30).
5. **Réserve 2 — candidat répétitif** : dans s11, la boucle audio répète quatre fois la même réponse ; le recruteur reprobe les mêmes points au lieu de passer au sujet suivant. Le rapport long le remarque (« relances… restes sans réponse précise »). Pour un vrai candidat, peu probable ; à améliorer côté prompt v1.6 (utiliser `prior_notes` et passer à l'axe suivant après deux réponses sans progrès).

## 3. Zone 2 — l'e-mail court (top 5)

| Scénario | Envoyé | Livré (double) | Destinataire | Puces | Mots |
|---|---|---|---|---|---|
| s00_trial_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 147 |
| s01_cfo_en | oui | delivered | gilles.bonelli@gmail.com | 5 | 150 |
| s02_dg_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 132 |
| s03_drh_jd_file | oui | delivered | gilles.bonelli@gmail.com | 5 | 160 |
| s04_commercial_es | oui | delivered | gilles.bonelli@gmail.com | 5 | 150 |
| s05_cto_de | oui | delivered | gilles.bonelli@gmail.com | 5 | 129 |
| s06_ops_it | oui | delivered | gilles.bonelli@gmail.com | 5 | 181 |
| s07_transfo_fr_jd | oui | delivered | gilles.bonelli@gmail.com | 5 | 158 |
| s08_ops_en | oui | delivered | gilles.bonelli@gmail.com | 5 | 167 |
| s09_ai_transfo_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 151 |
| s10_industriel_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 155 |
| s11_paid_cfo_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 149 |
| s12_drh_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 126 |
| s13_dg_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 156 |
| s14_rd_fr | oui | delivered | gilles.bonelli@gmail.com | 5 | 190 |

`email_check.py` a renvoyé 15/15 (`EMAIL_OK 15/15`). Le HTML contient le prénom, les 5 points, la mention « retour de pratique, pas une décision de recrutement », la signature Gilles et le lien LinkedIn.

Exemple (s03, fiche de poste RH + Airbus) :

> Vous avez démontré rigueur opérationnelle et capacité de transformation, mais devez recentrer votre discours sur les enjeux RH et la conduite du changement pour un grand groupe comme Airbus.
> **Vos 5 points prioritaires à travailler** — Traduire « directrice financière depuis 8 ans » en leadership RH … ; Valoriser la transformation compétences … ; Illustrer l'accompagnement du changement … ; Prévenir l'échec projet … ; Construire la marque employeur …

**Ce qui n'a pas pu être testé ici** : l'envoi réel par Resend. La clé Resend n'existe pas dans l'environnement de test et le Worker n'est pas encore déployé sur Cloudflare. Une fois le Worker déployé depuis GitHub (secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `LIVEAVATAR_API_KEY`, `RESEND_API_KEY`), la vérification est immédiate : faire un entretien, recevoir l'e-mail, puis `GET /api/fr/admin/email?id=<email_id>` doit renvoyer `last_event: delivered`. Vérifier aussi une fois le dossier spams (l'expéditeur par défaut est `onboarding@resend.dev` tant que le domaine n'est pas validé chez Resend).

## 4. Zone 3 — le rapport long (format F13)

| Scénario | Mots | Tableau 5 axes | 3 points forts | 3 à améliorer + réponse modèle | Question à retravailler |
|---|---|---|---|---|---|
| s00 à s14 (15 rapports) | 382–412 | oui (6 rapports notés « 4 » au lieu de « 4/5 » en s05/s06) | oui | oui | oui |

Exemple (s11, payant) :

> Votre expérience industrielle et vos résultats de clôture constituent une base solide, mais les relances sur votre contribution personnelle restent sans réponse précise pour une préparation au dernier entretien CFO France Airbus.
> … | Pertinence métier et financière | 3/5 | Clôture et transformation pertinentes ; fiscalité, trésorerie, cash, contrôle interne et reporting au conseil non abordés. |
> **Question à retravailler** : « Quel était précisément votre périmètre dans la refonte de la clôture, et quelles actions avez-vous personnellement conduites ? »

Le rapport long confronte le candidat au poste réel (fiche de poste, société, étape d'entretien) et donne une réponse modèle réécrite à partir de ses propres mots. Le rapport s08 (poste des opérations, candidat CFO) pointe le décalage et les axes financiers non transposés au poste visé, sans inventer de faits.

## 5. Défauts trouvés pendant la campagne et corrigés

| # | Défaut | Correction |
|---|---|---|
| D1 | Le recruteur basculait en français quand le candidat répondait en français (scénarios ES/DE/IT) | Contexte v1.5 : règle de langue non négociable + phrase d'ouverture par langue fournie par le Worker (`opening`) |
| D2 | La phrase d'ouverture et les relances du recruteur n'apparaissaient pas dans le compte rendu (seuls les sous-titres partiels) | La page accumule les morceaux `avatar.transcription.chunk` jusqu'à `speak_ended` et les envoie en `exchange` |
| D3 | « Votre solde : 3 min minutes · entretien de 3 min min au plus » | Unité affichée une seule fois |
| D4 | Ouvertures ES « Bienvenido » / IT « Benvenuto » (genre inconnu) ; DE « Coachin » pour un avatar masculin | Formes neutres |
| D5 | Recherche rapide sur la société vide dans le Worker (site qui bloque ou répond en plus de 4 s) | Délai 8 s + repli Wikipédia (fr) ; résumé joint au recruteur et au compte rendu |
| D6 | Le compte rendu ignorait l'URL de l'entreprise et la fiche de poste | Le Worker ajoute société, recherche rapide et fiche de poste au contexte du compte rendu |
| D7 | Limite de 200 demandes de compte rendu par IP et par jour (blocage 429 des campagnes de test) | `FR_REPORT_PER_IP` (défaut 10) |
| D8 | Tests sur back-to-back sans pause : une session LiveAvatar n'a pas démarré (s01) | Pause de 30–45 s entre scénarios ; s01 relancé avec succès |
| D9 | Scripts de test : valeurs de liste décalées (poste, étape) | Relevé des vraies options de la page |

## 6. Dépendance à Manus : supprimée (2 janvier 2027)

Le produit, la page et le dépôt ne dépendent plus de Manus :

1. **Backend** : le Worker Cloudflare `frcoach-api` est en ligne sur https://frcoach-api.gilles-bonelli.workers.dev (D1 `frcoach`, schéma et soldes appliqués, secret `LIVEAVATAR_API_KEY` posé dans Cloudflare, compte rendu écrit par Workers AI). Le premier déploiement a été fait par l'API Cloudflare avec le paquet vérifié par SHA-256 ; les suivants passent par GitHub Actions (`deploy-worker.yml`) ou Cloudflare Workers Builds, tous deux à partir du dépôt.
2. **Page** : `fr/index.html` pointe sur l'URL du Worker (`const WORKER`) ; le backend intermédiaire n'est plus appelé et peut être supprimé.
3. **CORS** : seules `ceofounder.github.io`, `seethenextmove.com` et localhost sont acceptés ; aucune origine Manus.
4. **Comptes** : la ligne `gilles.bonelli@gmail.com` est retirée du `seed.sql` ; tout e-mail reçoit 3 min à la première visite (2 offertes).
5. **Documentation** : `tools/docs_sync.py` est dans le dépôt (plus de skill externe) et `docs-check.yml` contrôle la cohérence à chaque push ; il échoue si un nom d'hôte Manus réapparaît dans le code ou la page.

## 8. Campagne live sur la page publiée (2 janvier 2027, 06:00–06:37 UTC)

Page https://ceofounder.github.io/liveavatar-office/fr/ et Worker de production `frcoach-api` ; même harnais (`e2e2.py`) que la campagne du 1er janvier. FR, EN (70 s), ES (55 s), puis un dernier passage FR mené jusqu'à l'arrêt dur de l'essai.

| Zone | Verdict | Preuve |
|---|---|---|
| **Discussion** | **OK** | Ouverture en langue choisie, relances sur la contribution personnelle et les chiffres cités ; essai FR mené jusqu'à 0:00 puis arrêt propre |
| **E-mail court (top 5)** | **OK** côté rédaction, envoi à activer | Comptes rendus affichés en français : 1,232 (FR), 1,274 (EN), 1,121 (ES), 1,407 (FR final) caractères ; `sent=false` tant que `RESEND_API_KEY` n'est pas posée |
| **Avatar (vidéo)** | **OK** | Vidéo 1280×720 en mouvement dans les 4 passages (contrôle `avatar_video` du harnais) |
| **Comptes** | **OK après correctif** | Solde à la création 3 min, réservation d'essai 2 min ; dernier passage : `close` → « 1 min », `used_seconds` 120, `sessions` 1 ; 11 comptes de test supprimés, seul l'administrateur reste |

Défaut trouvé : la page ne fermait jamais sa session (aucune requête `close` dans le journal réseau ; toutes les réservations restaient à `used_seconds = -1` et `sessions` à 0). Cause : `stop()` vidait `sessionIds` et `legStart` avant que `closeLeg()` les lise. Correctif : `closeLeg()` est appelé en premier, puis l'état est remis à zéro ; le Worker calcule la durée depuis `created_at` quand `elapsed_seconds` vaut 0. La réservation de 20 min de l'administrateur (06:03, pendant le défaut d'avatar) a été réglée par ce nouveau calcul : 20 min débitées, 1 780 min restantes.

## 7. Prochaines étapes suggérées (avant le paiement)

1. Gilles pose `RESEND_API_KEY` dans le Worker pour l'envoi réel du compte rendu ; ensuite vérifier `admin/email?id=` → `delivered`.
2. Optionnel : secrets GitHub (Actions) pour déployer le Worker depuis GitHub.
3. Prompt v1.6 : passer à l'axe suivant après deux réponses sans progrès ; obliger la notation « 4/5 » dans le rapport long.
4. Construire le tunnel payant (Stripe) et l'endpoint `mode: detailed` du rapport long avec le même prompt testé ici.

## Fichiers

Chaque scénario a un dossier `e2e/<scénario>/` : `transcript.md` (contexte + échanges typés), `exchange.md`, `report.md` (e-mail court), `report_long.md`, `result.json`, `run.log`. Résumé : `e2e/metrics.json`, `e2e/email_check.json`.
