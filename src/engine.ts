import { defaultTray, elements, items } from './types.ts'
import type { Action, Difficulty, Die, Element, GameEvent, Gem, Item, Pair, Reward, Side, State } from './types.ts'

const segmentDuration = 10_000
const segmentsPerRound = 6
const wagerDuration = 8_000
const sides: Side[] = [0, 1]
const rewards: Reward[] = ['strike', 'strike', 'strike', 'heal', 'double', 'wager']
const rival = (side: Side): Side => side === 0 ? 1 : 0
const roll = (rng: () => number) => 1 + Math.floor(rng() * 6)

function event(s: State, kind: GameEvent['kind'], side: Side | null, amount?: number, item?: Item) {
  const id = (s.events[s.events.length - 1]?.id ?? 0) + 1
  s.events.push({ id, kind, side, ...(amount === undefined ? {} : { amount }), ...(item === undefined ? {} : { item }) })
  if (s.events.length > 16) s.events.shift()
  return id
}

function newGems(rng: () => number): Gem[] {
  return Array.from({ length: segmentsPerRound }, () => ({
    reward: rewards[Math.floor(rng() * rewards.length)],
    control: [0, 0],
    winner: null,
    damage: 0,
  }))
}

export function createGame(trays: Pair<Element[]>, rng = Math.random, startingItems: Pair<Item[]> = [[], []]): State {
  return {
    phase: 'play', winner: null, hp: [100, 100], inventory: [startingItems[0].slice(0, 2), startingItems[1].slice(0, 2)], charm: [0, 0],
    trays: sides.map(side => defaultTray.map((fallback, slot) => trays[side][slot] ?? fallback)) as Pair<Element[]>,
    dice: [], round: 1, segment: 0, elapsed: 0, gems: newGems(rng), wager: null, events: [],
  }
}

export function beats(element: Element, target: Element): boolean {
  return elements[(elements.indexOf(element) + 1) % elements.length] === target
}

export function scores(s: State): Pair<number> {
  const total: Pair<number> = [0, 0]
  for (const die of s.dice) total[die.side] += die.value
  return total
}

function damage(s: State, side: Side, amount: number): number {
  const target = rival(side)
  const dealt = Math.min(amount, s.hp[target])
  if (dealt > 0) {
    s.hp[target] -= dealt
    event(s, 'hit', side, dealt)
    if (s.hp[target] === 0) {
      const feather = s.inventory[target].indexOf('feather')
      if (feather !== -1) {
        s.inventory[target].splice(feather, 1)
        s.hp[target] = 10
        event(s, 'item', target, 10, 'feather')
      } else {
        s.winner = side
        s.phase = 'over'
        event(s, 'over', side)
      }
    }
  }
  return dealt
}

function continuePlay(s: State, rng: () => number) {
  if (s.phase !== 'play') return
  s.segment++
  if (s.segment < segmentsPerRound) return
  for (const die of s.dice) die.expires -= s.elapsed
  s.round++
  s.segment = 0
  s.elapsed = 0
  s.gems = newGems(rng)
  event(s, 'round', null, s.round)
}

function resolveGem(s: State, rng: () => number) {
  const gem = s.gems[s.segment]
  const [first, second] = gem.control
  gem.winner = first === second ? null : first > second ? 0 : 1
  event(s, 'segment', gem.winner, s.segment)
  if (gem.winner !== null) {
    const owner = gem.winner
    const base = Math.round(14 * gem.control[owner] / segmentDuration)
    gem.damage = damage(s, owner, gem.reward === 'double' ? base * 2 : base)
    if (s.phase === 'over') return
    if (gem.reward === 'heal') {
      const healed = Math.min(100 - s.hp[owner], base)
      s.hp[owner] += healed
      event(s, 'heal', owner, healed)
    } else if (gem.reward === 'wager') {
      const target = 6 + Math.floor(rng() * 11)
      const rewardRoll = Math.floor(rng() * 8)
      const prize = rewardRoll < 4 ? 'damage' : items[rewardRoll - 4]
      s.wager = { owner, turn: owner, target, rolls: [], limit: wagerDuration, prize, left: wagerDuration }
      s.phase = 'wager'
      event(s, 'wager', owner, target)
    }
  }
  continuePlay(s, rng)
}

