import {
  boardLimit,
  defaultTray,
  elements,
  items,
  flightDuration,
  openingRollDuration,
  pendingQueueLimit,
  rewards,
  roundDuration,
  segmentDuration,
  standardRollDuration,
  traySize,
} from './types.ts'
import type {
  Action,
  Die,
  Element,
  GameEvent,
  Gem,
  Grade,
  Item,
  Pair,
  QueueEntry,
  Side,
  State,
} from './types.ts'

export { createCpu } from './cpu.ts'

const elemental = elements.filter((element) => element !== 'generic')
const opponent = (side: Side): Side => (side === 0 ? 1 : 0)
const pick = <T>(options: readonly T[], rng: () => number): T => options[Math.floor(rng() * options.length)]
const roll = (rng: () => number) => 1 + Math.floor(rng() * 6)
const featherRevival = 10
const healGemRevival = 2
const gradeWeight: Record<Grade, number> = {
  unrevealed: 0,
  contested: 0,
  cracked: 0.9,
  refined: 1.05,
  flawless: 1.15,
  mythic: 1.3,
}

function record(s: State, kind: GameEvent['kind'], side: Side | null, amount?: number, item?: Item): number {
  const id = (s.events.at(-1)?.id ?? 0) + 1
  s.events.push({
    id,
    kind,
    side,
    ...(amount === undefined ? {} : { amount }),
    ...(item === undefined ? {} : { item }),
  })
  if (s.events.length > 16) s.events.shift()
  return id
}

function newGems(rng: () => number): Gem[] {
  const order = [...rewards]
  for (let index = order.length - 1; index > 0; index--) {
    const other = Math.floor(rng() * (index + 1))
    const reward = order[index]
    order[index] = order[other]
    order[other] = reward
  }
  // Pair each grant with a distinct legal closer. Every legal timeline
  // has exactly two source permutations, preserving equal odds and the
  // existing five RNG draws. Previously saved timelines stay untouched.
  const partner = { 'grant-generic': 'damage', 'grant-random': 'heal', 'grant-counter': 'wager' } as const
  const last = order.length - 1
  const final = order[last]
  if (final in partner) {
    const swap = order.indexOf(partner[final as keyof typeof partner])
    order[last] = order[swap]
    order[swap] = final
  }
  return order.map((reward) => ({
    reward,
    control: [0, 0],
    winner: null,
    damage: 0,
    grade: 'unrevealed',
    score: 0,
    purity: 0,
    tied: false,
  }))
}

export function createGame(
  trays: Pair<Element[]>,
  rng = Math.random,
  startingItems: Pair<Item[]> = [[], []],
): State {
  return {
    phase: 'play',
    winner: null,
    hp: [100, 100],
    inventory: [startingItems[0].slice(0, 2), startingItems[1].slice(0, 2)],
    charm: [0, 0],
    charmSlot: [null, null],
    trays: [
      defaultTray.map((fallback, slot) => trays[0][slot] ?? fallback),
      defaultTray.map((fallback, slot) => trays[1][slot] ?? fallback),
    ],
    spent: [[], []],
    queue: [],
    rolling: null,
    dice: [],
    round: 1,
    segment: 0,
    elapsed: 0,
    gems: newGems(rng),
    wager: null,
    events: [],
  }
}

export function beats(element: Element, target: Element): boolean {
  const index = element === 'generic' ? -1 : elemental.indexOf(element)
  return index >= 0 && elemental[(index + 1) % elemental.length] === target
}

export function scores(s: Pick<State, 'dice'>): Pair<number> {
  const totals: Pair<number> = [0, 0]
  for (const die of s.dice) totals[die.side] += die.value
  return totals
}

function hurt(s: State, target: Side, amount: number): number {
  const damage = Math.min(amount, s.hp[target])
  if (damage > 0) {
    s.hp[target] -= damage
    record(s, 'hit', opponent(target), damage)
  }
  return damage
}

