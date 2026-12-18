import { portraitArtwork } from './portrait'
import { elements } from './types'
import type { Element, Reward } from './types'

const shapes = {
  water: 'M12 2C10 6 5 10 5 15a7 7 0 0 0 14 0C19 10 14 6 12 2ZM8 15q0 3 3 4',
  fire: 'M12 22c5 0 8-4 8-8 0-5-3-7-3-7s0 3-2 4C16 6 12 3 9 2c2 6-5 7-5 13 0 4 3 7 8 7Zm0 0c-6-2-2-6 0-9 2 3 6 7 0 9Z',
  grass: 'M5 18C-2 4 13 8 21 2c0 11-2 21-16 16ZM2 22 16 9m-6 5v-3m0 3h4',
  ground: 'M1 19 9 5l5 8 3-5 6 11ZM5 13l4-1 2 2 3-1',
  electric: 'M14 2 3 14h8l-1 8 11-13h-8Z',
  book: 'M2 5c4-2 7-1 10 1 4-2 7-3 10-1v15c-3-2-6-2-10 0-4-2-7-2-10 0ZM12 6v14M5 9h3M5 12h3M16 9h3M16 12h3',
  dice: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 7h.6v.6H7ZM16 7h.6v.6H16ZM11.7 11.7h.6v.6h-.6ZM7 16h.6v.6H7ZM16 16h.6v.6H16Z',
  friends: 'M2 20v-1a6 6 0 0 1 12 0v1ZM5 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0Zm10-3a3 3 0 1 1 0 6m1 3q6 0 6 7h-5',
  settings:
    'M3 5h9m4 0h5M3 12h4m4 0h10M3 19h11m4 0h3M12 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0Zm7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
  music:
    'M9 18V5l12-3v14M9 8l12-3M9 18a3.5 2.7 0 1 0-7 0 3.5 2.7 0 1 0 7 0Zm12-2a3.5 2.7 0 1 0-7 0 3.5 2.7 0 1 0 7 0Z',
  silent: 'M9 18V5l12-3v14M9 18a3.5 2.7 0 1 0-7 0 3.5 2.7 0 1 0 7 0ZM2 2l20 20',
  close: 'M5 5l14 14M19 5 5 19',
  back: 'M19 12H4m8-8-8 8 8 8',
  next: 'M5 12h15m-8-8 8 8-8 8',
  pause: 'M6 4h3v16H6zM15 4h3v16h-3z',
  generic: 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM7 7h.5v.5H7ZM12 12h.5v.5H12ZM17 17h.5v.5H17Z',
  'grant-generic': 'M5 5h14v14H5z M8 8h.6v.6H8z M15 15h.6v.6H15z M12 11.6h.6v.6H12z',
  'grant-counter': 'M2 9h18l-5-5m7 11H4l5 5',
  'grant-random': 'M12 3 21 8v9l-9 5-9-5V8ZM3 8l9 5 9-5m-9 5v9M7 14h.4m9-1h.4m-.4 3h.4',
  damage: 'M4 20 18 6m-2 0 5-3-2 6-9 8-3-3ZM4 12l8 8M3 18l3 3',
  heal: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  double: 'M2 16q0-2 4-5t-1-4Q3 7 2 9M2 16h7m4-8 8 8m0-8-8 8',
  wager: 'M12 3c-6 0-9 5-6 8m0-3c0-6 12-6 12 0 0 5-6 4-6 8m0 4v1',
  shield: 'M12 2 3 5c0 9 2 13 9 17 7-4 9-8 9-17ZM12 5v13',
  trophy: 'M6 3h12q0 13-6 13T6 3Zm0 2H2q0 8 6 7m10-7h4q0 8-6 7m-4 4v5m-5 0h10',
  swap: 'M2 8h19l-5-5M22 16H3l5 5',
  edit: 'M3 21l1-5L18 2l4 4L8 20ZM15 5l4 4',
  exit: 'M11 3H4v18h7m5-4 5-5-5-5M9 12h12',
}
export type Icon = keyof typeof shapes
export function icon(name: Icon) {
  return `<svg aria-hidden="true" class="icon" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${shapes[name]}"/></svg>`
}
export const names = ['Renard', 'Corbeau', 'Lièvre', 'Blaireau']
export const rewardName: Record<Reward, string> = {
  damage: 'Damage',
  heal: 'Healing',
  'grant-generic': 'Generic die',
  'grant-random': 'Random die',
  'grant-counter': 'Counter die',
  wager: 'Wager',
}
export function portrait(id: number) {
  return `<div class="portrait" data-animal="${id}" style="--row:${id % 2}" role="img" aria-label="${names[id]}">${portraitArtwork()}</div>`
}
const pipPositions = [[], [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9]]

