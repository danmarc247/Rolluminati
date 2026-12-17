import { act, beats, counterTarget, queueFull, scores } from './engine.ts'
import { boardLimit, segmentDuration, standardRollDuration } from './types.ts'
import type { Difficulty, Element, State, Wager } from './types.ts'

const settings = {
  easy: { delay: 950, variation: 650, cushion: 0 },
  normal: { delay: 1120, variation: 470, cushion: 2 },
  hard: { delay: 220, variation: 130, cushion: 4 },
}

function available(s: State, side: 0 | 1): number[] {
  return s.trays[side].map((_, slot) => slot).filter((slot) => !s.spent[side].includes(slot))
}

function sum(rolls: number[]) {
  return rolls.reduce((total, value) => total + value, 0)
}

function stealChance(target: number, bank: number, total = 0, rolls = 0): number {
  if (total > target) return 0
  if (total > bank) return 1
  if (rolls === 3) return 0
  let chance = 0
  for (let die = 1; die <= 6; die++) chance += stealChance(target, bank, total + die, rolls + 1) / 6
  return chance
}

function wagerValue(wager: Wager, payout: number, bust: number, total: number, count: number): number {
  if (total > wager.target) return bust
  if (total === wager.target) return payout
  const hold = total > 0 ? payout * (1 - stealChance(wager.target, total)) : -Infinity
  if (count === 3) return hold
  return Math.max(hold, wagerRollValue(wager, payout, bust, total, count))
}

function wagerRollValue(wager: Wager, payout: number, bust: number, total: number, count: number): number {
  let expected = 0
  for (let die = 1; die <= 6; die++) {
    expected += wagerValue(wager, payout, bust, total + die, count + 1) / 6
  }
  return expected
}

function playWager(s: State, difficulty: Difficulty, rng: () => number) {
  const wager = s.wager!
  const total = sum(wager.rolls)
  const payout = Math.min(s.hp[0], wager.damage) + (s.inventory[1].length < 2 ? 5 : 0)
  const knockout = wager.damage >= s.hp[0] && !s.inventory[0].includes('feather')
  const bust = s.hp[1] <= 6 && !s.inventory[1].includes('feather') ? -95 : -6
  const value = knockout ? 55 : payout
  if (wager.phase === 'offer') {
    const safe =
      difficulty === 'hard'
        ? wagerValue(wager, value, bust, 0, 0) <= 0
        : difficulty === 'easy'
          ? wager.target < 8 || wager.target > 13
          : (wager.target < 8 || wager.target > 13) && s.gems[s.segment].purity < 0.7
    act(s, 1, { type: safe ? 'cash-out' : 'wager' }, rng)
    return
  }
  if (wager.phase === 'steal-turn' || total === 0) {
    act(s, 1, { type: 'roll' }, rng)
    return
  }
  const bank = value * (1 - stealChance(wager.target, total))
  const hold =
    difficulty === 'hard'
      ? bank >= wagerRollValue(wager, value, bust, total, wager.rolls.length)
      : wager.target - total <= (difficulty === 'easy' ? 3 : 2)
  act(s, 1, { type: hold ? 'hold' : 'roll' }, rng)
}

function marginAt(s: State, after: number) {
  let margin = 0
  for (const die of s.dice) {
    if (die.expires > s.elapsed + after) margin += die.side === 1 ? die.value : -die.value
  }
  let landing = s.rolling?.remain ?? 0
  if (s.rolling && landing <= after) {
    if (s.rolling.element === 'void') margin = 0
    else margin += s.rolling.side === 1 ? 3.5 : -3.5
  }
  for (const entry of s.queue) {
    landing += standardRollDuration
    if (landing > after) break
    if (entry.element === 'void') margin = 0
    else margin += entry.side === 1 ? 3.5 : -3.5
  }
  return margin
}

