import { restoreKits, starter, validLoadout } from './loadouts'
import type { PlayerKits } from './loadouts'
import type { Difficulty } from './types'
import { sound } from './sound'

type Preferences = PlayerKits & {
  difficulty: Difficulty
  opponent: number
  music: boolean
  ambience: boolean
  effects: boolean
  hints: boolean
  reduce: boolean
  cover: string
  field: string
  wins: number
  losses: number
}
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
export const motionReduced = () => systemMotion.matches || prefs.reduce

const defaults: Preferences = {
  ...starter(0),
  loadouts: {},
  difficulty: 'normal',
  animal: 0,
  opponent: 1,
  music: true,
  ambience: true,
  effects: true,
  hints: true,
  reduce: systemMotion.matches,
  cover: 'nocturne',
  field: 'eclipse',
  wins: 0,
  losses: 0,
}

const storeKey = 'rolluminati.1'
function read(): Preferences {
  try {
    const p: Preferences = JSON.parse(localStorage.getItem(storeKey) || '{}')
    if (!['easy', 'normal', 'hard'].includes(p.difficulty)) return defaults
    for (const key of ['animal', 'opponent', 'wins', 'losses'] as const)
      if (!Number.isSafeInteger(p[key]) || p[key] < 0) return defaults
    if (p.animal > 3 || p.opponent > 3) return defaults
    if (
      !['nocturne', 'midnight', 'vespers', 'vitrail', 'affiche'].includes(p.cover) ||
      !['eclipse', 'glass', 'herbal'].includes(p.field)
    )
      return defaults
    if (!validLoadout(p)) return defaults
    return { ...defaults, ...p, ...restoreKits(p), hints: p.hints !== false }
  } catch {
    return defaults
  }
}
export const prefs = read()
function reflectMotion() {
  document.documentElement.classList.toggle('still', motionReduced())
}
systemMotion.addEventListener('change', reflectMotion)
export function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(prefs))
  } catch {
    /* Playable with storage disabled. */
  }
  document.documentElement.classList.toggle('print', ['affiche', 'vitrail'].includes(prefs.cover))
  reflectMotion()
  document.documentElement.classList.toggle('daylight', prefs.cover === 'vitrail')
  sound.setDay(prefs.cover === 'vitrail')
  sound.setEffects(prefs.effects)
  sound.setAmbience(prefs.ambience)
  sound.setMusic(prefs.music)
  const light = document.getElementById('panel-sky')
  if (light) light.ariaLabel = prefs.cover === 'vitrail' ? 'Switch to night' : 'Switch to day'
  const music = document.getElementById('music')
  if (music) music.ariaLabel = (prefs.music ? 'Mute' : 'Play') + ' music'
}
