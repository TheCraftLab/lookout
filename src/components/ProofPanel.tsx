// Le panneau du mode relecture : la légende des couleurs, le nombre
// de chaque défaut, et la liste pour aller voir chacun.

import type { ProofIssue, ProofKind } from '../lib/proofread'
import { t } from '../lib/i18n'

export const PROOF_KINDS: { kind: ProofKind; label: string; help: string }[] = [
  { kind: 'repetition', label: 'Répétitions', help: 'Le même mot à moins de 40 mots d\'écart' },
  { kind: 'longue', label: 'Phrases longues', help: 'Plus de 35 mots' },
  { kind: 'adverbe', label: 'Adverbes en -ment', help: 'Un verbe plus fort ferait-il mieux ?' },
]

type Props = {
  text: string
  issues: ProofIssue[]
  onGoto: (issue: ProofIssue) => void
  onClose: () => void
}

export function ProofPanel({ text, issues, onGoto, onClose }: Props) {
  return (
    <aside className="drawer proof" aria-label={t('Relecture')}>
      <div className="drawerHead">
        <b>{t('Relecture')}</b>
        <button className="x" onClick={onClose} aria-label={t('Quitter la relecture')}>×</button>
      </div>
      <p className="small">{t('Tout le texte reste net. Échap pour quitter. Ce sont des pistes : c\'est toi qui décides.')}</p>
      {PROOF_KINDS.map(({ kind, label, help }) => {
        const list = issues.filter((i) => i.kind === kind)
        return (
          <div key={kind}>
            <div className="sec proofHead">
              <span className={`swatch pr-${kind}`} /> {t(label)} <span className="count">{list.length}</span>
            </div>
            <p className="small">{t(help)}</p>
            <div className="apps">
              {list.slice(0, 40).map((issue) => (
                <button key={kind + issue.start} onClick={() => onGoto(issue)}>
                  <span>
                    {kind === 'longue'
                      ? text.slice(issue.start, Math.min(issue.end, issue.start + 60)) + '…'
                      : t('« {quote} »', { quote: text.slice(issue.start, issue.end) })}
                  </span>
                </button>
              ))}
              {list.length > 40 && <p className="small">{t('… et')} {list.length - 40} {t('autres.')}</p>}
            </div>
          </div>
        )
      })}
    </aside>
  )
}
