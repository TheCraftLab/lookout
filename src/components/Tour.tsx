// Le tutoriel de prise en main : quelques étapes cliquables, à la première
// ouverture. On peut le passer à tout moment, et le revoir depuis le menu
// du compte. Chaque étape met en avant une partie de l'écran (« cible »).

import { useEffect, useLayoutEffect, useState } from 'react'
import { t } from '../lib/i18n'

type Step = { target?: string; title: string; text: string; adminOnly?: boolean }

// Les textes sont en français ; t() les traduit au moment de l'affichage.
const STEPS: Step[] = [
  { title: 'Bienvenue dans Lookout', text: 'Lookout est fait pour écrire sans distraction : ton texte au centre, et tout ce qui touche à ton histoire (personnages, lieux, plan) à portée de main. Ce petit tour prend une minute.' },
  { target: 'sheet', title: 'Le focus', text: 'Tape ton texte : seule ta phrase reste nette, le reste s\'estompe et les outils se cachent. Bouge la souris pour les faire revenir. Échap les cache ou les montre.' },
  { target: 'side', title: 'Projets et chapitres', text: 'À gauche : tes chapitres et tes projets, en sections que tu peux replier. Le crayon renomme le projet ; « ⋯ » le partage, l\'archive ou le supprime.' },
  { target: 'univers', title: 'Ton univers', text: 'Crée une fiche pour un personnage, un lieu ou un objet. Son nom est ensuite reconnu dans le texte : Ctrl+clic dessus ouvre sa fiche.' },
  { target: 'sheet', title: 'Insérer avec @', text: 'Tape @ puis le début d\'un nom pour insérer une fiche. Si elle n\'existe pas encore, Lookout propose de la créer.' },
  { target: 'plan', title: 'Plan et objectif', text: 'Le Plan montre tes chapitres en cartes, avec un résumé et un statut. Tu peux y fixer un objectif de mots et une date.' },
  { target: 'notes', title: 'Notes et idées', text: 'Sélectionne un passage et fais Ctrl+M pour une note en marge. Une idée qui passe ? Ctrl+K la note sans quitter ton texte.' },
  { target: 'save', title: 'Enregistrement', text: 'Tout part sur le serveur tout seul, même après une coupure : ici, en bas, tu vois où ça en est. Ctrl+S crée en plus une version du chapitre.' },
  { target: 'me', title: 'Pour l\'admin', text: 'Dans ton menu, Administration : créer les comptes des autres auteurs, gérer les sauvegardes et leur copie ailleurs, régler l\'envoi d\'e-mails.', adminOnly: true },
  { title: 'C\'est parti', text: 'Ctrl+P ouvre la palette : toutes les commandes au même endroit. Autres raccourcis : Ctrl+S version, Ctrl+F chercher, Ctrl+M note, Ctrl+K idée, Échap outils. Tu peux revoir ce tour depuis ton menu (en haut à droite).' },
]

type Props = { admin: boolean; onClose: () => void }

export function Tour({ admin, onClose }: Props) {
  const steps = STEPS.filter((s) => admin || !s.adminOnly)
  const [i, setI] = useState(0)
  const step = steps[i]
  const [box, setBox] = useState<DOMRect | null>(null)

  // On mesure la cible à chaque étape et quand la fenêtre change de taille.
  useLayoutEffect(() => {
    const measure = () => {
      const el = step.target ? document.querySelector(`[data-tour="${step.target}"]`) : null
      setBox(el ? el.getBoundingClientRect() : null)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [step.target])

  // Clavier : flèches pour avancer ou reculer, Échap pour passer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation()
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((n) => (n < steps.length - 1 ? n + 1 : n))
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose, steps.length])

  const last = i === steps.length - 1
  // La bulle se place sous la cible, ou au-dessus s'il n'y a pas la place.
  const pad = 8
  const cardStyle: React.CSSProperties = {}
  if (box) {
    const below = box.bottom + 200 < window.innerHeight
    cardStyle.top = below ? Math.min(box.bottom + 14, window.innerHeight - 220) : Math.max(12, box.top - 14 - 200)
    cardStyle.left = Math.max(12, Math.min(box.left, window.innerWidth - 372))
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={t('Tutoriel')}>
      {box ? (
        <div className="tourHole" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />
      ) : (
        <div className="tourShade" />
      )}
      <div className={`tourCard${box ? '' : ' center'}`} style={cardStyle}>
        <p className="small">{t('Étape {n} sur {total}', { n: i + 1, total: steps.length })}</p>
        <h2>{t(step.title)}</h2>
        <p>{t(step.text)}</p>
        <div className="dialogBtns">
          {!last && <button onClick={onClose}>{t('Passer')}</button>}
          <span style={{ flex: 1 }} />
          {i > 0 && <button onClick={() => setI(i - 1)}>{t('Précédent')}</button>}
          <button className="primary" autoFocus onClick={() => (last ? onClose() : setI(i + 1))}>{last ? t('Terminer') : t('Suivant')}</button>
        </div>
      </div>
    </div>
  )
}
