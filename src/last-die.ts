import { act, advance, createGame } from './engine'
import { defaultTray, segmentDuration, standardRollDuration, type Reward } from './types'

// Both paths replay exactly the same faces. Only the player's timing changes.
export function lastDiePractice(save: boolean) {
  const five = () => .7
  const two = () => .2
  const state = createGame([defaultTray, defaultTray], () => 0)
  const closing: Reward[] = ['heal', 'grant-generic', 'wager']
  state.gems.sort((a,b) => closing.indexOf(a.reward) - closing.indexOf(b.reward))
  advance(state, 3 * segmentDuration, five)
  state.spent[0] = defaultTray.slice(1).map((_, i) => i)
  state.hp[0] = 65
  state.trays[1][0] = 'generic'
  const play = () => act(state, 0, {type:'throw', slot:defaultTray.length - 1}, five)
  const snapshot = () => ({
    hp: state.hp[0],
    ready: state.trays[0].length - state.spent[0].length,
    damage: state.gems[state.segment - 1].damage,
    owner: state.gems[state.segment - 1].winner,
  })
  if (!save) play()
  advance(state, segmentDuration, five)
  const heal = snapshot()
  act(state, 1, {type:'throw', slot:0}, two)
  advance(state, standardRollDuration, two)
  if (save) play()
  advance(state, segmentDuration - standardRollDuration, five)
  return [heal, snapshot()]
}
