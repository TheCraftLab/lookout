# Garder tes sauvegardes ailleurs

Chaque nuit à 3 h, Lookout fait une sauvegarde complète dans `/data/backups`. Mais ce dossier est sur la même machine que la base : si le disque ou le Raspberry Pi lâche, les sauvegardes partent avec. Voici deux façons d'en garder une copie ailleurs. Tu peux faire les deux.

## 1. Envoi automatique sur un stockage WebDAV (le plus simple)

Beaucoup de stockages parlent WebDAV : Nextcloud, kDrive (Infomaniak), Synology et QNAP (paquet « WebDAV Server »), Box, pCloud…

1. Crée un dossier, par exemple `Lookout`, sur ce stockage.
2. Trouve son adresse WebDAV :
   - **Nextcloud** : `https://ton-cloud/remote.php/dav/files/TON-IDENTIFIANT/Lookout` (Fichiers > Réglages, en bas à gauche).
   - **kDrive** : `https://ID.connect.kdrive.infomaniak.com/Lookout` (ID = numéro de ton kDrive).
   - **Synology** : `https://ip-du-nas:5006/Lookout` une fois le paquet WebDAV Server installé.
3. Crée un **mot de passe d'application** si ton stockage le propose (Nextcloud : Paramètres > Sécurité). Ne mets pas ton mot de passe principal.
4. Dans Lookout : **Administration > Sauvegardes > Copie ailleurs (WebDAV)**. Colle l'adresse, l'identifiant et le mot de passe, coche « Envoyer chaque sauvegarde », **Enregistrer**, puis **Tester**.

Ensuite, chaque sauvegarde (celle de la nuit et celles que tu fais à la main) part aussi sur ce stockage. La carte montre le dernier envoi, réussi ou non. Lookout n'efface jamais rien là-bas : fais le ménage de temps en temps.

## 2. Mettre `/data/backups` sur un autre disque

Tu peux aussi faire écrire les sauvegardes directement sur un disque USB ou un dossier de NAS monté sur la machine.

**Disque USB sur le Pi**, monté par exemple sur `/mnt/usb` :

```yaml
services:
  lookout:
    # … le reste ne change pas
    volumes:
      - lookout-data:/data
      - /mnt/usb/lookout-backups:/data/backups
```

**Dossier partagé d'un NAS** (SMB/CIFS), monté sur `/mnt/nas` avec une ligne dans `/etc/fstab` :

```
//192.168.1.20/sauvegardes  /mnt/nas  cifs  credentials=/root/.nas,uid=1000,gid=1000,_netdev,nofail  0  0
```

puis, dans le docker-compose :

```yaml
    volumes:
      - lookout-data:/data
      - /mnt/nas/lookout:/data/backups
```

Le conteneur tourne avec l'utilisateur `node` (uid 1000) : le dossier doit lui être accessible en écriture. Après `docker compose up -d`, fais **Sauvegarder maintenant** et vérifie que le fichier apparaît sur le disque.

## Restaurer

- Depuis l'appli : **Administration > Sauvegardes > Restaurer depuis un fichier…** et choisis un fichier `lookout-AAAA-MM-JJ-HHMM.db`.
- Sur un serveur tout neuf : installe Lookout, crée un compte admin provisoire, puis restaure le fichier de la même façon. Tous les comptes reviennent.