function consumeItem(s: State, side: Side, slot: number) {
  s.inventory[side].splice(slot, 1)
  s.charmReserve?.[side].splice(slot, 1)
  for (const entry of s.rolling ? [s.rolling, ...s.queue] : s.queue) {
    if (entry.side === side && entry.itemSlot !== undefined && entry.itemSlot > slot) entry.itemSlot--
  }
  const armed = s.charmSlot[side]
  if (armed === null) return
  if (armed === slot) {
    s.charmSlot[side] = null
    s.charm[side] = 0
  } else if (armed > slot) s.charmSlot[side] = armed - 1
}

export function healGemNetDamage(hp: number, damage: number, inventory: Item[]): number {
  if (hp > damage) return damage
  const restored = inventory.includes('feather') ? featherRevival : healGemRevival
  return hp - restored
}

function resolveKnockouts(s: State, healTarget?: Side) {
  for (const side of [0, 1] as const) {
    if (s.hp[side] > 0) continue
    const feather = s.inventory[side].indexOf('feather')
    if (feather >= 0) {
      consumeItem(s, side, feather)
      s.hp[side] = featherRevival
      record(s, 'item', side, featherRevival, 'feather')
    } else if (side === healTarget) heal(s, side, healGemRevival)
  }
  if (s.hp[0] > 0 && s.hp[1] > 0) return
  s.winner = s.privateDuel && s.hp[0] === 0 && s.hp[1] === 0 ? null : s.hp[0] === 0 ? 1 : 0
  s.phase = 'over'
  s.queue = []
  s.rolling = null
  record(s, 'over', s.winner)
}

function heal(s: State, side: Side, base: number) {
  const amount = Math.min(base, 100 - s.hp[side])
  if (amount > 0) {
    s.hp[side] += amount
    record(s, 'heal', side, amount)
  }
}

function nextGem(s: State, rng: () => number) {
  if (s.phase !== 'play') return
  if (s.elapsed < roundDuration) {
    s.segment++
    return
  }
  s.round++
  s.segment = 0
  s.elapsed = 0
  s.gems = newGems(rng)
  s.trays = [s.trays[0].slice(0, traySize), s.trays[1].slice(0, traySize)]
  s.spent = [[], []]
  for (const side of [0, 1] as const) {
    const slot = s.charmSlot[side]
    if (slot === null || s.charm[side] >= 3) continue
    const reserve = (s.charmReserve ??= [[], []])
    reserve[side] = s.inventory[side].map((_, index) =>
      index === slot ? s.charm[side] : (reserve[side][index] ?? null),
    )
  }
  s.charm = [0, 0]
  s.charmSlot = [null, null]
  s.queue = []
  s.rolling = null
  s.dice = []
  record(s, 'round', null, s.round)
}

const gradesByScore = ['unrevealed', 'contested', 'cracked', 'refined', 'flawless', 'mythic'] as const

export function gemGrade([first, second]: Pair<number>): Pick<
  Gem,
  'winner' | 'tied' | 'purity' | 'score' | 'grade'
> {
  const winner = first === second ? null : first > second ? 0 : 1
  const tied = first === second && first > 0
  const purity = tied ? 0.5 : Math.max(first, second) / 10
  const score =
    winner === null ? (tied ? 2 : 1) : purity >= 0.9 ? 5 : purity >= 0.7 ? 4 : purity >= 0.6 ? 3 : 2
  return { winner, tied, purity, score, grade: gradesByScore[score] }
}

export function gemDamage(gem: Pick<Gem, 'grade' | 'purity' | 'tied'>): number {
  return gem.tied ? 4 : Math.round(gem.purity * 18 * gradeWeight[gem.grade])
}

export function gemHealing(gem: Pick<Gem, 'grade' | 'purity' | 'tied'>): number {
  return gem.tied ? 0 : Math.round(gem.purity * 12 * gradeWeight[gem.grade])
}

