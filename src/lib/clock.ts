// L'heure du serveur, vue depuis cet appareil.
// Les chapitres sont départagés par leur date de modification. Si l'horloge
// d'un appareil avance ou retarde, ses textes paraîtraient plus récents (ou
// plus anciens) qu'ils ne le sont. On mesure donc l'écart avec le serveur
// (l'en-tête « Date » de ses réponses) et on date les modifications à l'heure
// du serveur. Un écart de quelques secondes est ignoré.

let offset = 0
const TOLERANCE = 5_000

// Appelé à chaque réponse du serveur. « sentAt » : quand la requête est partie.
export function noteServerDate(header: string | null, sentAt: number, receivedAt = Date.now()) {
  const server = header ? Date.parse(header) : NaN
  if (Number.isNaN(server)) return
  // L'en-tête est à la seconde près : on vise le milieu de l'aller-retour.
  const measured = server + 500 - (sentAt + receivedAt) / 2
  offset = Math.abs(measured) > TOLERANCE ? Math.round(measured) : 0
}

// L'heure à utiliser pour dater une modification.
export const now = () => Date.now() + offset

export const clockOffset = () => offset