function chooseSlot(s: State, slots: number[], difficulty: Difficulty, rng: () => number): number {
  if (difficulty === 'easy') return slots[Math.floor(rng() * slots.length)]
  const incoming = s.queue.at(-1) ?? s.rolling
  const front = incoming ?? s.dice.at(-1)
  if (difficulty === 'normal') {
    const counter = slots.find((slot) => counterTarget(s, 1, s.trays[1][slot]))
    return counter ?? slots[Math.floor(rng() * slots.length)]
  }
  const opposition = available(s, 0).map((slot) => s.trays[0][slot])
  const isCounter = (element: Element) =>
    incoming
      ? incoming.element !== 'void' && incoming.side === 0 && beats(element, incoming.element)
      : !!counterTarget(s, 1, element)
  let best = slots[0]
  let bestValue = -Infinity
  for (const slot of slots) {
    const element = s.trays[1][slot]
    const counters = Number(isCounter(element)) * 6
    const endangered = front && front.element !== 'void' && front.side === 0 && beats(front.element, element)
    const retaliation = opposition.filter((enemy) => beats(enemy, element)).length
    const diversity = slots.filter((other) => s.trays[1][other] === element).length
    const value = counters - (endangered ? 4 : 0) - retaliation * 0.4 + diversity * 0.23
    if (value > bestValue) {
      bestValue = value
      best = slot
    }
  }
  return best
}

export function createCpu(difficulty: Difficulty, rng = Math.random): (s: State, ms: number) => void {
  const setting = settings[difficulty]
  let cooldown = setting.delay
  let wagerCooldown = 450
  return (s, ms) => {
    if (s.phase === 'wager') {
      if (s.wager?.turn !== 1) return
      wagerCooldown -= ms
      if (wagerCooldown > 0) return
      wagerCooldown = difficulty === 'hard' ? 480 : 690
      playWager(s, difficulty, rng)
      return
    }
    if (s.phase !== 'play') return
    wagerCooldown = 450
    cooldown -= ms
    if (cooldown > 0) return
    cooldown = setting.delay + rng() * setting.variation

    const inventory = s.inventory[1]
    const potion = inventory.indexOf('potion')
    if (potion >= 0 && s.hp[1] <= 80 && act(s, 1, { type: 'use', slot: potion })) return
    if (queueFull(s)) return

    const [player, cpu] = scores(s)
    const slots = available(s, 1)
    const response = available(s, 0).length
    const pendingTime = (s.rolling?.remain ?? 0) + (s.queue.length + 1) * standardRollDuration
    const end = (s.segment + 1) * segmentDuration
    const remaining = end - s.elapsed
    const gem = s.gems[s.segment]
    const control = gem.control[1] - gem.control[0]
    const samples = Math.floor(end / 1000) - Math.floor(s.elapsed / 1000)
    const forecast = marginAt(s, pendingTime)
    const [playerExhausted, cpuExhausted] = [response === 0, slots.length === 0]
    const voidSlot = inventory.indexOf('void')
    if (
      voidSlot >= 0 &&
      player >= cpu + 6 &&
      forecast <= -5 &&
      (control < samples || cpuExhausted) &&
      !s.queue.some((entry) => entry.element === 'void') &&
      act(s, 1, { type: 'use', slot: voidSlot })
    )
      return
    if (
      cpuExhausted ||
      (s.dice.length === boardLimit && s.dice.every((die) => die.expires > s.elapsed + pendingTime))
    )
      return

    const hard = difficulty === 'hard'
    if (difficulty !== 'easy') {
      const queuedOwn = Number(s.rolling?.side === 1) + s.queue.filter((entry) => entry.side === 1).length
      if (control < -samples && remaining > pendingTime + 650) return
      if (s.segment === 5 && remaining <= pendingTime) return
      const secured = control > samples
      const cushion = playerExhausted || secured ? 1 : setting.cushion
      const longEnough = marginAt(s, Math.min(remaining, pendingTime + 1000)) >= cushion
      if (forecast >= cushion && longEnough) return
      if (queuedOwn >= 1 && hard && (remaining > 4000 || forecast >= 0)) return
      if (queuedOwn >= 2) return
      if (hard && slots.length <= 2 && forecast > 0 && remaining > pendingTime + 1800) return
    }

    const charm = inventory.indexOf('charm')
    if (
      charm >= 0 &&
      s.charm[1] === 0 &&
      slots.length > 1 &&
      act(s, 1, { type: 'use', slot: charm }) &&
      !hard
    )
      return
    act(s, 1, { type: 'throw', slot: chooseSlot(s, slots, difficulty, rng) }, rng)
  }
}