function grant(s: State, gem: Gem, side: Side, rng: () => number) {
  const slot = s.trays[side].length
  if (gem.reward === 'grant-generic') s.trays[side].push('generic')
  if (gem.reward === 'grant-random') s.trays[side].push(pick(elemental, rng))
  if (gem.reward === 'grant-counter') {
    const rival = opponent(side)
    const eligible = s.trays[rival].filter(
      (element, slot) => element !== 'generic' && !s.spent[rival].includes(slot),
    )
    const target = eligible.length ? pick(eligible, rng) : undefined
    s.trays[side].push(elemental.find((element) => target && beats(element, target)) ?? pick(elemental, rng))
  }
  if (s.trays[side].length > slot) record(s, 'grant', side, slot)
}

function resolveGem(s: State, rng: () => number) {
  const gem = s.gems[s.segment]
  Object.assign(gem, gemGrade(gem.control))
  record(s, 'segment', gem.winner, s.segment)
  if (gem.tied) {
    gem.damage = gemDamage(gem)
    hurt(s, 0, gem.damage)
    hurt(s, 1, gem.damage)
    resolveKnockouts(s)
  } else if (gem.winner !== null) {
    const side = gem.winner
    const amount = gemDamage(gem)
    if (gem.reward === 'wager') {
      const target = 6 + Math.floor(rng() * 11)
      const prize = pick(items, rng)
      s.wager = { owner: side, turn: side, target, prize, rolls: [], phase: 'offer', bank: 0, damage: amount }
      s.phase = 'wager'
      record(s, 'wager', side, target)
      return
    }
    const healing = gem.reward === 'heal'
    if (healing) heal(s, side, gemHealing(gem))
    const target = opponent(side)
    gem.damage = hurt(s, target, amount)
    grant(s, gem, side, rng)
    resolveKnockouts(s, healing ? target : undefined)
  }
  nextGem(s, rng)
}

function finishWager(s: State, result: 'cash-out' | 'stolen' | 'failed' | 'paid', rng: () => number) {
  const wager = s.wager!
  const owner = wager.owner
  if (result === 'cash-out') {
    s.gems[s.segment].damage = hurt(s, opponent(owner), wager.damage)
    record(s, 'pass', owner)
  } else if (result === 'paid' || result === 'stolen') {
    const recipient = result === 'stolen' ? opponent(owner) : owner
    if (result === 'stolen') record(s, 'stolen', recipient)
    else s.gems[s.segment].damage = hurt(s, opponent(owner), wager.damage)
    if (s.inventory[recipient].length < 2) {
      s.inventory[recipient].push(wager.prize)
      record(s, 'prize', recipient, undefined, wager.prize)
    }
  }
  s.wager = null
  s.phase = 'play'
  resolveKnockouts(s)
  nextGem(s, rng)
}

function wagerAction(s: State, side: Side, action: Action, rng: () => number): boolean {
  const wager = s.wager!
  if (side !== wager.turn) return false
  if (wager.phase === 'offer') {
    if (action.type === 'cash-out') finishWager(s, 'cash-out', rng)
    else if (action.type === 'wager') wager.phase = 'winner-turn'
    else return false
    return true
  }
  const total = wager.rolls.reduce((sum, value) => sum + value, 0)
  const winnerTurn = wager.phase === 'winner-turn'
  if (action.type === 'hold' && winnerTurn && total > 0) {
    openSteal(total)
    return true
  }
  if (action.type !== 'roll') return false
  const value = roll(rng)
  wager.rolls.push(value)
  record(s, 'roll', side, value)
  const sum = total + value
  const last = wager.rolls.length === 3
  if (winnerTurn) {
    if (sum > wager.target) {
      record(s, 'bust', side, sum)
      openSteal(0)
    } else if (sum === wager.target) finishWager(s, 'paid', rng)
    else if (last) openSteal(sum)
  } else if (sum > wager.target) finishWager(s, 'failed', rng)
  else if (wager.bank === 0 ? sum === wager.target : sum > wager.bank) finishWager(s, 'stolen', rng)
  else if (last) finishWager(s, 'failed', rng)
  return true

  function openSteal(bank: number) {
    const game = s.wager!
    game.bank = bank
    game.ownerRolls = game.rolls
    game.rolls = []
    game.phase = 'steal-turn'
    game.turn = opponent(side)
  }
}

