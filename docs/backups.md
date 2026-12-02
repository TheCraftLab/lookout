# Keeping your backups elsewhere

Every night at 3 AM, Lookout makes a full backup in `/data/backups`. But that folder lives on the same machine as the database: if the disk or the Raspberry Pi dies, the backups go with it. Here are two ways to keep a copy elsewhere. You can use both.

## 1. Automatic upload to WebDAV storage (easiest)

Many storages speak WebDAV: Nextcloud, kDrive (Infomaniak), Synology and QNAP (“WebDAV Server” package), Box, pCloud…

1. Create a folder, for example `Lookout`, on that storage.
2. Find its WebDAV address:
   - **Nextcloud**: `https://your-cloud/remote.php/dav/files/YOUR-LOGIN/Lookout` (Files > Settings, bottom left).
   - **kDrive**: `https://ID.connect.kdrive.infomaniak.com/Lookout` (ID = your kDrive number).
   - **Synology**: `https://nas-ip:5006/Lookout` once the WebDAV Server package is installed.
3. Create an **app password** if your storage offers it (Nextcloud: Settings > Security). Do not use your main password.
4. In Lookout: **Administration > Backups > Copy elsewhere (WebDAV)**. Paste the address, login and password, tick “Send each backup”, **Save**, then **Test**.

From then on, every backup (nightly and manual) is also sent to that storage. The card shows the last upload, successful or not. Lookout never deletes anything there: clean up now and then.

## 2. Put `/data/backups` on another disk

You can also have backups written straight to a USB disk or a NAS folder mounted on the machine.

**USB disk on the Pi**, mounted for example on `/mnt/usb`:

```yaml
services:
  lookout:
    # … the rest stays the same
    volumes:
      - lookout-data:/data
      - /mnt/usb/lookout-backups:/data/backups
```

**NAS shared folder** (SMB/CIFS), mounted on `/mnt/nas` with a line in `/etc/fstab`:

```
//192.168.1.20/backups  /mnt/nas  cifs  credentials=/root/.nas,uid=1000,gid=1000,_netdev,nofail  0  0
```

then, in docker-compose:

```yaml
    volumes:
      - lookout-data:/data
      - /mnt/nas/lookout:/data/backups
```

The container runs as the `node` user (uid 1000): the folder must be writable by it. After `docker compose up -d`, click **Back up now** and check that the file shows up on the disk.

## Restoring

- From the app: **Administration > Backups > Restore from a file…** and pick a `lookout-YYYY-MM-DD-HHMM.db` file.
- On a brand new server: install Lookout, create a temporary admin account, then restore the file the same way. All accounts come back.
