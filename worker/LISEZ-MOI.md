# Service d'enregistrement (Cloudflare Worker)

Ce petit service garde le token GitHub **hors de la page publique**. Le site lui envoie les modifications, il les écrit dans `inventaire.json`.

## Installation (une seule fois, ~10 min, gratuit)

1. **Révoquer l'ancien token** : GitHub → Settings → Developer settings → Personal access tokens → supprimer celui utilisé jusqu'ici.
2. **Créer un nouveau token** : Developer settings → Fine-grained tokens → *Generate new token*
   - Repository access : *Only select repositories* → `inventaire-qr`
   - Permissions : *Contents* → **Read and write** (rien d'autre)
3. **Créer le Worker** : https://dash.cloudflare.com → Workers & Pages → *Create* → *Hello World* → nom `inventaire-qr` → *Deploy* → *Edit code* → remplacer tout par le contenu de `worker/worker.js` → *Deploy*.
4. **Variables** : Worker → Settings → Variables and Secrets :
   - `GITHUB_TOKEN` (type *Secret*) : le nouveau token
   - `APP_PASSWORD` (type *Secret*) : le mot de passe de l'équipe
   - `GITHUB_REPO` (type *Text*) : `Ershad-QR/inventaire-qr`
   - `ALLOWED_ORIGIN` (type *Text*) : `https://ershad-qr.github.io`
5. **Copier l'adresse du Worker** (du type `https://inventaire-qr.xxx.workers.dev`) et la coller dans `index.html`, à la ligne `const WORKER_URL = "";`.

## Remarques
- Le mot de passe est désormais vérifié côté serveur pour les **modifications**. La **lecture** reste ouverte à quiconque connaît l'adresse du dépôt public : `inventaire.json` est lisible directement sur GitHub. Pour une vraie confidentialité des données, il faudrait un dépôt privé.
- Tant que `WORKER_URL` est vide, le site affiche le stock mais refuse les enregistrements.
