# Mise en ligne de « AI Coach Entretien Cadre » depuis GitHub

Ce paquet contient tout ce qui se publie sur GitHub, sans dépendance à un autre service. GitHub Pages sert la page `fr/` et GitHub Actions déploie le backend (Worker Cloudflare et base D1) à partir du code du dépôt.

## 1. Déposer les fichiers dans le dépôt (une fois)

1. Ouvrez `https://github.com/CEOFOUNDER/liveavatar-office`.
2. Cliquez sur **Add file**, puis **Upload files**.
3. Glissez les trois éléments : les dossiers **`fr`** et **`backend`**, et le dossier caché **`.github`**. Autorisez le remplacement des fichiers existants (la page `fr/index.html` sera mise à jour). Sur Mac, affichez les fichiers cachés avec Cmd + Shift + point.
4. Message de commit : `backend Cloudflare depuis GitHub, page fr corrigée`, puis cliquez sur **Commit changes**.

GitHub Pages republie la page automatiquement. Le workflow démarre, mais ne déploie rien tant que les secrets n'existent pas (il affiche « deploy skipped »).

## 2. Ajouter les secrets du dépôt (une fois)

Dans le dépôt, ouvrez **Settings**, puis **Secrets and variables**, puis **Actions**, puis **New repository secret** :

| Secret | Valeur |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Jeton API Cloudflare (My Profile > API Tokens > Create Custom Token, expiration « No expiry ») |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Overview, colonne de droite, « Account ID » |
| `LIVEAVATAR_API_KEY` | Clé LiveAvatar |
| `RESEND_API_KEY` | Optionnel : active l'envoi du compte rendu par email |

Permissions du jeton Cloudflare : Account · Workers Scripts · Edit ; Account · D1 · Edit ; Account · Workers AI · Read ; Account · Account Settings · Read ; Zone · Workers Routes · Edit ; Zone · Zone · Read (zone `seethenextmove.com`).

## 3. Déployer (une fois, puis à chaque modification du backend)

1. Onglet **Actions**, puis **deploy-worker**, puis **Run workflow**.
2. Le workflow enchaîne les étapes suivantes :
   - création de la base D1 `frcoach` (si elle n'existe pas), schéma et soldes initiaux ;
   - enregistrement des secrets du Worker (clé LiveAvatar, jeton admin, clé Resend) ;
   - déploiement du Worker ;
   - remplacement de l'adresse du backend dans `fr/index.html`, puis commit automatique.

GitHub Pages republie la page avec l'adresse du Worker. Plus aucune connexion Cloudflare n'est nécessaire ensuite : chaque modification poussée dans GitHub se déploie toute seule.

## Contenu

| Chemin | Rôle |
|---|---|
| `fr/index.html` | Page visiteur (GitHub Pages) |
| `backend/worker/` | Backend Cloudflare Worker (solde de minutes, sessions LiveAvatar, compte rendu, admin, coordonnées bancaires) |
| `backend/worker/schema.sql` | Tables D1 |
| `backend/seed.sql` | Soldes initiaux (Gilles Bonelli : 30 h) |
| `backend/README.md` | Modèle de solde et configuration |
| `.github/workflows/deploy-worker.yml` | Déploiement automatique |

## Administration (Gilles uniquement)

Page admin : `https://<adresse-du-worker>/api/fr/admin?token=<jeton admin>`. Le jeton admin est calculé à partir de la clé LiveAvatar : `HMAC-SHA256(clé, "fr-admin-v1")`. Le workflow l'enregistre dans le Worker.
