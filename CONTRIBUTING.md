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

## Translations

The interface is in French and English. Every visible text goes through `t()` with the French text as the key, for example `t('Se connecter')` or `t('Bonjour {name}', { name })`. The English text lives in `src/lib/en.ts`. When you add a text, add its English line too; `npm run check:i18n` lists anything missing.

To add a language, copy `src/lib/en.ts`, translate it, and add the language to `src/lib/i18n.ts` and to the language choices in the app. Open an issue first so we can agree on it.

## Security

Please do not open a public issue for a security problem. Use GitHub's "Report a vulnerability" button (Security tab) instead.