function finishWager(s: State, rng: () => number) {
  s.wager = null
  if (s.phase === 'over') return
  s.phase = 'play'
  continuePlay(s, rng)
}

function holdWager(s: State, rng: () => number) {
  const wager = s.wager!
  const total = wager.rolls.reduce((sum, value) => sum + value, 0)
  const amount = Math.round(22 * total / wager.target)
  if (amount > 0 && wager.prize === 'damage') {
    damage(s, wager.turn, amount)
  } else if (total > 0 && wager.prize !== 'damage' && s.inventory[wager.turn].length < 2) {
    s.inventory[wager.turn].push(wager.prize)
    event(s, 'prize', wager.turn, undefined, wager.prize)
  }
  finishWager(s, rng)
}

export function advance(s: State, ms: number, rng = Math.random): void {
  if (!Number.isFinite(ms)) return
  while (ms > 0 && s.phase !== 'over') {
    if (s.phase === 'wager') {
      const wager = s.wager!
      const step = Math.min(ms, wager.left)
      wager.left -= step
      ms -= step
      if (wager.left === 0) holdWager(s, rng)
      continue
    }
    const boundary = (s.segment + 1) * segmentDuration
    let step = Math.min(ms, boundary - s.elapsed)
    for (const die of s.dice) step = Math.min(step, die.expires - s.elapsed)
    const [first, second] = scores(s)
    if (first !== second) s.gems[s.segment].control[first > second ? 0 : 1] += step
    s.elapsed += step
    ms -= step
    s.dice = s.dice.filter(die => die.expires > s.elapsed)
    if (s.elapsed === boundary) resolveGem(s, rng)
  }
}

function latestOpposingDie(s: State, side: Side) {
  for (let index = s.dice.length - 1; index >= 0; index--) {
    const die = s.dice[index]
    if (die.side !== side) return die
  }
  return undefined
}

function throwValue(s: State, side: Side, rng: () => number) {
  const value = roll(rng)
  if (s.charm[side] <= 0) return value
  s.charm[side]--
  return Math.max(value, 3)
}

function useItem(s: State, side: Side, slot: number) {
  const item = s.inventory[side][slot]
  if (!item || item === 'feather') return false
  let amount
  if (item === 'potion') {
    amount = Math.min(20, 100 - s.hp[side])
    if (amount === 0) return false
    s.hp[side] += amount
  } else if (item === 'charm') {
    if (s.charm[side] > 0) return false
    amount = 3
    s.charm[side] = amount
  } else {
    amount = s.dice.length
    if (amount === 0) return false
    s.dice = []
  }
  s.inventory[side].splice(slot, 1)
  event(s, 'item', side, amount, item)
  return true
}

export function act(s: State, side: Side, action: Action, rng = Math.random): boolean {
  if (s.phase === 'play' && action.type === 'use') return useItem(s, side, action.slot)
  if (s.phase === 'play' && action.type === 'throw') {
    const { slot } = action
    const element = s.trays[side][slot]
    if (!element || s.dice.some(die => die.side === side && die.slot === slot)) return false
    const value = throwValue(s, side, rng)
    const id = event(s, 'throw', side, value)
    const target = latestOpposingDie(s, side)
    s.dice.push({ id, side, slot, element, rolled: value, value, expires: s.elapsed + segmentDuration })
    if (target && target.value > 0 && beats(element, target.element)) {
      target.value--
      event(s, 'counter', side, target.value)
    }
    return true
  }
  const wager = s.wager
  if (s.phase !== 'wager' || !wager || wager.turn !== side) return false
  if (action.type === 'hold' && wager.rolls.length > 0) {
    holdWager(s, rng)
    return true
  }
  if (action.type !== 'roll') return false
  const value = roll(rng)
  wager.rolls.push(value)
  event(s, 'roll', side, value)
  const total = wager.rolls.reduce((sum, value) => sum + value, 0)
  if (total > wager.target) {
    event(s, 'bust', side)
    if (wager.turn === wager.owner) {
      wager.turn = rival(side)
      wager.rolls = []
      wager.left = wager.limit
    } else {
      finishWager(s, rng)
    }
  } else if (wager.rolls.length === 3 || total === wager.target) {
    holdWager(s, rng)
  }
  return true
}