function startRoll(s: State) {
  if (s.rolling || !s.queue.length) return
  const entry = s.queue.shift()!
  const duration = s.elapsed < 1000 && s.dice.length === 0 ? openingRollDuration : standardRollDuration
  s.rolling = { ...entry, rolled: null, remain: duration, duration }
}

export function queueFull(s: Pick<State, 'queue' | 'rolling'>): boolean {
  const preparing = s.rolling?.rolled === null
  return s.queue.length + (preparing ? 1 : 0) >= pendingQueueLimit
}

function enqueue(s: State, entry: QueueEntry) {
  s.queue.push(entry)
  startRoll(s)
}

function revealRoll(s: State, rng: () => number) {
  const active = s.rolling!
  if (active.element === 'void') {
    active.rolled = 6
  } else {
    const value = roll(rng)
    const side = active.side
    const slot = s.charmSlot[side]
    active.rolled = slot === null ? value : Math.max(value, 3)
    if (slot !== null && --s.charm[side] === 0) consumeItem(s, side, slot)
  }
}

export function counterTarget(s: Pick<State, 'dice'>, side: Side, element: Element): Die | undefined {
  for (let index = s.dice.length - 1; index >= 0; index--) {
    const die = s.dice[index]
    if (die.side === side && die.element === element) continue
    return die.side !== side && beats(element, die.element) ? die : undefined
  }
}

function strike(s: State, attacker: Die, target: Die): void {
  if (
    attacker.value === 0 ||
    target.value === 0 ||
    attacker.side === target.side ||
    !beats(attacker.element, target.element) ||
    target.damagedBy?.includes(attacker.id)
  )
    return
  target.damagedBy ??= []
  target.damagedBy.push(attacker.id)
  target.value--
  record(s, 'counter', attacker.side, target.value)
  // Keep the actual pair for the table, even when the last pip removes a die.
  s.events.at(-1)!.contact = {
    source: attacker.id, target: target.id, from: attacker.element, to: target.element,
  }
}

// Resolve the new contact first. A die it knocks out cannot hit across an
// older boundary, and removed dice open new boundaries on a later landing.
function contact(s: State, incoming: Die, target?: Die) {
  const neighbor = s.dice.at(-2)
  if (target) strike(s, incoming, target)
  if (neighbor) strike(s, neighbor, incoming)
  for (let index = 1; index < s.dice.length; index++) {
    const left = s.dice[index - 1]
    const right = s.dice[index]
    strike(s, left, right)
    strike(s, right, left)
  }
  s.dice = s.dice.filter((die) => die.value > 0)
}

// Both actual and hypothetical landings use exactly the same contact order.
function placeDie(s: State, active: QueueEntry, value: number) {
  if (active.element === 'void') {
    record(s, 'item', active.side, s.dice.length, 'void')
    s.dice = []
  } else if (s.dice.length < boardLimit) {
    const id = record(s, 'throw', active.side, value)
    const die: Die = {
      id,
      side: active.side,
      slot: active.slot,
      element: active.element,
      rolled: value,
      value,
      expires: s.elapsed + segmentDuration,
    }
    const target = counterTarget(s, die.side, die.element)
    s.dice.push(die)
    contact(s, die, target)
  }
}

function landRoll(s: State) {
  const active = s.rolling!
  s.rolling = null
  const { side, itemSlot } = active
  if (itemSlot === undefined || s.inventory[side][itemSlot] === 'void') {
    if (itemSlot !== undefined) consumeItem(s, side, itemSlot)
    placeDie(s, active, active.rolled!)
  }
  startRoll(s)
}

/** A disposable contact calculation. No roll, control sample, inventory or event
 * is committed. A previous simulated landing may supply the next dice array. */
