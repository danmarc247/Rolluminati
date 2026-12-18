import type { State, Side } from './types'

// Both copies have the same pip floor. Spending the shorter one first can
// open a prize slot sooner. Preserve tray order on a tie.
export function preferredCharm(s: State, side: Side): number {
  const items = s.inventory[side]
  const first = items.indexOf('charm')
  if (first !== 0 || items[1] !== 'charm') return first
  const reserve = s.charmReserve?.[side]
  return (reserve?.[1] ?? 3) < (reserve?.[0] ?? 3) ? 1 : 0
}
