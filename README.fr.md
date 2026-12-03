# Lookout

**Un éditeur d'écriture sans distraction, avec l'univers de ton histoire, installé sur ton propre serveur.**

Lookout efface tout sauf la phrase que tu écris. Autour, tu gardes tout ton univers : personnages, lieux, objets, événements et glossaire, reconnus dans ton texte pendant que tu tapes. Il tourne sur ton serveur (un PC, un NAS, un Raspberry Pi), avec un compte par auteur et une sauvegarde chaque nuit. Rien ne sort de chez toi.

[Read in English](README.md)

![Écrire avec le focus sur le paragraphe en cours](docs/images/editor-fr.png)

## Ce que fait Lookout

**Écrire**
- Focus sur la phrase ou le paragraphe en cours, mode machine à écrire, interface qui disparaît quand tu tapes (une fine ligne d'état reste)
- Palette de commandes (Ctrl+P) : toutes les actions dans une seule liste où l'on cherche, avec leur raccourci
- Markdown léger, projets découpés en chapitres, compteur de mots et mots du jour
- Minuteur de séance et objectif de mots, fond sonore (tes fichiers audio ou une playlist YouTube)
- Thème clair ou sombre, marche sur téléphone et tablette (s'installe sur l'écran d'accueil)
- Historique des versions de chaque chapitre, gardé sur le serveur, import `.txt` `.md` `.docx`, export `.txt` `.md` `.docx` `.pdf` `.html`

**L'univers**
- Fiches personnages, lieux, objets, événements et glossaire, avec image et relations
- Noms (et prénoms) reconnus dans le texte : Ctrl+clic ouvre la fiche à côté du texte
- `@` pour insérer le nom d'une fiche (ou en créer une), « qui apparaît dans ce chapitre », apparitions dans tous les chapitres
- Renommer une fiche change son nom partout dans ton texte
- Un univers partagé par plusieurs projets (un roman et un scénario de jeu, par exemple)

**Structurer et relire**
- Vue plan avec résumés et statuts (glisser pour réordonner), objectif de projet avec rythme par semaine
- Chronologie construite à partir des événements datés, chercher et remplacer dans tout un univers
- Notes en marge, carnet d'idées éclair (Ctrl+K), mode relecture (répétitions, phrases longues, adverbes)

**Auto-hébergement**
- Plusieurs comptes par serveur, chacun ses textes ; le premier compte est l'admin
- Partager un projet avec un autre compte, en lecture seule ou en lecture et écriture
- Mot de passe oublié : lien par e-mail, ou commande de secours pour l'admin
- Un seul fichier SQLite, sauvegarde chaque nuit (30 gardées), copiée sur un stockage WebDAV si tu veux, restauration depuis l'appli, export et import d'un compte
- Marche hors ligne un moment : les modifications restent dans le navigateur et partent au retour du serveur
- Interface en français et en anglais

## Captures d'écran

| | |
|---|---|
| ![Une fiche personnage dans l'univers](docs/images/universe-fr.png) | ![Thème sombre](docs/images/dark-fr.png) |

<img src="docs/images/phone-fr.png" alt="Sur téléphone" width="260">

## Installer

Il te faut Docker. Crée un fichier `docker-compose.yml` :

```yaml
services:
  lookout:
    image: ghcr.io/thecraftlab/lookout:latest
    container_name: lookout
    restart: unless-stopped
    ports:
      - "8090:8090"
    environment:
      - TZ=Europe/Paris # la sauvegarde de nuit se fait à 3 h dans ce fuseau
    volumes:
      - lookout-data:/data

volumes:
  lookout-data:
```

Puis :

```bash
docker compose up -d
```

Ouvre `http://ton-serveur:8090`. Le premier écran te fait créer le compte administrateur. L'admin crée ensuite un compte pour chaque auteur (Administration > Comptes) et lui transmet le mot de passe provisoire.

L'image marche sur les PC et serveurs 64 bits (amd64) et sur Raspberry Pi 4 et 5 avec un système 64 bits (arm64).

**Portainer :** Stacks > Add stack, colle le fichier ci-dessus, Deploy.

**Mettre à jour :**

```bash
docker compose pull && docker compose up -d
```

Tes données sont dans le volume `lookout-data` : une mise à jour n'y touche jamais.

**Accès depuis Internet :** place Lookout derrière un reverse proxy en HTTPS. Voir [docs/https.fr.md](docs/https.fr.md) (Caddy ou Nginx Proxy Manager). N'ouvre jamais le port 8090 directement sans HTTPS.

## Réglages

| Variable | Par défaut | Rôle |
|---|---|---|
| `PORT` | `8090` | Port dans le conteneur |
| `DATA_DIR` | `/data` | Base de données et sauvegardes |
| `BACKUPS_KEPT` | `30` | Nombre de sauvegardes gardées |
| `TZ` | UTC | Fuseau horaire (la sauvegarde de nuit se fait à 3 h) |
| `LOOKOUT_UPDATE_CHECK` | `1` | `0` = ne jamais chercher de nouvelle version sur GitHub (sinon une fois par jour, image `:latest` seulement) |
| `LOOKOUT_DEMO` | (vide) | `1` = mode démo pour une instance de test : connexion automatique au premier compte admin (créé s'il n'existe pas), badge « Bêta » visible. **Image `:edge` seulement**, ignoré par `:latest`. |

La langue, l'inscription libre et les comptes se règlent dans l'appli (Administration).

**Admin bloqué (mot de passe oublié) :** `docker exec lookout lookout-reset` liste les comptes, `docker exec lookout lookout-reset <identifiant>` donne un mot de passe provisoire.

## Sauvegardes

- Chaque nuit à 3 h, Lookout copie toute la base dans `/data/backups` et garde les 30 dernières.
- Administration > Sauvegardes : sauvegarder maintenant, télécharger une sauvegarde, en restaurer une, ou restaurer depuis un fichier `.db`. Avant de restaurer, Lookout sauvegarde toujours l'état actuel.
- Chaque auteur peut exporter son compte (Mon compte > Exporter) en fichier `.lookout` et l'importer sur un autre serveur Lookout.

- **Copie ailleurs :** chaque sauvegarde peut partir automatiquement sur un stockage WebDAV (Nextcloud, kDrive, NAS…), ou s'écrire sur un disque USB ou un NAS. Voir [docs/backups.fr.md](docs/backups.fr.md).

## Lancer depuis le code

Node.js 22.13 ou plus récent.

```bash
npm install && npm run build
cd server && npm install && npm run build && npm start
# ouvre http://localhost:8090
```

Pour développer : `npm run dev` dans `server/` et `npm run dev` à la racine (Vite sur le port 5173, les appels à l'API partent vers 8090).

Techno : React + TypeScript (Vite) pour l'appli, Node.js + Express + SQLite (`node:sqlite`) pour le serveur. Le code est commenté en français ; [docs/code-tour.fr.md](docs/code-tour.fr.md) donne un ordre de lecture.

## Contribuer

Signalements de bugs et idées bienvenus dans les issues, propositions de code aussi. Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[GNU AGPL v3](LICENSE) © TheCraftLab. Tu peux utiliser, modifier et partager Lookout librement. Si tu proposes une version modifiée comme service en ligne, tu dois partager tes modifications sous la même licence.