function expectedWagerDamage(s: State, side: Side, total: number, rolls: number, bust: number): number {
  const wager = s.wager!
  if (total > wager.target) return bust
  const damage = Math.round(22 * total / wager.target)
  const remainingHp = s.hp[rival(side)]
  const revives = s.inventory[rival(side)].includes('feather')
  // An immediate knockout matters more than a few extra pips of damage.
  const bank = damage >= remainingHp && !revives ? 100 : Math.min(damage, remainingHp)
  if (rolls === 3 || total === wager.target || bank === 100) return bank
  let rollValue = 0
  for (let die = 1; die <= 6; die++) {
    rollValue += expectedWagerDamage(s, side, total + die, rolls + 1, bust) / 6
  }
  return Math.max(bank, rollValue)
}

function hardWager(s: State, rng: () => number) {
  const wager = s.wager!
  if (!wager.rolls.length) return act(s, 1, { type: 'roll' }, rng)
  if (wager.prize !== 'damage') return act(s, 1, { type: 'hold' }, rng)

  const total = wager.rolls.reduce((sum, roll) => sum + roll, 0)
  const damage = Math.round(22 * total / wager.target)
  const knockout = damage >= s.hp[0] && !s.inventory[0].includes('feather')
  let gamble = 0
  if (!knockout && wager.left > 300) {
    // At most six fair outcomes for the next throw. The opponent's steal
    // starts from zero and uses the same legal bank-or-roll choices.
    const loss = wager.owner === 1 ? -expectedWagerDamage(s, 0, 0, 0, 0) : 0
    for (let die = 1; die <= 6; die++) {
      gamble += expectedWagerDamage(s, 1, total + die, wager.rolls.length + 1, loss) / 6
    }
  }
  return act(s, 1, { type: gamble > Math.min(damage, s.hp[0]) ? 'roll' : 'hold' }, rng)
}

function hardThrowSlot(s: State, ready: number[], enemy: Die | undefined): number {
  const counts = s.trays[1].map(element => ready.filter(slot => s.trays[1][slot] === element).length)
  const playerReady = s.trays[0].filter((_, slot) => !s.dice.some(die =>
    die.side === 0 && die.slot === slot && die.expires > s.elapsed + 1000))
  let bestSlot = ready[0]
  let bestValue = -Infinity
  for (const slot of ready) {
    const element = s.trays[1][slot]
    const counters = enemy && enemy.value > 0 && beats(element, enemy.element)
    const retaliation = playerReady.filter(playerElement => beats(playerElement, element)).length
    // Keep an uncommon element in reserve unless it counters now. Put a
    // harder-to-counter element at the front when the target is otherwise equal.
    const value = (counters ? 8 : 0) + counts[slot] * .18 - retaliation * .47
    if (value > bestValue) {
      bestSlot = slot
      bestValue = value
    }
  }
  return bestSlot
}

