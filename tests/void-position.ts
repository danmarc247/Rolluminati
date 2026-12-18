import { act, advance, createGame } from '../src/engine'
import { defaultTray, type Side } from '../src/types'

// Play three actual throws. The six expires after the fourth sample, the
// five after the ninth, leaving a rival two alone for the tenth.
export function voidPosition(side: Side, elapsed = 58100) {
  const six = () => .99
  const s = createGame([defaultTray, defaultTray], six)
  const rival = side === 0 ? 1 : 0
  s.inventory[side] = ['void']
  const heal = s.gems.findIndex(gem => gem.reward === 'heal')
  ;[s.gems[5], s.gems[heal]] = [s.gems[heal], s.gems[5]]
  advance(s, 42700, six)
  act(s, rival, {type:'throw', slot:0})
  advance(s, 5500, six)
  act(s, side, {type:'throw', slot:0})
  advance(s, 1300, () => .7)
  act(s, rival, {type:'throw', slot:6})
  advance(s, elapsed - s.elapsed, () => .2)
  s.hp[side] = 4
  return s
}
