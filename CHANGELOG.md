# Changelog

All notable changes to Lookout. / Les changements de Lookout.

## 1.4.1

### English
**Security and robustness.** Nothing changes in daily use.
- Failed logins sent at the same moment are now all counted by the "5 tries" limit.
- Very long or unusual input in the profile and in texts is handled right away.
- Temporary passwords are drawn evenly, and server log lines are cleaner.
- Dependencies updated (email sending, Word import and export, fonts, build tools).

### Français
**Sécurité et robustesse.** Rien ne change au quotidien.
- Les connexions ratées envoyées au même moment comptent toutes dans la limite de 5 essais.
- Les saisies très longues ou inhabituelles, dans le profil et dans les textes, sont traitées tout de suite.
- Les mots de passe provisoires sont tirés de façon parfaitement égale, et les lignes de log du serveur sont plus propres.
- Dépendances mises à jour (envoi d'e-mails, import et export Word, polices, outils de construction).

## 1.4.0

### English
**In testing** (beta only, Settings > Features in testing)
- Entry preview on hover: hover a name from your world in the text to see a small card with its type, picture and first fields. Ctrl+click still opens the full entry (#20).
- New Universe page: a calmer layout. On the left, the universe menu, the card types and the cards. On the right, the card reads like text (click to edit), empty fields become "+ Role", "+ Appearance" buttons, nicknames are small labels, and the delete action moves to a "⋯" menu. On phones, the list and the card are two screens.

**Added**
- Administration > Server status: a clear checklist for the admin (HTTPS, nightly backup, off-server copy, email, free disk space), each line green, orange or red with a link to the fix (#29).
- "New version available": once a day the server reads the latest release number on GitHub (nothing else is sent). Admins see a link at the bottom of the sidebar, then the release notes and how to update. Can be turned off in Server status or with `LOOKOUT_UPDATE_CHECK=0`; beta images don't check (#30).

- Compare two versions of a chapter: in the version history, "Compare" shows what was added and removed, word by word, between a version and now (or two versions) (#22).
- Chapter status in the left column: a small coloured dot (idea, draft, to review, done), and a menu to change it on the open chapter (#23).
- EPUB export, to reread on a phone or an e-reader: each chapter is an entry in the table of contents (#24).

- Reviewer comments: whoever a project is shared with (even read-only) can select a passage and leave a comment. The author sees it in the margin and in "⋯ > Reviewer comments", replies, and marks it as resolved. Comments never change the text (#21).

**Project**
- Dependabot and CodeQL watch dependencies and code security (#28). Release notes are prepared from this changelog (#31).

**Changed**
- Yes/no settings (typewriter, features in testing) are now on/off switches.

**Fixed**
- Demo mode (beta): "Log out" now shows the login screen, to try another account, instead of logging back in to the demo account at once. A link brings the demo account back.
- Demo mode (beta): Administration > Accounts has a "Switch to this account" button next to each account (no password), and other accounts switch back to the admin from their menu (handy to test sharing and comments). Never available on stable.
- A tab or the phone app that comes back to the front catches up with changes made elsewhere right away, and an open tab checks every minute: no more F5 (#32).
- On phones, the "Replace everywhere" box after renaming an entry scrolls into view.
- Link examples now match the two cards: an object "belongs to" someone, it is not their "former colleague".

### Français
**En test** (bêta seulement, Réglages > Fonctions en test)
- Aperçu des fiches au survol : survole un nom de ton univers dans le texte pour voir une petite carte avec son type, son image et ses premiers champs. Ctrl+clic ouvre toujours la fiche complète (#20).
- Nouvelle page Univers, plus calme. À gauche, le menu de l'univers, les types de fiches et les fiches. À droite, la fiche se lit comme un texte (clic pour modifier), les champs vides deviennent des boutons « + Rôle », « + Apparence », les surnoms sont de petites étiquettes et la suppression passe dans un menu « ⋯ ». Sur téléphone, la liste et la fiche sont deux écrans.

**Ajouté**
- Administration > État du serveur : une liste de contrôle claire pour l'admin (HTTPS, sauvegarde de la nuit, copie hors du serveur, e-mail, place libre), chaque ligne verte, orange ou rouge avec un lien vers la solution (#29).
- « Nouvelle version disponible » : une fois par jour, le serveur lit le numéro de la dernière release sur GitHub (rien d'autre n'est envoyé). L'admin voit un lien en bas de la colonne de gauche, puis les nouveautés et comment mettre à jour. Désactivable dans État du serveur ou avec `LOOKOUT_UPDATE_CHECK=0` ; les images bêta ne vérifient pas (#30).

- Comparer deux versions d'un chapitre : dans l'historique des versions, « Comparer » montre ce qui a été ajouté et retiré, mot à mot, entre une version et maintenant (ou entre deux versions) (#22).
- Statut des chapitres dans la colonne de gauche : une petite pastille de couleur (idée, brouillon, à relire, fini), et un menu pour le changer sur le chapitre ouvert (#23).
- Export EPUB, pour se relire sur téléphone ou liseuse : chaque chapitre est une entrée de la table des matières (#24).

- Commentaires du relecteur : la personne avec qui un projet est partagé (même en lecture seule) sélectionne un passage et laisse un commentaire. L'auteur le voit dans la marge et dans « ⋯ > Commentaires des relecteurs », répond et le marque comme réglé. Les commentaires ne touchent jamais au texte (#21).

**Projet**
- Dependabot et CodeQL surveillent les dépendances et la sécurité du code (#28). Les notes de release sont préparées depuis ce changelog (#31).

**Changé**
- Les réglages oui / non (machine à écrire, fonctions en test) sont maintenant des interrupteurs.

**Corrigé**
- Mode démo (bêta) : « Se déconnecter » montre l'écran de connexion, pour essayer un autre compte, au lieu de reconnecter aussitôt au compte de la démo. Un lien ramène au compte de la démo.
- Mode démo (bêta) : Administration > Comptes a un bouton « Passer sur ce compte » à côté de chaque compte (sans mot de passe), et les autres comptes reviennent à l'admin depuis leur menu (pratique pour tester le partage et les commentaires). Jamais disponible en version stable.
- Un onglet ou l'appli sur téléphone qui revient au premier plan récupère tout de suite les changements faits ailleurs, et un onglet ouvert vérifie chaque minute : plus besoin de F5 (#32).
- Sur téléphone, l'encadré « Remplacer partout » après le renommage d'une fiche défile à la vue.
- Les exemples de liens s'adaptent aux deux fiches : un objet « appartient à » quelqu'un, il n'est pas son « ancien collègue ».

## 1.3.2

### English

**Security and robustness** (#17). Nothing changes in daily use.
- Account import: a small trap file that would decompress to a huge size is refused instead of filling the server's memory.
- Requests from visitors who are not logged in are limited to 1 MB. The 50 MB limit for texts now only applies to logged-in accounts.
- The list of failed logins forgets entries once their block is over (it used to grow forever).
- "Forgot password" answers right away and sends the email afterwards, so the response time no longer reveals whether an account exists.
- Security headers on every response: a Content Security Policy (only Lookout's own files, plus the YouTube player of the background sound), no display inside another site's frame, and a stricter referrer policy.
- A shared chapter held by a collaborator can no longer be changed by the owner on the server side. If the owner typed a few words just before seeing the lock, they are kept in the chapter's version history ("during a lock") and the collaborator's text wins.
- A collaborator writing to a shared chapter now always holds its lock, and their edit is always dated after the version it replaces.
- The app dates its changes with the server's clock when the device's clock is off by more than a few seconds, so a device set to the wrong time can no longer make an old version win.
- With a temporary password, the API only allows changing it (it used to be enforced by the app only).
- Two sign-ups with the same login at the same moment: the second one gets a clean "login taken" error. Unexpected errors now answer in JSON.
- Demo mode (beta) checks its account on each request: after a restore, it picks the first admin again instead of a wrong or missing account.
- A manual backup is now named `-manuelle` and no longer replaces the nightly one. It is still sent to the WebDAV storage.
- Deleting a shared chapter (or its project) while a collaborator holds its lock first saves the collaborator's latest text in the owner's version history.

**For contributors**
- Trunk-based workflow with feature flags (`src/lib/flags.ts`): unfinished features are merged switched off, can be turned on in Settings > Features in testing on the beta and on PR previews, and are always off on stable.
- PR previews: a pull request with the `aperçu` label gets its own image, `:pr-<number>`. `/api/health` now returns the image's channel (`stable`, `edge`, `preview` or `dev`). See `CONTRIBUTING.md`.

### Français

**Sécurité et robustesse** (#17). Rien ne change à l'usage.
- Import d'un compte : un petit fichier piégé qui gonflerait énormément à la décompression est refusé, au lieu de remplir la mémoire du serveur.
- Les envois d'un visiteur non connecté sont limités à 1 Mo. La limite de 50 Mo pour les textes ne vaut plus que pour un compte connecté.
- La liste des connexions ratées oublie les entrées dont le blocage est passé (elle grossissait sans fin).
- « Mot de passe oublié » répond tout de suite et envoie l'e-mail ensuite : la durée de réponse ne révèle plus si un compte existe.
- En-têtes de sécurité sur toutes les réponses : une politique de contenu (CSP : seulement les fichiers de Lookout, plus le lecteur YouTube du fond sonore), pas d'affichage dans le cadre d'un autre site, et une politique de référent plus stricte.
- Un chapitre partagé tenu par un collaborateur ne peut plus être changé par l'auteur, côté serveur. Si l'auteur a tapé quelques mots juste avant de voir le verrou, ils sont gardés dans l'historique des versions du chapitre (« pendant un verrou ») et le texte du collaborateur gagne.
- Un collaborateur qui écrit dans un chapitre partagé en tient toujours le verrou, et sa modification est toujours datée après la version qu'elle remplace.
- L'appli date ses modifications avec l'horloge du serveur quand celle de l'appareil se trompe de plus de quelques secondes : un appareil mal réglé ne peut plus faire gagner une vieille version.
- Avec un mot de passe provisoire, l'API ne permet que de le changer (c'était imposé par l'appli seulement).
- Deux inscriptions au même identifiant au même moment : la seconde reçoit une erreur propre « identifiant pris ». Les erreurs imprévues répondent en JSON.
- Mode démo (bêta) : il vérifie son compte à chaque requête. Après une restauration, il reprend le premier admin au lieu d'un compte faux ou disparu.
- Une sauvegarde manuelle porte maintenant `-manuelle` dans son nom et ne remplace plus celle de la nuit. Elle part toujours sur le stockage WebDAV.
- Supprimer un chapitre partagé (ou son projet) pendant qu'un collaborateur en tient le verrou range d'abord le dernier texte du collaborateur dans l'historique des versions de l'auteur.

**Pour les contributeurs**
- Méthode « trunk-based » avec interrupteurs (`src/lib/flags.ts`) : une fonction pas finie est fusionnée éteinte. On peut l'allumer dans Réglages > Fonctions en test sur la bêta et sur les aperçus de PR. En prod, elle reste toujours éteinte.
- Aperçus de PR : une pull request avec l'étiquette `aperçu` a sa propre image, `:pr-<numéro>`. `/api/health` donne maintenant le canal de l'image (`stable`, `edge`, `preview` ou `dev`). Voir `CONTRIBUTING.md`.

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
