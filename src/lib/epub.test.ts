import { describe, expect, test } from 'vitest'
import { toEpub } from './files'
import { crc32 } from './zip'

// Relit le ZIP : la liste des fichiers et leur contenu (sans compression).
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset)
  const dec = new TextDecoder()
  const out = new Map<string, string>()
  let p = 0
  while (view.getUint32(p, true) === 0x04034b50) {
    const crc = view.getUint32(p + 14, true)
    const size = view.getUint32(p + 18, true)
    const nameLen = view.getUint16(p + 26, true)
    const name = dec.decode(bytes.subarray(p + 30, p + 30 + nameLen))
    const data = bytes.subarray(p + 30 + nameLen, p + 30 + nameLen + size)
    expect(crc32(data)).toBe(crc)
    out.set(name, dec.decode(data))
    p += 30 + nameLen + size
  }
  return out
}

describe('export EPUB (#24)', () => {
  const chapters = [
    { title: 'La tour', body: 'Elias monta au **phare**.\n\nIl *attendit* & regarda <loin>.' },
    { title: 'Le guet', body: '## Matin\n\nRien.' },
  ]
  const files = unzip(toEpub('Je descends', chapters, new Date('2026-12-03T10:00:00Z')))

  test("le premier fichier est « mimetype », comme l'exige le format", () => {
    expect([...files.keys()][0]).toBe('mimetype')
    expect(files.get('mimetype')).toBe('application/epub+zip')
    expect(files.get('META-INF/container.xml')).toContain('OEBPS/content.opf')
  })

  test('un fichier par chapitre, dans la table des matières', () => {
    expect(files.has('OEBPS/chap1.xhtml')).toBe(true)
    expect(files.has('OEBPS/chap2.xhtml')).toBe(true)
    const nav = files.get('OEBPS/nav.xhtml')!
    expect(nav).toContain('<a href="chap1.xhtml">La tour</a>')
    expect(nav).toContain('<a href="chap2.xhtml">Le guet</a>')
    expect(files.get('OEBPS/content.opf')).toContain('<dc:title>Je descends</dc:title>')
    expect(files.get('OEBPS/content.opf')).toMatch(/<dc:identifier id="uid">urn:uuid:[0-9a-f-]{36}<\/dc:identifier>/)
  })

  test('gras, italique et caractères spéciaux sont gardés proprement', () => {
    const c1 = files.get('OEBPS/chap1.xhtml')!
    expect(c1).toContain('<strong>phare</strong>')
    expect(c1).toContain('<em>attendit</em> &amp; regarda &lt;loin&gt;.')
    expect(files.get('OEBPS/chap2.xhtml')).toContain('<h3>Matin</h3>')
  })
})