export function pipFace(value: number) {
  return pipPositions[value]
    .map((position) => `<i style="grid-area:${Math.ceil(position / 3)} / ${((position - 1) % 3) + 1}"></i>`)
    .join('')
}

export function tile(element: Element) {
  return `<span class="tile ${element}">${element === 'fire' ? '<span aria-hidden="true" class="ruby-glaze"></span>' : ''}${icon(element)}</span>`
}
export function cycle() {
  return `<div class="cycle">${elements
    .slice(0, 5)
    .map((e) => `<div>${tile(e)}<small>${e}</small></div>${icon('next')}`)
    .join('')}<div>${tile('water')}<small>water</small></div></div>`
}
export const fleuron = `<svg class="fleuron" viewBox="0 0 172 20" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 12c28 4 70-12 75 1 1 5-10 5-6-1m99 0c-28 4-70-12-75 1-1 5 10 5 6-1M86 1q8 8 0 17-8-9 0-17Z"/><path fill="currentColor" d="M80 10Q66 0 63 7q9-2 17 3Zm12 0q14-10 17-3-9-2-17 3Z"/></svg>`

// The root holds exactly one music control, on the cover or at the table.
// An enamel inlay and its bevel emerge together beneath a single moving tip.
export const muteStroke = `<svg class="stroke" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="lancet-edge" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#6e3722"/><stop offset=".14" stop-color="#e6c6a1"/>
      <stop offset=".32" stop-color="#a26440"/><stop offset=".56" stop-color="#fff0cb"/>
      <stop offset=".75" stop-color="#b57c50"/><stop offset=".92" stop-color="#e1b78a"/>
      <stop offset="1" stop-color="#784021"/>
    </linearGradient>
    <linearGradient id="lancet-lacquer" x1=".8" y1="0" x2=".2" y2="1">
      <stop stop-color="#441316"/><stop offset=".47" stop-color="#9f2d21"/>
      <stop offset=".53" stop-color="#681416"/><stop offset="1" stop-color="#340d0c"/>
    </linearGradient>
  </defs>
  <g stroke-linejoin="round">
    <path fill="url(#lancet-edge)" stroke="#1b0c09" stroke-width="2.75"
      d="M23 20Q30 21 34 27C43 38 55 48 73 66Q79 72 79 80Q71 79 65 73C48 54 35 44 26 34Q21 29 23 20Z"/>
    <path fill="url(#lancet-lacquer)"
      d="M25 24Q30 26 33 30C47 46 62 57 73 69Q76 72 77 77Q72 76 67 71C50 52 38 43 29 33Q26 29 25 24Z"/>
    <path fill="none" stroke="#fff1d2" stroke-opacity=".86" stroke-width="1.25" d="M29 26C43 42 57 51 74 68"/>
    <path fill="#f3c6a3" d="M25 24Q30 26 31 31Q26 30 25 24ZM76 76Q72 75 70 70Q75 71 76 76Z"/>
  </g>
  <g class="nib"><path fill="#ffefdc" d="M0 -7Q.9 -1 6 0Q1 1 0 7Q-1 1 -6 0Q-1 -1 0 -7"/></g>
</svg>`
