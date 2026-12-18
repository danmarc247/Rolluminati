import { parseCampaign } from './campaign'
import type { CampaignRun } from './campaign'
import { gemDamage, gemGrade } from './engine'
import {
  boardLimit,
  elements,
  items,
  flightDuration,
  openingRollDuration,
  pendingQueueLimit,
  rewards,
  segmentDuration,
  standardRollDuration,
  trayLimit,
  traySize,
} from './types'
import type { Difficulty, GameEvent, Gem, Item, Pair, Side, State } from './types'

// Only presentation metadata. Never use these indexes to decide ownership.
export type HandLayout = { slots: number[]; sortedOrder?: number[]; scrollFraction?: number }
export type Snapshot = { state: State; hand?: HandLayout; cast: Pair<number>; level: Difficulty; campaign?: CampaignRun }

const version = 4
export const soloSaveKey = `rolluminati.duel.${version}`

const historyLimit = 16
const timerTolerance = 0.00001
const levels = ['easy', 'normal', 'hard'] as const
const hiddenGrade = { winner: null, tied: false, purity: 0, score: 0, grade: 'unrevealed' } as const
const eventKinds: GameEvent['kind'][] = [
  'throw',
  'counter',
  'hit',
  'heal',
  'item',
  'prize',
  'segment',
  'wager',
  'roll',
  'bust',
  'round',
  'over',
  'grant',
  'pass',
  'stolen',
]

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function among<T>(value: unknown, choices: readonly T[]): value is T {
  return choices.some((choice) => choice === value)
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}

function integer(value: unknown, min: number, max = Number.MAX_SAFE_INTEGER): value is number {
  return between(value, min, max) && Number.isInteger(value)
}

function side(value: unknown): value is Side {
  return value === 0 || value === 1
}

function pair(value: unknown): value is Pair<unknown> {
  return Array.isArray(value) && value.length === 2
}

function validGems(value: unknown, segment: number, elapsed: number, phase: State['phase']): value is Gem[] {
  if (!Array.isArray(value) || value.length !== rewards.length) return false
  const seen = new Set()
  return value.every((gem: unknown, index) => {
    if (!record(gem) || !among(gem.reward, rewards) || seen.has(gem.reward) || !pair(gem.control))
      return false
    seen.add(gem.reward)
    const [first, second] = gem.control
    const available = Math.max(
      0,
      Math.min(10, Math.floor((elapsed - index * segmentDuration + timerTolerance) / 1000)),
    )
    if (!integer(first, 0, available) || !integer(second, 0, available) || first + second > available)
      return false

    const resolved = index < segment || (index === segment && phase !== 'play')
    const expected = resolved ? gemGrade([first, second]) : hiddenGrade
    if (
      gem.winner !== expected.winner ||
      gem.tied !== expected.tied ||
      gem.purity !== expected.purity ||
      gem.score !== expected.score ||
      gem.grade !== expected.grade
    )
      return false

    if (expected.tied) return gem.damage === gemDamage(expected)
    if (expected.winner === null || (index === segment && phase === 'wager')) return gem.damage === 0
    return integer(gem.damage, gem.reward === 'wager' ? 0 : 1, gemDamage(expected))
  })
}

function validEvents(value: unknown, round: number, victory: boolean): value is GameEvent[] {
  if (!Array.isArray(value) || value.length > historyLimit) return false
  if (victory && value.at(-1)?.kind !== 'over') return false
  let previous: number | undefined
  return value.every((entry: unknown, index) => {
    if (
      !record(entry) ||
      !integer(entry.id, 1, Number.MAX_SAFE_INTEGER - 1) ||
      !among(entry.kind, eventKinds)
    )
      return false
    if (previous !== undefined && entry.id !== previous + 1) return false
    if (index === 0 && value.length < historyLimit && entry.id !== 1) return false
    previous = entry.id
    if (entry.kind === 'over') return victory && index === value.length - 1 && entry.side === 0
    if (entry.kind === 'round') return entry.side === null && integer(entry.amount, 2, round)
    if (entry.kind === 'segment') {
      return (entry.side === null || side(entry.side)) && integer(entry.amount, 0, rewards.length - 1)
    }
    if (!side(entry.side)) return false
    const { amount } = entry
    switch (entry.kind) {
      case 'throw':
      case 'roll':
        return integer(amount, 1, 6)
      case 'counter':
        if (entry.contact !== undefined) {
          const pair = entry.contact
          if (!record(pair) || !integer(pair.source, 1, entry.id - 1) ||
              !integer(pair.target, 1, entry.id - 1) || pair.source === pair.target ||
              !among(pair.from, elements) || !among(pair.to, elements)) return false
        }
        return integer(amount, 0, 5)
      case 'hit':
        return integer(amount, 1, 23)
      case 'heal':
        return integer(amount, 1, 16)
      case 'wager':
        return integer(amount, 6, 16)
      case 'bust':
        return integer(amount, 6, 18)
      case 'grant':
        return integer(amount, traySize, trayLimit - 1)
      case 'stolen':
      case 'pass':
        return amount === undefined
      case 'prize':
        return amount === undefined && among(entry.item, items)
      case 'item':
        switch (entry.item) {
          case 'potion':
            return integer(amount, 1, 20)
          case 'feather':
            return amount === 10
          case 'charm':
            return integer(amount, 1, 3)
          case 'void':
            return integer(amount, 0, boardLimit)
        }
        return false
    }
  })
}

