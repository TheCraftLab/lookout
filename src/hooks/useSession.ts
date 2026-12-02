// La « séance » d'écriture : un minuteur et un compteur de mots
// écrits depuis le début de la séance (pour l'objectif).

import { useEffect, useRef, useState } from 'react'
import { chime } from '../lib/ambience'
import { t } from '../lib/i18n'

// typedWords : mots tapés depuis l'ouverture (fourni par useLibrary).
export function useSession(typedWords: number, timerMinutes: number, goal: number, notify: (msg: string) => void) {
  const [startWords, setStartWords] = useState(typedWords)
  const [running, setRunning] = useState(false)
  const [seconds, setSeconds] = useState(timerMinutes * 60) // restantes (ou écoulées si séance libre)
  const goalReached = useRef(false)

  const sessionWords = Math.max(0, typedWords - startWords)

  // Si on change la durée dans les réglages, le minuteur s'y adapte (s'il ne tourne pas).
  useEffect(() => {
    if (!running) setSeconds(timerMinutes * 60)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerMinutes])

  // Le tic-tac : une fois par seconde, seulement quand le minuteur tourne.
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setSeconds((s) => {
        if (timerMinutes === 0) return s + 1 // séance libre : on compte vers le haut
        if (s <= 1) {
          setRunning(false)
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running, timerMinutes])

  // Fin du minuteur
  useEffect(() => {
    if (timerMinutes > 0 && seconds === 0) {
      chime()
      notify(t('Séance terminée : {sessionWords} mots écrits. Bravo.', { sessionWords }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds === 0])

  // Objectif atteint (une seule fois par séance)
  useEffect(() => {
    if (goal > 0 && sessionWords >= goal && !goalReached.current) {
      goalReached.current = true
      chime()
      notify(t('Objectif atteint : {goal} mots.', { goal }))
    }
  }, [sessionWords, goal, notify])

  const start = () => {
    if (timerMinutes > 0 && seconds === 0) setSeconds(timerMinutes * 60)
    setRunning(true)
  }
  const pause = () => setRunning(false)
  const newSession = () => {
    setRunning(false)
    setSeconds(timerMinutes * 60)
    setStartWords(typedWords)
    goalReached.current = false
  }

  return { running, seconds, sessionWords, start, pause, newSession }
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${String(s).padStart(2, '0')}`
}
