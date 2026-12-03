# Contributing to Lookout

Thanks for your interest! Issues and pull requests are welcome, in English or French.

## Reporting a bug

Open an issue with:
- what you did, what you expected, what happened
- your Lookout version (Administration > Accounts shows it) and how you installed it (Docker, Portainer, from source)
- your browser

## Proposing a change

1. For anything bigger than a small fix, open an issue first so we can agree on the idea.
2. Fork, create a branch, make your change.
3. Check that everything builds and the tests pass:
   - `npm run build && npm run lint && npm run check:i18n && npm test`
   - `cd server && npm run build && npm test`
   - `npm run test:e2e` (end-to-end tests in a browser; first time: `npx playwright install chromium`)

   GitHub runs all of these on every pull request. If you add a feature, add a test for it.
4. Open a pull request describing what changes for the user.

Code comments are written in French and kept simple: the project is also a learning project. New code should follow the same style.

By contributing, you agree that your contribution is licensed under the [GNU AGPL v3](LICENSE).

## How changes ship

Lookout uses **trunk-based development**: `main` is the only long-lived branch.

- **One short branch per change**, merged into `main` through a pull request within a few days. CI must be green.
- **Three channels**, each a Docker image:
  - `:edge` = beta, rebuilt on every push to `main`.
  - `:pr-<number>` = preview of one pull request, built only when the PR has the `aperçu` label (and on each new push while it has it).
  - `:latest` (and `:1.2.3`) = stable, built from a `v*` tag when a release is published.
- **Unfinished features are merged switched off**, behind a feature flag in `src/lib/flags.ts`:
  1. Add a line to `FLAGS` (`id`, `label`, `help`, with English text in `en.ts`).
  2. In the component, `const on = useFlag('my-id')` and show the feature only when `on`.
  3. On the beta, turn it on in Settings > Features in testing. On a PR preview, flags are on by default. On stable, they are always off, whatever the browser says.
  4. When the feature is ready, remove its flag and the `if`s that test it. It ships with the next release.
- **Hotfixes** follow the same path (branch, PR, beta), just faster.
- **Dependencies** are watched by Dependabot (weekly PRs, security fixes right away) and the code is scanned by CodeQL on every PR. Dependabot PRs go through CI like any other.
- **Releasing:** move the "Unreleased" section of `CHANGELOG.md` under `## X.Y.Z` and bump the version in both `package.json` files. Then Actions > *Release notes* > Run workflow with the version: it creates a draft release `vX.Y.Z` with that CHANGELOG section. Read it and click *Publish*; publishing creates the tag, which builds `:latest`. A release created by hand with empty notes gets the same section automatically.

The image's channel is written into it at build time (`LOOKOUT_CHANNEL`) and returned by `/api/health`; an environment variable cannot change it.

## Translations

The interface is in French and English. Every visible text goes through `t()` with the French text as the key, for example `t('Se connecter')` or `t('Bonjour {name}', { name })`. The English text lives in `src/lib/en.ts`. When you add a text, add its English line too; `npm run check:i18n` lists anything missing.

To add a language, copy `src/lib/en.ts`, translate it, and add the language to `src/lib/i18n.ts` and to the language choices in the app. Open an issue first so we can agree on it.

## Security

Please do not open a public issue for a security problem. Use GitHub's "Report a vulnerability" button (Security tab) instead.
