import { defaultTray, elements } from './types'
import type { Difficulty, Element, Item } from './types'
import { sound } from './sound'

type Preferences = {
  tray: Element[]
  difficulty: Difficulty
  animal: number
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
  inventory: Item[]
}
const systemMotion = matchMedia('(prefers-reduced-motion: reduce)')
export const motionReduced = () => systemMotion.matches || prefs.reduce

const defaults: Preferences = {
  tray: [...defaultTray],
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
  inventory: [],
}

const storeKey = 'rolluminati.1'
function read(): Preferences {
  try {
    const p = JSON.parse(localStorage.getItem(storeKey) || '{}')
    if (
      !Array.isArray(p.tray) ||
      p.tray.length !== defaultTray.length ||
      !p.tray.every((e: Element) => elements.includes(e))
    )
      return defaults
    if (!['easy', 'normal', 'hard'].includes(p.difficulty)) return defaults
    for (const key of ['animal', 'opponent', 'wins', 'losses'])
      if (!Number.isSafeInteger(p[key]) || p[key] < 0) return defaults
    if (p.animal > 3 || p.opponent > 3) return defaults
    if (
      !['nocturne', 'midnight', 'vespers', 'vitrail', 'affiche'].includes(p.cover) ||
      !['eclipse', 'glass', 'herbal'].includes(p.field)
    )
      return defaults
    if (
      !Array.isArray(p.inventory) ||
      p.inventory.length > 2 ||
      p.inventory.some((v: string) => !['potion', 'feather', 'charm', 'void'].includes(v))
    )
      return defaults
    return { ...defaults, ...p, hints: p.hints !== false }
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