function validTrays(value: unknown, gems: Gem[]): value is State['trays'] {
  if (!pair(value)) return false
  return value.every((tray, player) => {
    if (
      !Array.isArray(tray) ||
      tray.length < traySize ||
      tray.length > trayLimit ||
      !tray.every((element) => among(element, elements))
    )
      return false
    const grants = gems.filter((gem) => gem.winner === player && gem.reward.startsWith('grant-'))
    return (
      tray.length === traySize + grants.length &&
      grants.every(
        (gem, index) => (tray[traySize + index] === 'generic') === (gem.reward === 'grant-generic'),
      )
    )
  })
}

function validSpent(value: unknown, trays: State['trays']): value is State['spent'] {
  return (
    pair(value) &&
    value.every(
      (slots, player) =>
        Array.isArray(slots) &&
        slots.length <= trays[player].length &&
        new Set(slots).size === slots.length &&
        slots.every((slot) => integer(slot, 0, trays[player].length - 1)),
    )
  )
}

function validCombat(
  rawDice: unknown,
  rawQueue: unknown,
  rolling: unknown,
  elapsed: number,
  trays: State['trays'],
  spent: State['spent'],
  inventory: State['inventory'],
  history: GameEvent[],
  victory: boolean,
) {
  // Older saves can have three waiting entries during prep. Keep the saved
  // order and let the runtime capacity gate block new entries until it drains.
  if (
    !Array.isArray(rawDice) ||
    rawDice.length > boardLimit ||
    !Array.isArray(rawQueue) ||
    rawQueue.length > pendingQueueLimit ||
    (rolling === null && rawQueue.length !== 0)
  )
    return false

  const activeSlots: Pair<Set<number>> = [new Set(), new Set()]
  function claimSlot(player: Side, slot: unknown, element: unknown) {
    if (
      !integer(slot, 0, trays[player].length - 1) ||
      trays[player][slot] !== element ||
      !spent[player].includes(slot) ||
      activeSlots[player].has(slot)
    )
      return false
    activeSlots[player].add(slot)
    return true
  }
  const reservedItems: Pair<Set<number>> = [new Set(), new Set()]
  function validQueueEntry(entry: unknown) {
    if (!record(entry) || !side(entry.side)) return false
    if (entry.element !== 'void') {
      return entry.itemSlot === undefined && claimSlot(entry.side, entry.slot, entry.element)
    }
    if (entry.slot !== -1) return false
    // Older saves already paid for their queued Void, with no item slot.
    const { side: player, itemSlot } = entry
    if (itemSlot === undefined) return true
    const bag = inventory[player]
    if (!integer(itemSlot, 0, bag.length - 1) || bag[itemSlot] !== 'void' || reservedItems[player].has(itemSlot))
      return false
    reservedItems[player].add(itemSlot)
    return true
  }

  if (!rawQueue.every(validQueueEntry)) return false
  if (rolling !== null) {
    if (!record(rolling) || !validQueueEntry(rolling)) return false
    const { duration, remain, rolled } = rolling
    if (duration !== openingRollDuration && duration !== standardRollDuration) return false
    if (!between(remain, 0, duration)) return false
    const revealBoundary = flightDuration(duration)
    // A gem can settle exactly at a reveal or landing boundary. The roll
    // resumes at that boundary after the players finish the wager.
    if (
      rolled === null
        ? remain < revealBoundary - timerTolerance
        : remain > revealBoundary + timerTolerance ||
          (rolling.element === 'void' ? rolled !== 6 : !integer(rolled, 1, 6))
    )
      return false
  }

  const latestEvent = history.at(-1)?.id ?? 0
  const exactLifetimeLimit = elapsed + segmentDuration + timerTolerance
  const legacyTickLimit = (Math.floor((elapsed + timerTolerance) / 1000) + 1) * 1000 + segmentDuration
  let previous = 0
  return rawDice.every((die: unknown) => {
    if (
      !record(die) ||
      !side(die.side) ||
      !claimSlot(die.side, die.slot, die.element) ||
      !integer(die.id, previous + 1, latestEvent)
    )
      return false
    previous = die.id
    if (!integer(die.rolled, 1, 6) || !integer(die.value, 1, die.rolled)) return false
    if (
      !between(die.expires, elapsed, legacyTickLimit) ||
      (!victory && die.expires === elapsed) ||
      (die.expires > exactLifetimeLimit && die.expires % 1000 !== 0)
    )
      return false
    const thrown = history.find((event) => event.id === die.id)
    if (thrown && (thrown.kind !== 'throw' || thrown.side !== die.side || thrown.amount !== die.rolled))
      return false
    const attackers = die.damagedBy
    if (attackers === undefined) return die.rolled === die.value
    if (
      !Array.isArray(attackers) ||
      attackers.length !== die.rolled - die.value ||
      new Set(attackers).size !== attackers.length
    )
      return false
    return attackers.every((id) => {
      if (!integer(id, 1, latestEvent) || id === die.id) return false
      const attack = history.find((event) => event.id === id)
      return attack === undefined || (attack.kind === 'throw' && attack.side !== die.side)
    })
  })
}

