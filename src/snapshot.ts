import { elements, items, traySize } from './types'
import type { Difficulty, GameEvent, Gem, Pair, State } from './types'

export type Snapshot = { state: State; cast: Pair<number>; level: Difficulty }

const version = 2
export const soloSaveKey = `rolluminati.duel.${version}`

const segmentMs = 10_000
const roundSegments = 6
const wagerMs = 8_000
const historyLimit = 16
const timerTolerance = 0.00001
const rewards = ['strike', 'heal', 'double', 'wager'] as const
const levels = ['easy', 'normal', 'hard'] as const
const eventKinds: GameEvent['kind'][] = [
  'throw', 'counter', 'hit', 'heal', 'item', 'prize', 'segment', 'wager', 'roll', 'bust', 'round', 'over',
]

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function among<T>(value: unknown, choices: readonly T[]): value is T {
  return choices.some(choice => choice === value)
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return between(value, min, max) && Number.isInteger(value)
}

function side(value: unknown): value is 0 | 1 {
  return value === 0 || value === 1
}

function pair(value: unknown): value is Pair<unknown> {
  return Array.isArray(value) && value.length === 2
}

function validGems(value: unknown, segment: number, elapsed: number, wagering: boolean): value is Gem[] {
  return Array.isArray(value) && value.length === roundSegments && value.every((gem: unknown, index) => {
    if (!record(gem) || !among(gem.reward, rewards) || !pair(gem.control)) return false
    const [first, second] = gem.control
    if (!between(first, 0, segmentMs + timerTolerance) || !between(second, 0, segmentMs + timerTolerance)) return false
    const available = Math.max(0, Math.min(segmentMs, elapsed - index * segmentMs))
    if (first + second > available + timerTolerance) return false
    const resolved = index < segment || (index === segment && wagering)
    const winner = !resolved || first === second ? null : first > second ? 0 : 1
    const maxDamage = winner === null ? 0 : Math.round(14 * (winner === 0 ? first : second) / segmentMs)
      * (gem.reward === 'double' ? 2 : 1)
    return gem.winner === winner && integer(gem.damage, 0, maxDamage)
  })
}

function validEvents(value: unknown, round: number): value is GameEvent[] {
  if (!Array.isArray(value) || value.length > historyLimit) return false
  let previous: number | undefined
  return value.every((entry: unknown, index) => {
    if (!record(entry) || !integer(entry.id, 1, Number.MAX_SAFE_INTEGER - 1) || !among(entry.kind, eventKinds)) return false
    if (previous !== undefined && entry.id !== previous + 1) return false
    if (index === 0 && value.length < historyLimit && entry.id !== 1) return false
    previous = entry.id
    if (entry.kind === 'over') return false
    if (entry.kind === 'round') return entry.side === null && integer(entry.amount, 2, round)
    if (entry.kind === 'segment') {
      return (entry.side === null || side(entry.side)) && integer(entry.amount, 0, roundSegments - 1)
    }
    if (!side(entry.side)) return false
    const { amount } = entry
    switch (entry.kind) {
      case 'throw':
      case 'roll': return integer(amount, 1, 6)
      case 'counter': return integer(amount, 0, 5)
      case 'hit': return integer(amount, 1, 28)
      case 'heal': return integer(amount, 0, 14)
      case 'wager': return integer(amount, 6, 16)
      case 'bust': return amount === undefined
      case 'prize': return amount === undefined && among(entry.item, items)
      case 'item': return among(entry.item, items) && integer(amount, 1, 20)
    }
  })
}

function validDice(value: unknown, elapsed: number, trays: Pair<unknown>, history: GameEvent[]) {
  if (!Array.isArray(value) || value.length > traySize * 2) return false
  const slots = new Set<number>()
  const latestEvent = history.at(-1)?.id ?? 0
  let previous = 0
  return value.every((die: unknown) => {
    if (!record(die) || !side(die.side) || !integer(die.slot, 0, traySize - 1)) return false
    if (!integer(die.id, previous + 1, latestEvent)) return false
    previous = die.id
    const slot = die.side * traySize + die.slot
    if (slots.has(slot)) return false
    slots.add(slot)
    if (!among(die.element, elements) || (trays[die.side] as unknown[])[die.slot] !== die.element) return false
    if (!integer(die.rolled, 1, 6) || !integer(die.value, 0, die.rolled)) return false
    if (!between(die.expires, elapsed, elapsed + segmentMs + timerTolerance) || die.expires <= elapsed) return false
    const thrown = history.find(event => event.id === die.id)
    return thrown === undefined || (thrown.kind === 'throw' && thrown.side === die.side && thrown.amount === die.rolled)
  })
}

function validWager(value: unknown, current: Gem) {
  if (!record(value) || current.reward !== 'wager' || !side(current.winner)) return false
  if (value.owner !== current.winner || !side(value.turn) || !integer(value.target, 6, 16)) return false
  if (value.limit !== wagerMs || !between(value.left, Number.MIN_VALUE, wagerMs)) return false
  if (value.prize !== 'damage' && !among(value.prize, items)) return false
  return Array.isArray(value.rolls) && value.rolls.length < 3
    && value.rolls.every(roll => integer(roll, 1, 6))
    && value.rolls.reduce((sum, roll) => sum + roll, 0) < value.target
}

function validState(value: unknown): value is State {
  if (!record(value) || !among(value.phase, ['play', 'wager']) || value.winner !== null) return false
  const { phase, round, segment, elapsed, hp, charm, inventory, trays, gems, dice, events, wager } = value
  if (!integer(round, 1) || !integer(segment, 0, roundSegments - 1)) return false
  const segmentEnd = (segment + 1) * segmentMs
  if (!between(elapsed, segment * segmentMs, segmentEnd)) return false
  if (phase === 'wager' ? elapsed !== segmentEnd : elapsed === segmentEnd) return false
  if (!pair(hp) || !hp.every(value => integer(value, 1, 100))) return false
  if (!pair(charm) || !charm.every(value => integer(value, 0, 3))) return false
  if (!pair(inventory) || !inventory.every(bag => Array.isArray(bag) && bag.length <= 2 && bag.every(item => among(item, items)))) return false
  if (!pair(trays) || !trays.every(tray => Array.isArray(tray) && tray.length === traySize && tray.every(element => among(element, elements)))) return false
  if (!validGems(gems, segment, elapsed, phase === 'wager') || !validEvents(events, round)) return false
  if (!validDice(dice, elapsed, trays, events)) return false
  return phase === 'wager' ? validWager(wager, gems[segment]) : wager === null
}

export function parseSoloSnapshot(serialized: string | null, castSize: number): Snapshot | null {
  if (!serialized || serialized.length > 65_536) return null
  let data: unknown
  try {
    data = JSON.parse(serialized)
  } catch {
    return null
  }
  if (!record(data) || (data.version !== undefined && data.version !== version)) return null
  if (!among(data.level, levels) || !pair(data.cast)) return null
  const [player, rival] = data.cast
  if (!integer(player, 0, castSize - 1) || !integer(rival, 0, castSize - 1) || !validState(data.state)) return null
  return { state: data.state, cast: [player, rival], level: data.level }
}
