// Fond sonore : on joue en boucle un fichier audio que tu as ajouté.
// (La playlist YouTube, elle, est un lecteur intégré : voir YoutubePlayer.tsx.)

let player: HTMLAudioElement | null = null
let currentUrl: string | null = null

export function playFile(blob: Blob, volume: number) {
  stopAmbience()
  currentUrl = URL.createObjectURL(blob) // une adresse temporaire vers le fichier
  player = new Audio(currentUrl)
  player.loop = true
  player.volume = volume
  player.play().catch(() => {
    // Le navigateur peut refuser de lancer le son sans clic : on ne fait rien.
  })
}

export function stopAmbience() {
  if (player) {
    player.pause()
    player = null
  }
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl)
    currentUrl = null
  }
}

export function setVolume(volume: number) {
  if (player) player.volume = volume
}

// Petit carillon de fin de séance : trois notes douces qui montent.
// Fabriqué par le navigateur (Web Audio API), sans fichier.
let ctx: AudioContext | null = null
export function chime() {
  ctx ??= new AudioContext()
  const c = ctx
  void c.resume()
  ;[660, 880, 1320].forEach((freq, i) => {
    const t = c.currentTime + i * 0.22
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
    osc.connect(g).connect(c.destination)
    osc.start(t)
    osc.stop(t + 1.5)
  })
}