function validWager(value: unknown, current: Gem, events: GameEvent[]) {
  if (!record(value) || current.reward !== 'wager' || !side(current.winner)) return false
  const { owner, turn, target, phase, bank, prize, rolls, ownerRolls, damage } = value
  if (
    owner !== current.winner ||
    !integer(target, 6, 16) ||
    !among(prize, items) ||
    damage !== gemDamage(current) ||
    (phase !== 'steal-turn' && ownerRolls !== undefined)
  )
    return false
  if (!Array.isArray(rolls) || rolls.length > 2 || !rolls.every((roll) => integer(roll, 1, 6))) return false
  const sum = rolls.reduce((total, roll) => total + roll, 0)
  switch (phase) {
    case 'offer':
      return turn === owner && bank === 0 && rolls.length === 0
    case 'winner-turn':
      return turn === owner && bank === 0 && sum < target
    case 'steal-turn': {
      if (turn !== (owner === 0 ? 1 : 0)) return false
      let ownerTotal = bank
      if (bank === 0) {
        const bust = events.at(-1 - rolls.length)
        if (sum >= target || bust?.kind !== 'bust' || bust.side !== owner || !integer(bust.amount, target + 1, 18))
          return false
        ownerTotal = bust.amount
      } else if (!integer(bank, 1, target - 1) || sum > bank) return false

      // Older saves did not retain the claimant faces. When present, check
      // them against the wager's recorded rolls as well as the final total.
      if (ownerRolls === undefined) return true
      if (!Array.isArray(ownerRolls) || ownerRolls.length < 1 || ownerRolls.length > 3 ||
          !ownerRolls.every(roll => integer(roll, 1, 6)) ||
          ownerRolls.reduce((sum, roll) => sum + roll, 0) !== ownerTotal)
        return false
      const start = events.length - rolls.length - Number(bank === 0) - ownerRolls.length
      const offered = events[start - 1]
      return offered?.kind === 'wager' && offered.side === owner && offered.amount === target &&
        ownerRolls.every((roll, i) => {
          const event = events[start + i]
          return event?.kind === 'roll' && event.side === owner && event.amount === roll
        })
    }
    default:
      return false
  }
}

