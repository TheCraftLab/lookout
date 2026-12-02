# Changelog

All notable changes to Lookout. / Les changements de Lookout.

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
