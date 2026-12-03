// La fenêtre « Nouveautés » : elle s'ouvre une fois après une mise à jour.
// Le serveur retient, pour chaque compte, la dernière version vue.
// Pour une nouvelle version : ajoute ses nouveautés dans NEWS (et leur
// traduction dans en.ts), en plus du CHANGELOG.

import { t } from '../lib/i18n'

const NEWS: Record<string, () => string[]> = {
  '1.4.0': () => [
    t('Comparer deux versions d\'un chapitre : dans « Versions du chapitre », « Comparer » montre ce qui a été ajouté et retiré, mot à mot.'),
    t('Le statut de chaque chapitre (idée, brouillon, à relire, fini) en pastille dans la colonne de gauche.'),
    t('Export EPUB, pour te relire sur téléphone ou liseuse.'),
    t('Commentaires du relecteur : la personne avec qui tu partages un projet commente un passage, tu réponds et tu règles.'),
    t('Un onglet ou l\'appli sur téléphone se met à jour tout seul quand tu y reviens : plus besoin de F5.'),
    t('Pour l\'admin : une page « État du serveur » et un avis quand une nouvelle version sort.'),
  ],
  '1.3.0': () => [
    t('Exercices d\'écriture : une partie « Exercices » dans la colonne de gauche, et « + Nouvel exercice » pour noter un énoncé.'),
    t('Pendant que tu écris, l\'énoncé reste au-dessus du texte : contraintes à cocher, objectif, jours restants. Un clic sur son titre le replie.'),
  ],
  '1.2.0': () => [
    t('Une barre du haut plus calme : les vues en onglets, les panneaux d\'écriture en icônes, le reste dans le menu « ⋯ ».'),
    t('Ctrl+P ouvre la palette de commandes : tape ce que tu veux faire, Entrée lance.'),
    t('Renommer un projet : un crayon à côté de son nom, et un menu « ⋯ » sur chaque projet.'),
    t('Les sections de la colonne de gauche se replient, et Lookout s\'en souvient.'),
    t('Mode zen plus doux : une fine ligne en bas garde l\'enregistrement, les mots et le minuteur.'),
  ],
  '1.1.0': () => [
    t('Partage : confie un projet à un autre compte, en lecture seule ou en lecture et écriture.'),
    t('Mot de passe oublié : un lien par e-mail, ou la commande de secours lookout-reset.'),
    t('Tes versions et tes fonds sonores sont gardés sur le serveur : tu les retrouves sur tous tes appareils.'),
    t('Sauvegardes : une copie part toute seule sur un stockage WebDAV (NAS, Nextcloud…).'),
    t('Renommer une fiche la renomme partout dans tes textes.'),
    t('Tape @ et un nom nouveau pour créer la fiche sans quitter ton texte.'),
    t('Fermer un projet : l\'archiver pour plus tard, ou le supprimer.'),
    t('Thème sombre, et un vrai affichage sur téléphone et tablette.'),
    t('Un tutoriel de prise en main, à revoir quand tu veux depuis ton menu.'),
  ],
}

export const hasNews = (version: string) => Boolean(NEWS[version])

export function WhatsNew({ version, onClose }: { version: string; onClose: () => void }) {
  const items = NEWS[version]?.() ?? []
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="dialog whatsNew"
        role="dialog"
        aria-modal="true"
        aria-label={t('Nouveautés de la version {v}', { v: version })}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose() }}
      >
        <h2>{t('Nouveautés de la version {v}', { v: version })}</h2>
        <ul>
          {items.map((x) => <li key={x}>{x}</li>)}
        </ul>
        <div className="dialogBtns">
          <button className="primary" autoFocus onClick={onClose}>{t('C\'est parti')}</button>
        </div>
      </div>
    </div>
  )
}