function validState(value: unknown, allowVictory: boolean): value is State {
  if (!record(value) || value.privateDuel !== undefined || !among(value.phase, ['play', 'wager', 'over'] as const)) return false
  const victory = value.phase === 'over'
  if (victory ? !allowVictory || value.winner !== 0 : value.winner !== null) return false
  const {
    phase,
    round,
    segment,
    elapsed,
    hp,
    charm,
    charmSlot,
    charmReserve,
    inventory,
    trays,
    spent,
    gems,
    dice,
    queue,
    rolling,
    events,
    wager,
  } = value
  if (!integer(round, 1) || !integer(segment, 0, rewards.length - 1)) return false
  const segmentEnd = (segment + 1) * segmentDuration
  if (!between(elapsed, segment * segmentDuration, segmentEnd)) return false
  if (phase === 'play' ? elapsed === segmentEnd : elapsed !== segmentEnd) return false
  if (!pair(hp) || !integer(hp[0], 1, 100) || (victory ? hp[1] !== 0 : !integer(hp[1], 1, 100))) return false
  if (victory && (rolling !== null || !Array.isArray(queue) || queue.length !== 0)) return false
  if (!pair(charm) || !charm.every((value) => integer(value, 0, 3))) return false
  if (
    !pair(inventory) ||
    !inventory.every(
      (bag) => Array.isArray(bag) && bag.length <= 2 && bag.every((item) => among(item, items)),
    )
  )
    return false
  if (
    !pair(charmSlot) ||
    !charmSlot.every((slot, player) => {
      if (charm[player] === 0) return slot === null
      const bag = inventory[player] as Item[]
      return integer(slot, 0, bag.length - 1) && bag[slot] === 'charm'
    })
  )
    return false
  if (
    charmReserve !== undefined &&
    (!pair(charmReserve) ||
      !charmReserve.every((reserve, player) => {
        const bag = inventory[player] as Item[]
        return (
          Array.isArray(reserve) &&
          reserve.length <= bag.length &&
          reserve.every(
            (charge, slot) =>
              charge === null ||
              (integer(charge, 1, 2) && bag[slot] === 'charm' && charmSlot[player] !== slot),
          )
        )
      }))
  )
    return false
  if (
    !validGems(gems, segment, elapsed, phase) ||
    !validEvents(events, round, victory) ||
    !validTrays(trays, gems) ||
    !validSpent(spent, trays) ||
    !validCombat(dice, queue, rolling, elapsed, trays, spent, inventory as State['inventory'], events, victory)
  )
    return false
  return phase === 'wager' ? validWager(wager, gems[segment], events) : wager === null
}

// Discard an invalid layout without losing an otherwise playable save.
function readHand(value: unknown, state: State): HandLayout | undefined {
  if (!record(value) || !Array.isArray(value.slots)) return
  const { slots, sortedOrder } = value
  const size = state.trays[0].length
  if (slots.length < traySize || slots.length > size || new Set(slots).size !== slots.length) return
  for (const [i, slot] of slots.entries()) {
    if (!integer(slot, 0, size - 1)) return
    if (slot < traySize && slot !== i) return
    if (slot >= traySize && i < traySize && !state.spent[0].includes(i)) return
  }
  for (let bonus = traySize; bonus < size; bonus++) if (!slots.includes(bonus)) return
  const layout: HandLayout = { slots }
  if (between(value.scrollFraction, 0, 1)) layout.scrollFraction = value.scrollFraction
  if (sortedOrder === undefined) return layout
  if (!Array.isArray(sortedOrder) || sortedOrder.length !== slots.length ||
      new Set(sortedOrder).size !== slots.length || !sortedOrder.every(slot => slots.includes(slot))) return
  return { ...layout, sortedOrder }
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
  const campaign = data.campaign === undefined ? undefined : parseCampaign(data.campaign)
  if (campaign === null || (campaign &&
      (campaign.status !== 'active' || campaign.player !== player || campaign.opponent !== rival))) return null
  if (!integer(player, 0, castSize - 1) || !integer(rival, 0, castSize - 1) || !validState(data.state, Boolean(campaign)))
    return null

  // An older save can still contain a deadline snapped to the next tick.
  // Without a saved landing time only the remaining duration can be capped.
  const expiryLimit = data.state.elapsed + segmentDuration
  for (const die of data.state.dice) die.expires = Math.min(die.expires, expiryLimit)

  const result: Snapshot = { state: data.state, cast: [player, rival], level: data.level }
  const hand = readHand(data.hand, data.state)
  if (hand) result.hand = hand
  return campaign ? { ...result, campaign } : result
}
