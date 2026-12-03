# Visite du code (à lire dans cet ordre)

Le code de Lookout est commenté en français, pour qu'on puisse l'apprendre en le lisant. Voici un ordre de lecture, du plus simple au plus riche.

## L'appli (dossier `src/`)

| Fichier | Rôle |
|---|---|
| `types.ts` | La forme des données : projet, chapitre, fiche, univers, réglages |
| `lib/text.ts` | Compter les mots, découper en phrases, repérer le Markdown |
| `lib/storage.ts` | La copie de secours dans le navigateur (localStorage), une par compte |
| `lib/migrate.ts` | Met à niveau des données faites par une ancienne version |
| `hooks/useLibrary.ts` | Toutes les données et les actions (ajouter un chapitre, une fiche...) |
| `components/Editor.tsx` | Le cœur : le texte avec le focus (l'astuce des deux couches est expliquée en haut du fichier) |
| `hooks/useZen.ts` | L'interface qui disparaît quand tu tapes |
| `components/Sidebar.tsx` | Projets, chapitres et types de fiches, en sections repliables |
| `components/CommandPalette.tsx` et `lib/commands.ts` | La palette de commandes (Ctrl+P) et sa recherche sans accents |
| `components/PopMenu.tsx` | Les petits menus « ⋯ » |
| `lib/exercise.ts`, `components/BriefCard.tsx`, `components/ExerciseDialog.tsx` | Les exercices d'écriture : progression, énoncé épinglé, formulaire |
| `App.tsx` | Assemble l'éditeur, les pages et les raccourcis |
| `Root.tsx` | Avant l'éditeur : premier lancement, connexion, chargement des textes |
| `lib/api.ts`, `lib/sync.ts`, `hooks/useSync.ts` | Parler au serveur, envoyer les textes, fusionner en cas de conflit |
| `lib/flags.ts` | Les interrupteurs des fonctions en test (allumables en bêta, toujours éteints en prod) |
| `lib/clock.ts` | Dater les modifications à l'heure du serveur |
| `components/AuthScreens.tsx` | Écrans de premier lancement, de connexion, de nouveau mot de passe |
| `components/AccountPages.tsx` | Mon compte, Comptes, Sauvegardes, Réglages de l'installation |
| `lib/universe.ts` | Types de fiches, champs, reconnaissance des noms dans le texte, images |
| `components/UniversePage.tsx`, `components/EntryDrawer.tsx` | La page Univers et le panneau Fiches |
| `components/PlanPage.tsx`, `components/TimelinePage.tsx` | Le plan, l'objectif du projet, la chronologie |
| `lib/search.ts`, `components/SearchPanel.tsx` | Chercher et remplacer |
| `lib/notes.ts`, `components/Notes.tsx` | Notes en marge |
| `lib/proofread.ts`, `components/ProofPanel.tsx` | Mode relecture |
| `components/IdeasOverlay.tsx` | Carnet d'idées (Ctrl+K) |
| `lib/files.ts` | Export .txt/.md/.docx/.pdf/.html et import .txt/.md/.docx |
| `lib/versions.ts` | Historique des versions, gardé sur le serveur (IndexedDB en réserve hors ligne) |
| `lib/sounds.ts`, `lib/ambience.ts` | Fond sonore : tes fichiers audio et les liens YouTube |
| `hooks/useSession.ts` | Minuteur de séance et objectif de mots |
| `components/Panels.tsx` | Panneaux Exporter, Importer, Versions, Minuteur, Réglages |
| `lib/shares.ts`, `hooks/useChapterLock.ts`, `components/ShareDialog.tsx`, `components/SharedPage.tsx` | Partage d'un projet avec un autre compte, et verrou du chapitre où quelqu'un écrit |
| `lib/comments.ts`, `hooks/useComments.ts`, `components/Comments.tsx` | Commentaires du relecteur sur un projet partagé : fils, réponses, réglés (#21) |
| `lib/i18n.ts`, `lib/en.ts` | Français et anglais : `t('texte en français')` affiche la traduction anglaise si le compte est en anglais |
| `index.css` | Le style |

## Traduire un texte

Tout texte affiché passe par `t()` : `t('Se connecter')`, ou avec une valeur `t('Bonjour {name}', { name })`.
Pour un nouveau texte, écris-le en français dans `t()`, puis ajoute sa ligne dans `src/lib/en.ts`.
`npm run check:i18n` liste les textes qui n'ont pas encore leur traduction (GitHub le vérifie aussi).

## Le serveur (dossier `server/src/`)

| Fichier | Rôle |
|---|---|
| `index.ts` | Toutes les routes de l'API et le service de l'appli |
| `db.ts` | La base SQLite : tables, réglages, comptes |
| `auth.ts` | Mots de passe (scrypt), sessions (cookie), blocage après 5 essais ratés |
| `library.ts` | Les textes de chaque compte, export et import |
| `media.ts` | Historique des versions et fichiers audio de chaque compte |
| `backups.ts` | Sauvegardes de nuit, téléchargement, restauration |
| `offsite.ts` | Copie des sauvegardes sur un stockage WebDAV |
| `status.ts` | État du serveur pour l'admin et vérification des nouvelles versions (#29, #30) |
| `recovery.ts` | Mot de passe oublié : e-mail (SMTP) et lien |
| `reset.ts` | Commande de secours `lookout-reset` |
| `demo.ts` | Mode démo de la bêta (`LOOKOUT_DEMO`), avec son double verrou |
| `shares.ts` | Partage de projets entre comptes et verrous de chapitre |
| `comments.ts` | Commentaires du relecteur (table `comments`), accès vérifié par le partage |

## L'API

| Requête | Rôle |
|---|---|
| `GET /api/health` | Version, premier lancement à faire ?, inscription ouverte ? |
| `POST /api/setup` | Crée le compte admin (seulement s'il n'y a aucun compte) |
| `POST /api/login`, `POST /api/logout` | Connexion, déconnexion |
| `POST /api/register` | Inscription, si l'admin l'a ouverte |
| `GET /api/me`, `PATCH /api/me` | Mon compte : nom, langue |
| `POST /api/me/password` | Changer de mot de passe |
| `GET /api/me/export`, `POST /api/me/import` | Exporter, importer un compte (.lookout) |
| `GET /api/library`, `PUT /api/library` | Les textes. PUT est refusé (409) si un autre appareil a écrit entre-temps |
| `/api/admin/users` | Lister, créer, changer le rôle, réinitialiser, supprimer des comptes |
| `/api/admin/settings` | Langue par défaut, inscription libre |
| `/api/admin/backups` | Lister, créer, télécharger, restaurer des sauvegardes |
| `/api/shares`, `/api/shared` | Mes partages ; les projets partagés avec moi (lire, écrire un chapitre) |
| `POST /api/locks`, `POST /api/locks/release` | Prendre, regarder (`peek`) ou rendre le verrou d'un chapitre partagé |

## Les tests

Des petits programmes vérifient tout seuls que Lookout marche. GitHub les lance à chaque modification (onglet Actions).

| Où | Ce qui est testé | Commande |
|---|---|---|
| `src/lib/*.test.ts` | Les briques de l'appli : compter les mots, noms reconnus, fusion entre appareils, relecture, recherche, traductions | `npm test` |
| `server/test/api.test.mjs` | Le serveur : premier lancement, comptes, connexion, textes, conflits, export, sauvegardes | `cd server && npm test` |
| `e2e/app.spec.ts` | Un vrai navigateur : créer l'admin, écrire, retrouver son texte sur un autre appareil, créer un compte, passer en anglais | `npm run test:e2e` |

Commence par lire `src/lib/text.test.ts` : chaque test dit en une phrase ce qu'il vérifie.
