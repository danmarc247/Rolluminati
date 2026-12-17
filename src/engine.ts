import { defaultTray, elements } from './types'
import type { Action, Difficulty, Element, GameEvent, Gem, Pair, Reward, Side, State } from './types'

const segmentDuration = 10_000
const segmentsPerRound = 6
const wagerDuration = 8_000
const sides: Side[] = [0, 1]
const rewards: Reward[] = ['strike', 'strike', 'strike', 'heal', 'double', 'wager']
const rival = (side: Side): Side => side === 0 ? 1 : 0
const roll = (rng: () => number) => 1 + Math.floor(rng() * 6)

function event(s: State, kind: GameEvent['kind'], side: Side | null, amount?: number) {
  const id = (s.events[s.events.length - 1]?.id ?? 0) + 1
  s.events.push({ id, kind, side, ...(amount === undefined ? {} : { amount }) })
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

export function createGame(trays: Pair<Element[]>, rng = Math.random): State {
  return {
    phase: 'play', winner: null, hp: [100, 100], shields: [0, 0],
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
  const blocked = Math.min(amount, s.shields[target])
  if (blocked > 0) {
    s.shields[target] -= blocked
    event(s, 'shield', target, blocked)
  }
  const dealt = Math.min(amount - blocked, s.hp[target])
  if (dealt > 0) {
    s.hp[target] -= dealt
    event(s, 'hit', side, dealt)
    if (s.hp[target] === 0) {
      s.winner = side
      s.phase = 'over'
      event(s, 'over', side)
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
      const target = 11 + Math.floor(rng() * 4)
      const prize = rng() < 0.5 ? 'damage' : 'shield'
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
  } else if (amount > 0) {
    s.shields[wager.turn] += amount
    event(s, 'shield', wager.turn, amount)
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

export function act(s: State, side: Side, action: Action, rng = Math.random): boolean {
  if (s.phase === 'play' && action.type === 'throw') {
    const { slot } = action
    const element = s.trays[side][slot]
    if (!element || s.dice.some(die => die.side === side && die.slot === slot)) return false
    const value = roll(rng)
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
  if (wager.rolls.reduce((sum, value) => sum + value, 0) > wager.target) {
    event(s, 'bust', side)
    if (wager.turn === wager.owner) {
      wager.turn = rival(side)
      wager.rolls = []
      wager.left = wager.limit
    } else {
      finishWager(s, rng)
    }
  }
  return true
}

const cpuSettings = {
  easy: { delay: 2200, variation: 850, holdWithin: 3 },
  normal: { delay: 1550, variation: 550, holdWithin: 4 },
  hard: { delay: 950, variation: 350, holdWithin: 5 },
}

export function createCpu(difficulty: Difficulty, rng = Math.random): (s: State, ms: number) => void {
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
    if (slots.length === 0) return
    const [playerScore, cpuScore] = scores(s)
    const enemy = latestOpposingDie(s, 1)
    const counter = enemy && enemy.value > 0 && slots.find(slot => beats(s.trays[1][slot], enemy.element))
    const preferCounter = difficulty !== 'easy' && typeof counter === 'number'
    if (difficulty !== 'easy' && cpuScore >= playerScore + 5 && !preferCounter) return
    const slot = preferCounter ? counter : slots[Math.floor(rng() * slots.length)]
    act(s, 1, { type: 'throw', slot }, rng)
  }
}
