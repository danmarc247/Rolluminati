import type { Item, Side, State } from './types'
import { boardLimit, standardRollDuration } from './types'
import { beats, counterTarget, queueFull, scores } from './engine'

// Advice is read-only. No unrevealed roll, CPU plan or random draw is used.
export function openingDie(s: State, side: Side): number | undefined {
  if (
    s.phase !== 'play' ||
    s.elapsed < 2400 ||
    s.elapsed >= 6100 ||
    s.spent[side].length ||
    s.rolling ||
    s.queue.length ||
    s.dice.length >= boardLimit ||
    s.dice.some((d) => d.side === side)
  )
    return
  const last = s.dice.at(-1)
  if (last && last.expires <= s.elapsed + standardRollDuration) return
  const tray = s.trays[side]
  const strong = tray.findIndex((element) => counterTarget(s, side, element))
  if (strong >= 0) return strong
  // Prefer one of the duplicates over the only copy of a counter.
  const safe = tray
    .map((element, index) => ({ element, index }))
    .filter(({ element }) => !last || !beats(last.element, element))
  return (safe.find(({ element, index }) => tray.lastIndexOf(element) !== index) ?? safe[0])?.index
}

export function usefulItem(s: State, side: Side): Item | undefined {
  if (s.phase !== 'play') return
  const bag = s.inventory[side]
  if (s.hp[side] <= 50 && bag.includes('potion')) return 'potion'
  if (bag.includes('void') && !queueFull(s) && s.dice.length >= 3) {
    // Don't advise throwing away a lead or clearing dice about to expire.
    const arrival = s.elapsed + (s.rolling?.remain ?? 0) + (s.queue.length + 1) * standardRollDuration
    const survivors = s.dice.filter((d) => d.expires > arrival)
    const totals = scores({ ...s, dice: survivors })
    if (survivors.length >= 3 && totals[side] < totals[1 - side]) return 'void'
  }
  if (
    bag.includes('charm') &&
    !s.charm[side] &&
    s.trays[side].length - s.spent[side].length >= 3 &&
    s.elapsed >= 2400 &&
    s.elapsed < 6100 &&
    !s.spent[side].length
  )
    return 'charm'
}
