// Vérifie que chaque texte de l'interface a sa traduction anglaise.
// Lance : npm run check:i18n
// Il cherche les t('...') dans src/, plus les libellés des listes
// (types de fiches, champs, statuts...), et les compare à src/lib/en.ts.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'

const files = []
;(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !p.endsWith(path.join('lib', 'en.ts'))) files.push(p)
  }
})('src')

const str = String.raw`'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"`
const unquote = (m) => (m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\\"/g, '"')
const keys = new Set()
for (const f of files) {
  const src = readFileSync(f, 'utf8')
  // t('texte') et t(condition ? 'texte a' : 'texte b')
  for (const m of src.matchAll(new RegExp(String.raw`\bt\(\s*(?:${str})`, 'g'))) keys.add(unquote(m))
  for (const m of src.matchAll(new RegExp(String.raw`\bt\([^'"()]*\?\s*(?:${str})\s*:\s*(?:${str})`, 'g'))) {
    keys.add(m[1] ?? m[2])
    keys.add((m[3] ?? m[4]).replace(/\\'/g, "'"))
  }
  // Libellés traduits au moment de l'affichage
  for (const m of src.matchAll(new RegExp(String.raw`\b(?:label|one|help|title|text): (?:${str})`, 'g'))) keys.add(unquote(m))
  if (f.endsWith('universe.ts')) for (const m of src.matchAll(new RegExp(String.raw`\['\w+', (?:${str})\]`, 'g'))) keys.add(unquote(m))
}

const en = readFileSync('src/lib/en.ts', 'utf8')
// Chaque ligne du dictionnaire : 'texte français': 'texte anglais',  (ou  Mot: '...')
const known = new Set()
for (const m of en.matchAll(new RegExp(String.raw`^\s*(?:${str}|([\wÀ-ÿ]+)):`, 'gm'))) known.add((m[1] ?? m[2] ?? m[3]).replace(/\\'/g, "'"))

const missing = [...keys].filter((k) => !known.has(k) && /[A-Za-zÀ-ÿ]/.test(k))
if (missing.length) {
  console.error(`${missing.length} texte(s) sans traduction anglaise dans src/lib/en.ts :`)
  for (const k of missing) console.error('  ' + JSON.stringify(k))
  process.exit(1)
}
console.log(`Traductions : ${keys.size} textes, tous traduits.`)
