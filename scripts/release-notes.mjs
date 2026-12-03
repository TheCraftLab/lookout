// Sort du CHANGELOG la section d'une version, pour les notes de release (#31).
// Lance : node scripts/release-notes.mjs 1.3.2   (ou v1.3.2)
// Prints the CHANGELOG section of one version, used as release notes.
import { readFileSync } from 'node:fs'

const version = (process.argv[2] ?? '').replace(/^v/, '').trim()
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage : node scripts/release-notes.mjs 1.2.3')
  process.exit(2)
}
const lines = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8').split('\n')
// La version d'un titre « ## 1.2.3 », « ## [1.2.3] » ou « ## v1.2.3 - date ».
const headingVersion = (l) => (l.startsWith('## ') ? l.slice(3).trim().split(/\s/)[0].replace(/^\[|\]$/g, '').replace(/^v/, '') : null)
const start = lines.findIndex((l) => headingVersion(l) === version)
if (start < 0) {
  console.error(`Pas de section « ## ${version} » dans CHANGELOG.md / No "## ${version}" section in CHANGELOG.md`)
  process.exit(1)
}
let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
if (end < 0) end = lines.length
const body = lines.slice(start + 1, end).join('\n').trim()
if (!body) {
  console.error(`La section ${version} est vide / Section ${version} is empty`)
  process.exit(1)
}
process.stdout.write(body + '\n')
