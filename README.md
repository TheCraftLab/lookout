# Lookout

**A distraction-free writing app with a built-in story world, that you host yourself.**

Lookout fades everything except the sentence you are writing. Around it, you keep your whole story world: characters, places, objects, events and a glossary, recognised in your text as you type. It runs on your own server (a PC, a NAS, a Raspberry Pi), with an account for each writer and nightly backups. Nothing leaves your machine.

[Lire en français](README.fr.md)

![Writing with focus on the current paragraph](docs/images/editor-en.png)

## Features

**Writing**
- Focus on the current sentence or paragraph, typewriter scrolling, an interface that disappears while you type (a thin status line stays)
- Command palette (Ctrl+P): every action in one searchable list, with its shortcut
- Light Markdown, projects split into chapters, word counts and daily words
- Session timer and word goal, background sound (your audio files or a YouTube playlist)
- Light and dark themes, works on phones and tablets (installable on the home screen)
- Version history for every chapter, kept on the server, import `.txt` `.md` `.docx`, export `.txt` `.md` `.docx` `.pdf` `.html`

**Story world**
- Cards for characters, places, objects, events and a glossary, with picture and relations
- Names (and first names) recognised in the text: Ctrl+click opens the card next to the text
- Type `@` to insert a card's name (or create a new card), "who appears in this chapter", appearances across all chapters
- Rename a card and its name changes everywhere in your text
- One world shared by several projects (a novel and a game script, for example)

**Structure and revision**
- Plan view with summaries and statuses (drag to reorder), project goal with a weekly pace
- Timeline built from dated events, search and replace across a whole world
- Margin notes, quick idea notebook (Ctrl+K), proofreading mode (repetitions, long sentences, adverbs)

**Self-hosting**
- Several accounts per server, each with private texts; the first account is the admin
- Share a project with another account, read-only or read and write
- Forgotten password: reset link by email, or a rescue command for the admin
- One SQLite file, nightly backups (30 kept), copied to WebDAV storage if you want, restore from the app, export and import an account
- Works offline for a while: changes are kept in the browser and sent when the server is back
- English and French interface

## Screenshots

| | |
|---|---|
| ![A character card in the story world](docs/images/universe-en.png) | ![Dark theme](docs/images/dark-en.png) |

<img src="docs/images/phone-en.png" alt="On a phone" width="260">

## Install

You need Docker. Create a `docker-compose.yml`:

```yaml
services:
  lookout:
    image: ghcr.io/thecraftlab/lookout:latest
    container_name: lookout
    restart: unless-stopped
    ports:
      - "8090:8090"
    environment:
      - TZ=Europe/Paris # nightly backup runs at 3 AM in this time zone
    volumes:
      - lookout-data:/data

volumes:
  lookout-data:
```

Then:

```bash
docker compose up -d
```

Open `http://your-server:8090`. The first screen asks you to create the admin account. The admin then creates an account for each writer (Administration > Accounts) and hands over the temporary password.

The image works on 64-bit PCs and servers (amd64) and on Raspberry Pi 4 and 5 with a 64-bit system (arm64).

**Portainer:** Stacks > Add stack, paste the file above, Deploy.

**Update:**

```bash
docker compose pull && docker compose up -d
```

Your data lives in the `lookout-data` volume and is never touched by an update.

**Access from the Internet:** put Lookout behind a reverse proxy with HTTPS. See [docs/https.md](docs/https.md) (Caddy or Nginx Proxy Manager). Never expose port 8090 directly without HTTPS.

## Settings

| Variable | Default | Role |
|---|---|---|
| `PORT` | `8090` | Port inside the container |
| `DATA_DIR` | `/data` | Database and backups |
| `BACKUPS_KEPT` | `30` | Number of backups kept |
| `TZ` | UTC | Time zone (the nightly backup runs at 3 AM) |
| `LOOKOUT_UPDATE_CHECK` | `1` | `0` = never look for a new version on GitHub (otherwise once a day, `:latest` image only) |
| `LOOKOUT_DEMO` | (empty) | `1` = demo mode for a test instance: automatic login to the first admin account (created if missing), visible "Beta" badge. **`:edge` image only**, ignored by `:latest`. |

Language, open registration and accounts are managed from the app (Administration).

**Locked-out admin (forgotten password):** `docker exec lookout lookout-reset` lists the accounts, `docker exec lookout lookout-reset <username>` gives a temporary password.

## Backups

- Every night at 3 AM, Lookout copies the whole database into `/data/backups` and keeps the last 30.
- Administration > Backups: back up now, download a backup, restore one, or restore from a `.db` file. Before restoring, Lookout always backs up the current state.
- Each writer can export their account (My account > Export) as a `.lookout` file and import it on another Lookout server.

- **Copy elsewhere:** each backup can be sent automatically to WebDAV storage (Nextcloud, kDrive, NAS…), or written to a USB disk or a NAS. See [docs/backups.md](docs/backups.md).

## Run from source

Node.js 22.13 or newer.

```bash
npm install && npm run build
cd server && npm install && npm run build && npm start
# open http://localhost:8090
```

For development, run `npm run dev` in `server/` and `npm run dev` at the root (Vite on port 5173, API calls forwarded to 8090).

Stack: React + TypeScript (Vite) for the app, Node.js + Express + SQLite (`node:sqlite`) for the server. The code is commented in French; [docs/code-tour.fr.md](docs/code-tour.fr.md) gives a reading order.

## Contributing

Bug reports and ideas are welcome in the issues, pull requests too. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[GNU AGPL v3](LICENSE) © TheCraftLab. You can use, modify and share Lookout freely. If you offer a modified version as an online service, you must share your changes under the same license.