export function projectLanding(s: State, dice: Die[], at: number, entry: QueueEntry, value: number): Die[] {
  const preview: State = {
    ...s,
    elapsed: at,
    dice: dice.filter(d => d.expires > at).map(d => ({ ...d, damagedBy: d.damagedBy?.slice() })),
    events: [],
  }
  // Real event IDs are positive. Negative IDs separate hypothetical contacts.
  const id = -1 - Math.floor(at)
  preview.events.push({id: id - 1, side: null, kind: 'throw'})
  placeDie(preview, entry, value)
  return preview.dice
}

function timerStep(s: State, remaining: number): number {
  const active = s.rolling
  const nextSecond = (Math.floor(s.elapsed / 1000) + 1) * 1000
  let step = Math.min(remaining, nextSecond - s.elapsed)
  if (active) {
    const animation = flightDuration(active.duration)
    const rollBoundary = active.rolled === null ? active.remain - animation : active.remain
    step = Math.min(step, rollBoundary)
  }
  for (const die of s.dice) step = Math.min(step, die.expires - s.elapsed)
  return step
}

export function advance(s: State, ms: number, rng = Math.random): void {
  if (!Number.isFinite(ms)) return
  while (ms > 0 && s.phase === 'play') {
    const step = timerStep(s, ms)
    if (step < 0) return
    const previous = s.elapsed
    s.elapsed += step
    ms -= step
    if (s.rolling) s.rolling.remain -= step
    const sample = s.elapsed > previous && s.elapsed % 1000 === 0
    if (sample) {
      const [first, second] = scores(s)
      if (first !== second) s.gems[s.segment].control[first > second ? 0 : 1]++
    }
    if (s.dice.some((die) => die.expires <= s.elapsed)) {
      s.dice = s.dice.filter((die) => die.expires > s.elapsed)
    }
    if (sample && s.elapsed % segmentDuration === 0) resolveGem(s, rng)
    if (s.phase !== 'play') return
    const active = s.rolling
    if (active) {
      const animation = flightDuration(active.duration)
      if (active.rolled === null && active.remain <= animation) revealRoll(s, rng)
      if (active.remain === 0) landRoll(s)
    }
  }
}

export function potionHealing(hp: number) {
  return Math.min(20, 100 - hp)
}

export function voidQueued(s: Pick<State, 'queue' | 'rolling'>, side: Side, slot: number) {
  const matches = (entry: QueueEntry) => entry.side === side && entry.itemSlot === slot
  return (s.rolling !== null && matches(s.rolling)) || s.queue.some(matches)
}

function useItem(s: State, side: Side, slot: number) {
  const item = s.inventory[side][slot]
  if (!item || item === 'feather') return false
  if (item === 'potion') {
    const amount = potionHealing(s.hp[side])
    if (amount === 0) return false
    s.hp[side] += amount
    record(s, 'item', side, amount, item)
  } else if (item === 'charm') {
    if (s.charm[side] > 0) return false
    const reserve = s.charmReserve?.[side]
    s.charm[side] = reserve?.[slot] ?? 3
    if (reserve && slot < reserve.length) reserve[slot] = null
    s.charmSlot[side] = slot
    record(s, 'item', side, s.charm[side], item)
    return true
  } else {
    if (queueFull(s) || voidQueued(s, side, slot)) return false
    enqueue(s, { side, slot: -1, element: 'void', itemSlot: slot })
    return true
  }
  consumeItem(s, side, slot)
  return true
}

export function act(s: State, side: Side, action: Action, rng = Math.random): boolean {
  if (s.phase === 'wager') return wagerAction(s, side, action, rng)
  if (s.phase !== 'play') return false
  if (action.type === 'use') return useItem(s, side, action.slot)
  if (action.type !== 'throw') return false
  const { slot } = action
  const element = s.trays[side][slot]
  if (!element || s.spent[side].includes(slot) || queueFull(s)) return false
  s.spent[side].push(slot)
  enqueue(s, { side, slot, element })
  return true
}
