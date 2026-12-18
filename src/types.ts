export const elements = ['water', 'fire', 'grass', 'ground', 'electric', 'generic'] as const
export type Element = (typeof elements)[number]
export const defaultTray: Element[] = [
  'water',
  'fire',
  'grass',
  'ground',
  'electric',
  'fire',
  'water',
  'grass',
]
export const traySize = defaultTray.length
export const pendingQueueLimit = 3
export const boardLimit = 10
export const trayLimit = 11
export const standardRollDuration = 1300
export const openingRollDuration = 650
/** Only the revealed part of a roll is airborne. Preparation stays in the queue. */
export const flightDuration = (duration: number) => (duration === openingRollDuration ? 500 : 800)
export const segmentDuration = 10_000
export const roundDuration = 60_000
export type Side = 0 | 1
export type Pair<T> = [T, T]
export const rewards = ['damage', 'heal', 'grant-generic', 'grant-random', 'grant-counter', 'wager'] as const
export type Reward = (typeof rewards)[number]
export const grades = ['unrevealed', 'contested', 'cracked', 'refined', 'flawless', 'mythic'] as const
export type Grade = (typeof grades)[number]
export type Item = 'potion' | 'feather' | 'charm' | 'void'
export const items: Item[] = ['potion', 'feather', 'charm', 'void']
export type Prize = Item
export type Die = {
  id: number
  side: Side
  slot: number
  element: Element
  rolled: number
  value: number
  expires: number
  damagedBy?: number[]
}
export type QueueEntry = { side: Side; slot: number } & (
  | { element: Element; itemSlot?: never }
  // An older save can have a Void that was already paid when queued.
  | { element: 'void'; itemSlot?: number }
)
export type Rolling = QueueEntry & { remain: number; duration: number; rolled: number | null }
export type Gem = {
  reward: Reward
  control: Pair<number>
  winner: Side | null
  damage: number
  tied: boolean
  purity: number
  grade: Grade
  score: number
}
export type Wager = {
  owner: Side
  turn: Side
  target: number
  rolls: number[]
  /** Finished claimant rolls, retained while the rival attempts the steal. */
  ownerRolls?: number[]
  prize: Prize
  phase: 'offer' | 'winner-turn' | 'steal-turn'
  bank: number // Zero in a steal turn means the claimant busted and only an exact score wins.
  damage: number
}
export type GameEvent = {
  id: number
  kind:
    | 'throw'
    | 'counter'
    | 'hit'
    | 'heal'
    | 'item'
    | 'prize'
    | 'segment'
    | 'wager'
    | 'roll'
    | 'bust'
    | 'round'
    | 'over'
    | 'stolen'
    | 'pass'
    | 'grant'
  side: Side | null
  contact?: { source: number; target: number; from: Element; to: Element }
  amount?: number
  item?: Item
}
export type State = {
  privateDuel?: boolean
  phase: 'play' | 'wager' | 'over'
  winner: Side | null
  hp: Pair<number>
  inventory: Pair<Item[]>
  charm: Pair<number>
  charmSlot: Pair<number | null>
  /** Remaining charges on partially used, unarmed charms, by inventory slot. */
  charmReserve?: Pair<Array<number | null>>
  trays: Pair<Element[]>
  spent: Pair<number[]>
  queue: QueueEntry[]
  rolling: Rolling | null
  dice: Die[]
  round: number
  segment: number
  elapsed: number
  gems: Gem[]
  wager: Wager | null
  events: GameEvent[]
}
export type Action =
  | { type: 'throw'; slot: number }
  | { type: 'roll' }
  | { type: 'hold' }
  | { type: 'use'; slot: number }
  | { type: 'cash-out' }
  | { type: 'wager' }
export type Difficulty = 'easy' | 'normal' | 'hard'
// All times in milliseconds. Control is sampled in whole seconds.