function hardCpu(rng: () => number): (s: State, ms: number) => void {
  let cooldown = 170
  let wagerCooldown = 250
  return (s, ms) => {
    if (s.phase === 'wager' && s.wager?.turn === 1) {
      wagerCooldown -= ms
      if (wagerCooldown <= 0 || s.wager.left <= 300) {
        wagerCooldown = 410
        hardWager(s, rng)
      }
      return
    }
    if (s.phase !== 'play') return
    wagerCooldown = 250
    cooldown -= ms
    if (cooldown > 0) return
    // Leave enough time between throws for separate deliberate inputs.
    cooldown = 170
    const [playerScore, cpuScore] = scores(s)
    const inventory = s.inventory[1]
    const potion = inventory.indexOf('potion')
    if (potion >= 0 && s.hp[1] <= 80 && act(s, 1, { type: 'use', slot: potion })) return

    const gem = s.gems[s.segment]
    const remaining = (s.segment + 1) * segmentDuration - s.elapsed
    const controlMargin = gem.control[1] - gem.control[0]
    const activeMargin = cpuScore - playerScore
    const ready = s.trays[1].map((_, slot) => slot).filter(slot => !s.dice.some(die => die.side === 1 && die.slot === slot))
    const playerReady = s.trays[0].length - s.dice.filter(die => die.side === 0 && die.expires > s.elapsed + 500).length
    let forecast = 0
    for (const die of s.dice) {
      if (die.expires > s.elapsed + Math.min(1150, remaining)) forecast += die.side === 1 ? die.value : -die.value
    }
    const closedOut = controlMargin + remaining < 0
    // Conserve early in a lost gem if the dice would be better available to
    // contest the next one. Late throws can set up its opening without yield.
    if (closedOut && activeMargin <= 0 && remaining > 1300) return

    const voidDie = inventory.indexOf('void')
    const behind = activeMargin < -7 && forecast < -5
    if (voidDie >= 0 && behind && (ready.length < 3 || playerReady < 2)
        && !closedOut && act(s, 1, { type: 'use', slot: voidDie })) return
    if (!ready.length) return

    // A one-throw cushion protects against a typical reply. Once every
    // rival slot is committed, only expiry can change the visible margin.
    const buffer = playerReady === 0 ? 1 : remaining < 900 ? 2 : 5
    if (activeMargin >= buffer && forecast >= buffer) return
    // Keep one live slot for a counter when leading and the forecast holds.
    if (ready.length === 1 && activeMargin > 1 && forecast > 0 && remaining > 950) return

    const charm = inventory.indexOf('charm')
    if (charm >= 0 && s.charm[1] === 0 && activeMargin <= 1 && act(s, 1, { type: 'use', slot: charm })) return
    const slot = hardThrowSlot(s, ready, latestOpposingDie(s, 1))
    act(s, 1, { type: 'throw', slot }, rng)
  }
}

const cpuSettings = {
  easy: { delay: 2200, variation: 850, holdWithin: 3 },
  normal: { delay: 1300, variation: 450, holdWithin: 4 },
}

export function createCpu(difficulty: Difficulty, rng = Math.random): (s: State, ms: number) => void {
  if (difficulty === 'hard') return hardCpu(rng)
  const settings = cpuSettings[difficulty]
  let cooldown = settings.delay
  let wagerCooldown = 550
  return (s, ms) => {
    if (s.phase === 'wager' && s.wager?.turn === 1) {
      wagerCooldown -= ms
      if (wagerCooldown > 0 && s.wager.left > 300) return
      wagerCooldown = 550 + rng() * 450
      const total = s.wager.rolls.reduce((sum, value) => sum + value, 0)
      const gap = s.wager.target - total
      act(s, 1, { type: total > 0 && (gap <= settings.holdWithin || s.wager.left <= 1000) ? 'hold' : 'roll' }, rng)
      return
    }
    if (s.phase !== 'play') return
    wagerCooldown = 550
    cooldown -= ms
    if (cooldown > 0) return
    cooldown = settings.delay + rng() * settings.variation
    const slots = s.trays[1].map((_, slot) => slot).filter(slot => !s.dice.some(die => die.side === 1 && die.slot === slot))
    const [playerScore, cpuScore] = scores(s)
    const cpuItems = s.inventory[1]
    const potion = cpuItems.indexOf('potion')
    if (potion !== -1 && s.hp[1] <= 75 && act(s, 1, { type: 'use', slot: potion })) return
    const voidDie = cpuItems.indexOf('void')
    if (voidDie !== -1 && playerScore >= cpuScore + 8 &&
        act(s, 1, { type: 'use', slot: voidDie })) return
    const charm = cpuItems.indexOf('charm')
    if (charm !== -1 && s.charm[1] === 0 && cpuScore <= playerScore) {
      act(s, 1, { type: 'use', slot: charm })
    }

    if (slots.length === 0) return
    const enemy = latestOpposingDie(s, 1)
    const counter = enemy && enemy.value > 0 && slots.find(slot => beats(s.trays[1][slot], enemy.element))
    const preferCounter = difficulty !== 'easy' && typeof counter === 'number'
    if (difficulty !== 'easy' && !preferCounter) {
      const stableTotal: Pair<number> = [0, 0]
      for (const die of s.dice) {
        if (die.expires > s.elapsed + cooldown) stableTotal[die.side] += die.value
      }
      if (stableTotal[1] >= stableTotal[0] + 5 ||
          (playerScore > cpuScore && stableTotal[1] > stableTotal[0])) return
    }
    const slot = preferCounter ? counter : slots[Math.floor(rng() * slots.length)]
    act(s, 1, { type: 'throw', slot }, rng)
  }
}
