# Changelog

All notable changes to Lookout. / Les changements de Lookout.

## 1.3.1

### English

**New**
- **Demo mode for test instances** (`LOOKOUT_DEMO=1`, `:edge` image only): no login needed, every visitor is logged in to the first admin account (created if missing), and a "Beta · demo mode" badge stays visible. The `:latest` image ignores the variable.
- **Version shown in the app**: the bottom of the left column shows the Lookout version, and the demo badge shows the version and the build commit (beta images now report their real version instead of `edge`).

**Fixed**
- A collaborator could overwrite the owner's text with a stale draft when both started writing in the same chapter (#7).
- With two devices or tabs open, syncing could undo a project rename, archiving, goal, brief or chapter order made on the other one (#8).
- A chapter renamed from the sidebar could get its old title back (#9).
- A deleted idea could come back from another device (#10).
- One account's safety copies could delete another account's when one login starts with the other (`lea` / `lea-m`). Copies now live in one folder per account (#11).
- Keystrokes typed while a sync conflict was being resolved could be lost (#12).
- Importing an account now applies the same rules to sounds as uploading them (audio only, size and quota); files are served with `nosniff` (#13).
- Versions saved offline by one account are no longer sent to the next account logging in on the same browser (#14).
- Logging out right after typing no longer loses the last words: they are sent first (#15).
- Sync no longer gets stuck on "Saving…" after restoring a backup older than the account's first save (#16).

### Français

**Nouveautés**
- **Mode démo pour les instances de test** (`LOOKOUT_DEMO=1`, image `:edge` seulement) : plus besoin de se connecter, tout visiteur arrive sur le premier compte admin (créé s'il n'existe pas), avec un badge « Bêta · mode démo » toujours visible. L'image `:latest` ignore la variable.
- **Version affichée dans l'appli** : le bas de la colonne de gauche indique la version de Lookout, et le badge du mode démo affiche la version et le commit de l'image (les images bêta donnent maintenant leur vraie version au lieu de `edge`).

**Corrections**
- Un collaborateur pouvait écraser le texte de l'auteur avec un brouillon périmé quand les deux se mettaient à écrire dans le même chapitre (#7).
- Avec deux appareils ou onglets ouverts, la synchro pouvait annuler un renommage de projet, un archivage, un objectif, un énoncé ou l'ordre des chapitres fait sur l'autre (#8).
- Un chapitre renommé depuis la colonne de gauche pouvait reprendre son ancien titre (#9).
- Une idée supprimée pouvait revenir depuis un autre appareil (#10).
- Les copies de sécurité d'un compte pouvaient effacer celles d'un autre quand un identifiant commence comme l'autre (`lea` / `lea-m`). Chaque compte a maintenant son dossier (#11).
- Des frappes tapées pendant un conflit de synchro pouvaient être perdues (#12).
- L'import d'un compte applique aux sons les mêmes règles que l'envoi (audio seulement, taille, place du compte) ; les fichiers sont servis avec `nosniff` (#13).
- Les versions gardées hors ligne par un compte ne partent plus sur le compte suivant du même navigateur (#14).
- Se déconnecter juste après avoir tapé ne perd plus les derniers mots : ils sont envoyés d'abord (#15).
- La synchro ne reste plus bloquée sur « Enregistrement… » après la restauration d'une sauvegarde plus ancienne que le premier enregistrement du compte (#16).

## 1.3.0

### English

**New**
- **Writing exercises**: a new "Exercises" section in the sidebar. "+ New exercise" asks for a brief (premise, constraints, word goal, deadline, what to work on) and creates the project. While you write, the brief is pinned above the text, with constraints to tick and the pace needed to finish on time; click its title to fold it to one line.

### Français

**Nouveautés**
- **Exercices d'écriture** : une nouvelle partie « Exercices » dans la colonne de gauche. « + Nouvel exercice » demande un énoncé (point de départ, contraintes, objectif de mots, date limite, ce qu'on veut travailler) et crée le projet. Pendant l'écriture, l'énoncé est épinglé au-dessus du texte, avec les contraintes à cocher et le rythme pour finir à temps ; un clic sur son titre le replie en une ligne.

## 1.2.0

### English

**New interface**
- **Calmer top bar** in three groups: views (Write, Outline, World, Timeline) as tabs, the four writing panels (Cards, Search, Notes, Proofread) as icons, and the rarer tools (Ideas, Versions, Import, Export, Theme, Settings, Full screen) in one "⋯" menu.
- **Command palette** (Ctrl+P, or the "Commands" button): every action in one list. Type a few letters, accents and case don't matter, Enter runs it. Shortcuts are shown next to each command.
- **Rename a project** without hunting for it: a pencil next to its name, and a "⋯" menu on every project (rename, share, goal, archive, delete). Double-click still works.
- **Sidebar sections fold** (Chapters, Projects, Shared with me, World), and Lookout remembers what you folded.
- **Softer zen mode**: while you type, a thin line at the bottom keeps the save status, word count and timer; a hint at the top says how to bring the tools back.
- Save status, word count, timer and session goal now live together in the bottom bar.

### Français

**Nouvelle interface**
- **Barre du haut plus calme**, en trois groupes : les vues (Écrire, Plan, Univers, Chronologie) en onglets, les quatre panneaux d'écriture (Fiches, Chercher, Notes, Relecture) en icônes, et les outils plus rares (Idées, Versions, Importer, Exporter, Thème, Réglages, Plein écran) dans un menu « ⋯ ».
- **Palette de commandes** (Ctrl+P, ou le bouton « Commandes ») : toutes les actions dans une seule liste. Tape quelques lettres, sans te soucier des accents ni des majuscules, Entrée lance. Le raccourci s'affiche à côté de chaque commande.
- **Renommer un projet** sans chercher : un crayon à côté de son nom, et un menu « ⋯ » sur chaque projet (renommer, partager, objectif, archiver, supprimer). Le double-clic marche toujours.
- **Les sections de la colonne de gauche se replient** (Chapitres, Projets, Partagés avec moi, Univers), et Lookout se souvient de ce qui est replié.
- **Mode zen plus doux** : pendant que tu écris, une fine ligne en bas garde l'enregistrement, les mots et le minuteur ; un petit message en haut rappelle comment retrouver les outils.
- L'enregistrement, les mots, le minuteur et l'objectif de séance sont réunis dans la barre du bas.

## 1.1.0

### English

**New**
- **Share a project** with another account on the server, read-only or read and write. Shared projects appear under "Shared with me". With write access, the chapter someone is writing in is read-only for the other person until one minute without typing.
- **Forgot your password?** A reset link by email, once the admin has set up email (SMTP) in Administration. Without email, the admin can use the rescue command: `docker exec -it lookout lookout-reset <login>`.
- **Versions and background sounds are kept on the server**, so they follow you on every device and are included in backups and account exports.
- **Copy backups elsewhere**: each nightly backup can be sent to WebDAV storage (Synology, QNAP, Nextcloud…). A guide explains the other options (USB drive, NAS mount). See [docs/backups.md](docs/backups.md).
- **Rename a card everywhere**: renaming a character, place or object offers to replace the old name in all your chapters, or to keep it as a nickname. A version is saved first.
- **Create a card from @**: type `@` and a name that doesn't exist yet to create the card without leaving your text.
- **Close a project**: archive it (hidden, reopen any time) or delete it for good, after a safety copy of your account.
- **Dark theme**: light, dark, or follow the system, in Settings.
- **Phones and tablets**: chapter drawer, tools menu, bigger touch targets, and Lookout can be installed on the home screen.
- **Getting-started tour** in 10 steps for new accounts, available again from your menu.
- **What's new** window, shown once after an update.
- Screenshots in the README.

**Upgrade**: pull the new image and restart (`docker compose pull && docker compose up -d`). Your data is upgraded automatically; make a backup first if you want to be safe.

### Français

**Nouveautés**
- **Partager un projet** avec un autre compte du serveur, en lecture seule ou en lecture et écriture. Les projets partagés apparaissent dans « Partagés avec moi ». En écriture, le chapitre où quelqu'un écrit est en lecture seule pour l'autre, jusqu'à une minute sans frappe.
- **Mot de passe oublié ?** Un lien par e-mail, une fois l'envoi d'e-mails (SMTP) réglé par l'admin dans Administration. Sans e-mail, l'admin a la commande de secours : `docker exec -it lookout lookout-reset <identifiant>`.
- **Versions et fonds sonores gardés sur le serveur** : tu les retrouves sur tous tes appareils, dans les sauvegardes et dans l'export de ton compte.
- **Copier les sauvegardes ailleurs** : chaque sauvegarde de nuit peut partir sur un stockage WebDAV (Synology, QNAP, Nextcloud…). Un guide explique les autres solutions (disque USB, dossier du NAS). Voir [docs/backups.fr.md](docs/backups.fr.md).
- **Renommer une fiche partout** : en renommant un personnage, un lieu ou un objet, Lookout propose de remplacer l'ancien nom dans tous tes chapitres, ou de le garder comme surnom. Une version est gardée avant.
- **Créer une fiche depuis @** : tape `@` et un nom qui n'existe pas encore pour créer la fiche sans quitter ton texte.
- **Fermer un projet** : l'archiver (caché, à rouvrir quand tu veux) ou le supprimer pour de bon, après une copie de sécurité de ton compte.
- **Thème sombre** : clair, sombre ou comme le système, dans Réglages.
- **Téléphone et tablette** : tiroir des chapitres, menu des outils, boutons plus grands, et Lookout s'installe sur l'écran d'accueil.
- **Tutoriel de prise en main** en 10 étapes pour les nouveaux comptes, à revoir depuis ton menu.
- Fenêtre **Nouveautés**, affichée une fois après une mise à jour.
- Captures d'écran dans le README.

**Mettre à jour** : récupère la nouvelle image et relance (`docker compose pull && docker compose up -d`). Tes données sont mises à jour toutes seules ; fais une sauvegarde avant si tu veux être tranquille.

## 1.0.0

First public release. / Première version publique.
