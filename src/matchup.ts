import { beats } from './engine'
import { tile, icon } from './art'
import { elements } from './types'
import type { Element } from './types'
import './matchup.css'

export function showMatchup(host: HTMLElement, die: Element) {
  if (host.dataset.die === die) return
  host.dataset.die = die
  const victim = elements.find(other => beats(die, other))
  const threat = elements.find(other => beats(other, die))
  const face = (name: Element) => `<span>${tile(name)}${name}</span>`
  const arrow = `<b>−1 pip${icon('next')}</b>`
  if (victim && threat) {
    host.innerHTML = `${face(threat)}${arrow}${face(die)}${arrow}${face(victim)}`
    host.ariaLabel = `${threat} takes one pip from ${die}. ${die} takes one pip from ${victim}.`
  } else {
    host.innerHTML = `${face(die)}<em>No elemental damage given or taken.</em>`
    host.ariaLabel = 'Generic dice neither deal nor take elemental damage.'
  }
}
