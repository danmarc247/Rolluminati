import { act, beats, counterTarget, queueFull, scores } from './engine.ts'
import { boardLimit, segmentDuration, standardRollDuration } from './types.ts'
import type { Difficulty, Element, State, Wager } from './types.ts'

const settings = {
  easy: { delay: 950, variation: 650, cushion: 0 },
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
          : wager.target < 8 || wager.target > 13 || s.gems[s.segment].purity < 0.7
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

function chooseSlot(s: State, slots: number[], difficulty: 'easy' | 'hard', rng: () => number): number {
  if (difficulty === 'easy') return slots[Math.floor(rng() * slots.length)]
  const incoming = s.queue.at(-1) ?? s.rolling
  const front = incoming ?? s.dice.at(-1)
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

function normalCpu(rng: () => number) {
  let sinceThrow = Infinity
  let sincePlayer = Infinity
  let playerThrows = 0
  let round = 0
  let wagerTime = 0
  let wagerStep = ''
  return (s: State, ms: number, countdownMs?: number) => {
    if (s.phase === 'wager') {
      const wager = s.wager
      if (wager?.turn !== 1) {
        wagerStep = ''
        return
      }
      const step = wager.phase + wager.rolls.length
      if (step !== wagerStep) wagerTime = 0
      wagerStep = step
      wagerTime += ms
      if (wagerTime >= (wager.phase === 'offer' ? 3000 : 800)) playWager(s, 'normal', rng)
      return
    }
    if (s.phase !== 'play') return
    wagerStep = ''
    if (s.round !== round) {
      round = s.round
      playerThrows = 0
      sincePlayer = sinceThrow = Infinity
    }
    sinceThrow += ms
    sincePlayer = s.spent[0].length > playerThrows ? 0 : sincePlayer + ms
    playerThrows = s.spent[0].length

    const gem = s.gems[s.segment]
    const slots = available(s, 1)
    const playerSlots = available(s, 0)
    const [player, cpu] = scores(s)
    const opponentDice = s.dice.filter((die) => die.side === 0)
    const opponentFront = opponentDice.at(-1)
    const cpuFront = s.dice.findLast((die) => die.side === 1)
    const enemyExpiring = opponentDice.reduce(
      (total, die) => total + (die.expires <= s.elapsed + 2000 ? die.value : 0), 0,
    )
    const expiring = s.dice.some((die) => die.expires <= s.elapsed + 2000)
    const important = gem.reward === 'damage' || gem.reward === 'heal' || gem.reward === 'grant-counter'
    const danger = gem.reward === 'damage' && s.hp[1] <= 18
    const comeback = gem.reward === 'heal' && s.hp[1] < s.hp[0]
    const offset = s.elapsed % segmentDuration
    const remaining = segmentDuration - offset
    const ownPending = s.rolling?.side === 1 || s.queue.some((entry) => entry.side === 1)
    const hasFuture = s.segment < s.gems.length - 1
    const transition = hasFuture && remaining <= 2000 && expiring
    const protectedValue = marginAt(s, 2000)
    const cooldown = countdownMs !== undefined
      ? (sincePlayer < 1200 ? 200 : 550)
      : danger ? 200 : transition ? 300 : important ? (sincePlayer < 1200 ? 300 : 500) : 700

    const inventory = s.inventory[1]
    const potion = inventory.indexOf('potion')
    if (potion >= 0 && gem.reward !== 'heal' && s.hp[1] <= 50 && rng() > 0.2) {
      if (act(s, 1, { type: 'use', slot: potion })) return
    }
    if (ownPending || queueFull(s) || sinceThrow < cooldown) return
    const voidSlot = inventory.indexOf('void')
    if (
      voidSlot >= 0 && opponentDice.length >= 2 && player >= 10 &&
      (s.dice.length - opponentDice.length <= 2 || important) &&
      !(gem.reward === 'heal' && cpu > player) &&
      act(s, 1, { type: 'use', slot: voidSlot }, rng)
    ) {
      sinceThrow = 0
      return
    }
    if (!slots.length) return
    if (countdownMs !== undefined && countdownMs > 1000 && !playerThrows) return
    if (s.dice.length === boardLimit && !expiring) return
    const tray = s.trays[1]
    const generic = slots.find((slot) => tray[slot] === 'generic')
    if (countdownMs !== undefined && generic === undefined) return

    // Let soon-to-expire enemy pips go, and don't spend a second die under
    // a lead that should survive until the next arrival. An empty zone can
    // still be probed unless the next gem needs the last spare die.
    if (!danger && !comeback) {
      if (s.spent[1].length && !playerThrows) return
      if (!playerThrows && generic === undefined && s.elapsed < 1700) return
      if (cpu > 0 && protectedValue > 0 && !(transition && playerSlots.length)) return
      // When the rival has burned through their supply, keep the last
      // few dice for separate gems instead of piling onto one board.
      if (hasFuture && playerSlots.length <= slots.length + 1 && slots.length <= 3 &&
        sinceThrow < 7800 && (cpu >= player || !important || gem.control[0] - gem.control[1] > Math.ceil(remaining / 1000)))
        return
      if (enemyExpiring >= Math.max(3, player - enemyExpiring) && remaining > 1000 && sinceThrow < 8500) return
      if (!important && player > cpu && player - enemyExpiring >= 6 &&
        slots.length <= playerSlots.length && remaining > 3000 && sinceThrow < 8500) return
      if (!s.rolling && !s.queue.length && cpu === 0 && player === 0 &&
        !important && hasFuture && remaining > 2500 && slots.length <= 1 && sinceThrow < 8500) return
    }
    if (!hasFuture && remaining <= (s.rolling?.remain ?? 0) + standardRollDuration) return

    const charm = inventory.indexOf('charm')
    if (charm >= 0 && s.charm[1] === 0 && (
      (important && cpu <= player && (offset >= 1000 || countdownMs !== undefined)) ||
      (!important && cpu === 0 && opponentFront && opponentFront.value <= 2)
    ) && act(s, 1, { type: 'use', slot: charm }, rng)) return

    const counter = slots.find((slot) => counterTarget(s, 1, tray[slot]))
    const threatened = cpuFront && playerSlots.some((slot) => beats(s.trays[0][slot], cpuFront.element))
    const extension = cpuFront && slots.find((slot) => tray[slot] === cpuFront.element)
    const safe = slots.filter((slot) => !opponentFront || !beats(opponentFront.element, tray[slot]))
    const candidates = safe.length ? safe : slots
    const slot = counter ?? (threatened ? generic : undefined) ?? extension ?? generic ??
      candidates[Math.floor(rng() * candidates.length)]
    if (act(s, 1, { type: 'throw', slot }, rng)) sinceThrow = 0
  }
}

export function createCpu(difficulty: Difficulty, rng = Math.random): (s: State, ms: number, countdownMs?: number) => void {
  if (difficulty === 'normal') return normalCpu(rng)
  const setting = settings[difficulty]
  let cooldown = setting.delay
  let wagerCooldown = 450
  return (s, ms, countdownMs) => {
    if (countdownMs !== undefined) return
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
    if (hard) {
      const queuedOwn = Number(s.rolling?.side === 1) + s.queue.filter((entry) => entry.side === 1).length
      if (control < -samples && remaining > pendingTime + 650) return
      if (s.segment === 5 && remaining <= pendingTime) return
      const secured = control > samples
      const cushion = playerExhausted || secured ? 1 : setting.cushion
      const longEnough = marginAt(s, Math.min(remaining, pendingTime + 1000)) >= cushion
      if (forecast >= cushion && longEnough) return
      if (queuedOwn >= 1 && (remaining > 4000 || forecast >= 0)) return
      if (queuedOwn >= 2) return
      if (slots.length <= 2 && forecast > 0 && remaining > pendingTime + 1800) return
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
