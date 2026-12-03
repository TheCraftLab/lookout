// Export (télécharger un fichier) et import (lire un fichier choisi).

import type { Chapter, Project } from '../types'
import { getLang } from './i18n'
import { stripMarkdown } from './text'
import { makeZip } from './zip'

export type ExportFormat = 'txt' | 'md' | 'docx' | 'pdf' | 'html' | 'epub'
export type ExportScope = 'chapter' | 'project'

// ---------- Préparer le contenu ----------

// Les chapitres à exporter, chacun avec son titre.
function chaptersFor(project: Project, chapter: Chapter, scope: ExportScope) {
  const list = scope === 'chapter' ? [chapter] : project.chapters
  // Si le chapitre commence déjà par « # Titre », on ne rajoute pas le titre.
  return list.map((c) => {
    const m = c.content.match(/^\s*# (.+)\n?/)
    return m ? { title: m[1].trim(), body: c.content.slice(m[0].length) } : { title: c.title, body: c.content }
  })
}

export function exportFilename(project: Project, chapter: Chapter, scope: ExportScope, format: ExportFormat) {
  const base = scope === 'chapter' ? `${project.name} - ${chapter.title}` : project.name
  const safe = base.replace(/[\\/:*?"<>|]/g, '-').trim() || 'texte'
  return `${safe}.${format}`
}

// Découpe un texte Markdown en blocs : titres et paragraphes.
type Block = { kind: 'h'; level: number; text: string } | { kind: 'p'; text: string }

function toBlocks(md: string): Block[] {
  return md
    .split(/\n\s*\n/) // une ligne vide sépare les paragraphes
    .map((b) => b.trim())
    .filter(Boolean)
    .flatMap((b): Block[] => {
      const lines = b.split('\n')
      const out: Block[] = []
      let para: string[] = []
      for (const line of lines) {
        const h = line.match(/^(#{1,6}) (.*)$/)
        if (h) {
          if (para.length) out.push({ kind: 'p', text: para.join('\n') })
          para = []
          out.push({ kind: 'h', level: h[1].length, text: h[2] })
        } else para.push(line)
      }
      if (para.length) out.push({ kind: 'p', text: para.join('\n') })
      return out
    })
}

// Découpe une ligne en morceaux normaux / gras / italiques.
type Run = { text: string; bold?: boolean; italic?: boolean }

function toRuns(text: string): Run[] {
  const runs: Run[] = []
  const re = /\*\*([^*\n]+)\*\*|(?<!\*)\*([^*\n]+)\*(?!\*)/g
  let last = 0
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0
    if (i > last) runs.push({ text: text.slice(last, i) })
    if (m[1] !== undefined) runs.push({ text: m[1], bold: true })
    else runs.push({ text: m[2], italic: true })
    last = i + m[0].length
  }
  if (last < text.length) runs.push({ text: text.slice(last) })
  return runs
}

// ---------- Les formats ----------

export async function buildExport(
  project: Project,
  chapter: Chapter,
  scope: ExportScope,
  format: ExportFormat,
): Promise<{ filename: string; data: string | Blob }> {
  const filename = exportFilename(project, chapter, scope, format)
  const chapters = chaptersFor(project, chapter, scope)
  const md = chapters.map((c) => `# ${c.title}\n\n${c.body.trim()}\n`).join('\n')

  switch (format) {
    case 'md':
      return { filename, data: md }
    case 'txt':
      return { filename, data: stripMarkdown(md) }
    case 'html':
      return { filename, data: toHtml(project.name, chapters) }
    case 'docx':
      return { filename, data: await toDocx(chapters) }
    case 'pdf':
      return { filename, data: await toPdf(project.name, chapters) }
    case 'epub':
      return { filename, data: new Blob([toEpub(scope === 'chapter' ? `${project.name} - ${chapter.title}` : project.name, chapters)], { type: 'application/epub+zip' }) }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

function runsToHtml(text: string): string {
  return toRuns(text)
    .map((r) => {
      const t = escapeHtml(r.text).replace(/\n/g, '<br>')
      return r.bold ? `<strong>${t}</strong>` : r.italic ? `<em>${t}</em>` : t
    })
    .join('')
}

function toHtml(title: string, chapters: { title: string; body: string }[]): string {
  const body = chapters
    .map((c) => {
      const blocks = toBlocks(c.body)
        .map((b) => (b.kind === 'h' ? `<h${Math.min(b.level + 1, 6)}>${runsToHtml(b.text)}</h${Math.min(b.level + 1, 6)}>` : `<p>${runsToHtml(b.text)}</p>`))
        .join('\n')
      return `<section>\n<h1>${escapeHtml(c.title)}</h1>\n${blocks}\n</section>`
    })
    .join('\n')
  return `<!doctype html>
<html lang="${getLang()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
body{max-width:40em;margin:3em auto;padding:0 1em;font:18px/1.7 Georgia,serif;color:#1b1d21}
h1{font-size:1.6em;margin:2.5em 0 1em}section:first-child h1{margin-top:0}
p{margin:0 0 1em;text-align:justify}
</style>
</head>
<body>
${body}
</body>
</html>
`
}

// ---------- EPUB (#24) ----------
// Un livre numérique : un fichier XHTML par chapitre, et la table des
// matières (nav.xhtml pour EPUB 3, toc.ncx pour les vieilles liseuses).

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

function chapterXhtml(title: string, body: string, lang: string): string {
  const blocks = toBlocks(body)
    .map((b) => {
      const inner = toRuns(b.text)
        .map((r) => {
          const t = xml(r.text).replace(/\n/g, '<br/>')
          return r.bold ? `<strong>${t}</strong>` : r.italic ? `<em>${t}</em>` : t
        })
        .join('')
      const h = Math.min(b.kind === 'h' ? b.level + 1 : 0, 6)
      return b.kind === 'h' ? `<h${h}>${inner}</h${h}>` : `<p>${inner}</p>`
    })
    .join('\n')
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${xml(title)}</title><link rel="stylesheet" href="style.css"/></head>
<body>
<section epub:type="chapter">
<h1>${xml(title)}</h1>
${blocks}
</section>
</body>
</html>
`
}

// Un UUID v4. crypto.randomUUID n'existe qu'en HTTPS : getRandomValues marche partout.
function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

export function toEpub(title: string, chapters: { title: string; body: string }[], when = new Date()): Uint8Array<ArrayBuffer> {
  const lang = getLang()
  const uid = `urn:uuid:${uuid()}` // identifiant du livre, exigé par le format
  const modified = when.toISOString().replace(/\.\d{3}Z$/, 'Z')
  const files = chapters.map((c, i) => ({ href: `chap${i + 1}.xhtml`, title: c.title, body: c.body }))
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${xml(uid)}</dc:identifier>
<dc:title>${xml(title)}</dc:title>
<dc:language>${lang}</dc:language>
<meta property="dcterms:modified">${modified}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
<item id="css" href="style.css" media-type="text/css"/>
${files.map((f, i) => `<item id="c${i + 1}" href="${f.href}" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine toc="ncx">
${files.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('\n')}
</spine>
</package>
`
  const nav = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${xml(title)}</title></head>
<body>
<nav epub:type="toc" id="toc"><h1>${xml(title)}</h1>
<ol>
${files.map((f) => `<li><a href="${f.href}">${xml(f.title)}</a></li>`).join('\n')}
</ol>
</nav>
</body>
</html>
`
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="${xml(uid)}"/></head>
<docTitle><text>${xml(title)}</text></docTitle>
<navMap>
${files.map((f, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(f.title)}</text></navLabel><content src="${f.href}"/></navPoint>`).join('\n')}
</navMap>
</ncx>
`
  const css = 'body{font-family:Georgia,serif;line-height:1.6;margin:0 1em}h1{font-size:1.5em;margin:1.5em 0 1em;text-align:center}p{margin:0;text-indent:1.5em;text-align:justify}h1+p,h2+p,h3+p{text-indent:0}h2,h3{margin:1.2em 0 .6em}\n'
  return makeZip(
    [
      { name: 'mimetype', data: 'application/epub+zip' },
      { name: 'META-INF/container.xml', data: '<?xml version="1.0" encoding="utf-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>\n' },
      { name: 'OEBPS/content.opf', data: opf },
      { name: 'OEBPS/nav.xhtml', data: nav },
      { name: 'OEBPS/toc.ncx', data: ncx },
      { name: 'OEBPS/style.css', data: css },
      ...files.map((f) => ({ name: `OEBPS/${f.href}`, data: chapterXhtml(f.title, f.body, lang) })),
    ],
    when,
  )
}

async function toDocx(chapters: { title: string; body: string }[]): Promise<Blob> {
  // On charge la bibliothèque seulement quand on en a besoin.
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx')
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]
  const children = chapters.flatMap((c, i) => [
    new Paragraph({ text: c.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: i > 0 }),
    ...toBlocks(c.body).map((b) =>
      b.kind === 'h'
        ? new Paragraph({ text: b.text, heading: levels[Math.min(b.level, 3)] })
        : new Paragraph({
            spacing: { after: 200, line: 360 }, // interligne 1,5
            children: toRuns(b.text).map((r) => new TextRun({ text: r.text.replace(/\n/g, ' '), bold: r.bold, italics: r.italic })),
          }),
    ),
  ])
  const doc = new Document({
    styles: { default: { document: { run: { font: 'Times New Roman', size: 24 } } } }, // 12 pt
    sections: [{ children }],
  })
  return Packer.toBlob(doc)
}

async function toPdf(title: string, chapters: { title: string; body: string }[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  pdf.setProperties({ title })
  const margin = 25
  const width = 210 - margin * 2
  const bottom = 297 - margin
  let y = margin

  chapters.forEach((c, i) => {
    if (i > 0) {
      pdf.addPage()
      y = margin
    }
    pdf.setFont('times', 'bold').setFontSize(18)
    for (const line of pdf.splitTextToSize(c.title, width) as string[]) {
      pdf.text(line, margin, y + 6)
      y += 9
    }
    y += 6
    for (const b of toBlocks(c.body)) {
      const isTitle = b.kind === 'h'
      pdf.setFont('times', isTitle ? 'bold' : 'normal').setFontSize(isTitle ? 14 : 12)
      const lineH = isTitle ? 7 : 6.2
      // Le PDF ne garde pas le gras/italique à l'intérieur d'une phrase.
      const lines = pdf.splitTextToSize(stripMarkdown(b.text).replace(/\n/g, ' '), width) as string[]
      for (const line of lines) {
        if (y + lineH > bottom) {
          pdf.addPage()
          y = margin
        }
        pdf.text(line, margin, y + 4)
        y += lineH
      }
      y += 3
    }
  })

  // Numéros de page en bas, au centre
  const pages = pdf.getNumberOfPages()
  pdf.setFont('times', 'normal').setFontSize(10)
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p)
    pdf.text(String(p), 105, 297 - 12, { align: 'center' })
  }
  return pdf.output('blob')
}

// ---------- Télécharger ----------

// Le navigateur « télécharge » un fichier qu'on crée en mémoire (un Blob).
// Quand l'appli tourne en ligne sur claude.ai, on passe par la fonction
// de téléchargement de Claude, car les liens de téléchargement y sont bloqués.
export async function downloadFile(filename: string, data: string | Blob): Promise<'ok' | 'refused'> {
  const claude = (window as unknown as { claude?: { use: (n: string) => Promise<unknown> } }).claude
  if (claude) {
    const downloads = (await claude.use('downloads')) as {
      save: (r: { filename: string; data: string | Blob }) => Promise<unknown>
    } | null
    if (downloads) {
      try {
        await downloads.save({ filename, data })
        return 'ok'
      } catch {
        return 'refused'
      }
    }
  }
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'ok'
}

// ---------- Importer ----------

// Transforme le HTML produit par mammoth (depuis un .docx) en Markdown léger.
function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? ''
    const el = node as Element
    const inner = [...el.childNodes].map(inline).join('')
    if (el.tagName === 'STRONG' || el.tagName === 'B') return inner.trim() ? `**${inner}**` : inner
    if (el.tagName === 'EM' || el.tagName === 'I') return inner.trim() ? `*${inner}*` : inner
    if (el.tagName === 'BR') return '\n'
    return inner
  }
  return [...doc.body.children]
    .map((el) => {
      const h = el.tagName.match(/^H([1-6])$/)
      const text = inline(el).trim()
      if (!text) return ''
      if (h) return `${'#'.repeat(Number(h[1]))} ${text}`
      if (el.tagName === 'UL' || el.tagName === 'OL') return [...el.children].map((li) => `- ${inline(li).trim()}`).join('\n')
      return text
    })
    .filter(Boolean)
    .join('\n\n')
}

export const IMPORT_EXTENSIONS = /\.(txt|md|markdown|docx)$/i

// Lit un fichier .txt, .md ou .docx et le découpe en chapitres aux titres « # ».
export async function readImport(file: File, splitOnHeadings: boolean): Promise<{ title: string; content: string }[]> {
  let text: string
  if (/\.docx$/i.test(file.name)) {
    const mammoth = (await import('mammoth')).default
    const { value } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
    text = htmlToMarkdown(value) + '\n'
  } else {
    text = (await file.text()).replace(/\r\n/g, '\n')
  }
  const fallbackTitle = file.name.replace(IMPORT_EXTENSIONS, '')
  if (!splitOnHeadings) return [{ title: fallbackTitle, content: text }]

  const parts = text.split(/^(?=# )/m).filter((p) => p.trim() !== '')
  if (parts.length === 0) return [{ title: fallbackTitle, content: text }]
  return parts.map((part) => {
    const heading = part.match(/^# (.+)$/m)
    return { title: heading ? heading[1].trim() : fallbackTitle, content: part.trimEnd() + '\n' }
  })
}
