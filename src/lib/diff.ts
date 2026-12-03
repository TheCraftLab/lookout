// Comparer deux versions d'un texte, mot à mot (#22).
//
// On compare d'abord les paragraphes (rapide, même sur un long chapitre),
// puis, là où des paragraphes ont changé, les mots à l'intérieur.
// L'algorithme est celui de Myers : le plus petit nombre d'ajouts et de
// retraits qui mène d'un texte à l'autre.

export type DiffPart = { kind: 'same' | 'add' | 'del'; text: string }
type Op = { kind: DiffPart['kind']; index: number } // index dans a (same, del) ou b (add)

// Myers : on garde, à chaque étape d, la partie utile du tableau (2d+1 cases)
// pour remonter le chemin ensuite. La mémoire grandit comme d², alors on
// s'arrête au-delà de MAX_D changements : l'appelant montre alors le bloc
// en entier (retiré puis ajouté) au lieu de figer l'onglet.
const MAX_D = 3000

function myers(a: string[], b: string[]): Op[] | null {
  const n = a.length
  const m = b.length
  const max = Math.min(n + m, MAX_D)
  const off = max + 1
  const v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = [] // trace[d][k + d] = v[k] avant l'étape d
  let found = -1
  for (let d = 0; d <= max && found < 0; d++) {
    trace.push(v.slice(off - d, off + d + 1))
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v[off + k] = x
      if (x >= n && y >= m) {
        found = d
        break
      }
    }
  }
  if (found < 0) return null
  // On remonte de la fin vers le début.
  const at = (d: number, k: number) => trace[d][k + d]
  const ops: Op[] = []
  let x = n
  let y = m
  for (let d = found; d > 0; d--) {
    const k = x - y
    const down = k === -d || (k !== d && at(d, k - 1) < at(d, k + 1))
    const pk = down ? k + 1 : k - 1
    const px = at(d, pk)
    const py = px - pk
    const sx = down ? px : px + 1 // le point juste après l'ajout ou le retrait
    while (x > sx) ops.push({ kind: 'same', index: --x }), y--
    if (down) ops.push({ kind: 'add', index: --y })
    else ops.push({ kind: 'del', index: --x })
    x = px
    y = py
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
  const ops = wa.length > MAX_WORDS || wb.length > MAX_WORDS ? null : myers(wa, wb)
  if (!ops) {
    push(out, 'del', a)
    push(out, 'add', b)
    return
  }
  for (const op of ops) push(out, op.kind, op.kind === 'add' ? wb[op.index] : wa[op.index])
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
  const ops = myers(pa, pb)
  if (!ops) {
    // Réécriture presque totale d'un très long texte : on compare d'un bloc.
    diffWords(before, after, out)
    return out
  }
  for (const op of ops) {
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
