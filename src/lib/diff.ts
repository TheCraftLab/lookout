// Comparer deux versions d'un texte, mot à mot (#22).
//
// On compare d'abord les paragraphes (rapide, même sur un long chapitre),
// puis, là où des paragraphes ont changé, les mots à l'intérieur.
// L'algorithme est celui de Myers : le plus petit nombre d'ajouts et de
// retraits qui mène d'un texte à l'autre.

export type DiffPart = { kind: 'same' | 'add' | 'del'; text: string }
type Op = { kind: DiffPart['kind']; index: number } // index dans a (same, del) ou b (add)

// Myers, version simple : garde la trace de chaque étape pour remonter le chemin.
function myers(a: string[], b: string[]): Op[] {
  const n = a.length
  const m = b.length
  const max = n + m
  const off = max + 1
  let v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []
  outer: for (let d = 0; d <= max; d++) {
    trace.push(v.slice())
    const next = v.slice()
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      next[off + k] = x
      if (x >= n && y >= m) {
        v = next
        trace.push(v)
        break outer
      }
    }
    v = next
  }
  // On remonte de la fin vers le début.
  const ops: Op[] = []
  let x = n
  let y = m
  for (let d = trace.length - 2; d >= 0 && (x > 0 || y > 0); d--) {
    const vd = trace[d]
    const k = x - y
    const down = k === -d || (k !== d && vd[off + k - 1] < vd[off + k + 1])
    const pk = down ? k + 1 : k - 1
    const px = vd[off + pk]
    const py = px - pk
    while (x > px && y > py) ops.push({ kind: 'same', index: --x }), y--
    if (d === 0) break
    if (down) ops.push({ kind: 'add', index: --y })
    else ops.push({ kind: 'del', index: --x })
  }
  while (x > 0 && y > 0) ops.push({ kind: 'same', index: --x }), y--
  return ops.reverse()
}

// Les mots et les espaces, gardés tels quels pour pouvoir recoller le texte.
const words = (s: string) => s.split(/(\s+)/).filter((w) => w !== '')

const MAX_WORDS = 6000 // au-delà, un bloc changé est montré en entier (retiré puis ajouté)

function push(out: DiffPart[], kind: DiffPart['kind'], text: string) {
  if (!text) return
  const last = out[out.length - 1]
  if (last && last.kind === kind) last.text += text
  else out.push({ kind, text })
}

function diffWords(a: string, b: string, out: DiffPart[]) {
  const wa = words(a)
  const wb = words(b)
  if (wa.length > MAX_WORDS || wb.length > MAX_WORDS) {
    push(out, 'del', a)
    push(out, 'add', b)
    return
  }
  for (const op of myers(wa, wb)) push(out, op.kind, op.kind === 'add' ? wb[op.index] : wa[op.index])
}

// Compare deux textes. Le résultat se lit dans l'ordre : même texte, retiré, ajouté.
export function diffText(before: string, after: string): DiffPart[] {
  const pa = before.split(/(?<=\n)/)
  const pb = after.split(/(?<=\n)/)
  const out: DiffPart[] = []
  let dels: string[] = []
  let adds: string[] = []
  const flush = () => {
    if (dels.length || adds.length) diffWords(dels.join(''), adds.join(''), out)
    dels = []
    adds = []
  }
  for (const op of myers(pa, pb)) {
    if (op.kind === 'same') {
      flush()
      push(out, 'same', pa[op.index])
    } else if (op.kind === 'del') dels.push(pa[op.index])
    else adds.push(pb[op.index])
  }
  flush()
  return out
}

// Le nombre de mots ajoutés et retirés.
export function diffStats(parts: DiffPart[]): { added: number; removed: number } {
  const count = (s: string) => s.split(/\s+/).filter(Boolean).length
  let added = 0
  let removed = 0
  for (const p of parts) {
    if (p.kind === 'add') added += count(p.text)
    if (p.kind === 'del') removed += count(p.text)
  }
  return { added, removed }
}
