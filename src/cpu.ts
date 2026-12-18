import { preferredCharm } from './charm-choice.ts'
import { stealChance, wagerRollOdds } from './steal-odds.ts'
import {
  act,
  beats,
  counterTarget,
  gemDamage,
  gemGrade,
  gemHealing,
  healGemNetDamage,
  projectLanding,
  queueFull,
  scores,
} from './engine.ts'
import {
  boardLimit,
  openingRollDuration,
  roundDuration,
  segmentDuration,
  standardRollDuration,
} from './types.ts'
import type { Die, Difficulty, Pair, State } from './types.ts'

function available(s: State, side: 0 | 1): number[] {
  return s.trays[side].map((_, slot) => slot).filter((slot) => !s.spent[side].includes(slot))
}

function sum(rolls: number[]) {
  return rolls.reduce((total, value) => total + value, 0)
}

function wagerRollValue(target: number, payout: number, stealCost: number, total: number, count: number): number {
  const odds = wagerRollOdds(target, total, count)
  return odds.paid * payout - odds.stolen * stealCost
}

// A healing gem pays before the next decision. Value the largest heal
// still possible from public samples, without assuming the CPU will win.
// Cache the eleven possible amounts rather than grading on every frame.
const healBySeconds: number[] = []
function potionWouldCrowdHeal(s: State) {
  const gem = s.gems[s.segment]
  if (gem.reward !== 'heal') return false
  const left = Math.ceil(((s.segment + 1) * segmentDuration - s.elapsed) / 1000)
  const best = gem.control[1] + left
  if (best <= gem.control[0]) return false
  const heal = healBySeconds[best] ??= gemHealing(gemGrade([0, best]))
  return s.hp[1] + 20 + heal > 100
}

function playWager(s: State, difficulty: Difficulty, rng: () => number) {
  const wager = s.wager!
  const total = sum(wager.rolls)
  const prize = { potion: 18, feather: 10, void: 9, charm: 5 }[wager.prize]
  const guaranteed = Math.min(s.hp[0], wager.damage)
  const payout = guaranteed + (s.inventory[1].length < 2 ? prize : 0)
  const knockout = wager.damage >= s.hp[0] && !s.inventory[0].includes('feather')
  const stealCost = s.inventory[0].length < 2 ? prize : 0
  const value = knockout ? 55 : payout
  if (wager.phase === 'offer') {
    const outsideCasualRange = wager.target < 8 || wager.target > 13
    const safe =
      knockout ||
      s.inventory[1].length >= 2 ||
      (difficulty === 'hard'
        ? wagerRollValue(wager.target, value, stealCost, 0, 0) <= guaranteed
        : outsideCasualRange || (difficulty === 'normal' && s.gems[s.segment].purity < 0.7))
    act(s, 1, { type: safe ? 'cash-out' : 'wager' }, rng)
    return
  }
  if (wager.phase === 'steal-turn' || total === 0) {
    act(s, 1, { type: 'roll' }, rng)
    return
  }
  const bank = -stealCost * stealChance(wager.target, total)
  const hold =
    difficulty !== 'easy'
      ? bank >= wagerRollValue(wager.target, value, stealCost, total, wager.rolls.length)
      : wager.target - total <= 3
  act(s, 1, { type: hold ? 'hold' : 'roll' }, rng)
}

// Value control in HP, including denied rewards. The extra values below are
// estimates for decisions only. Payouts always come from the engine.
function worth(s: State, segment: number, control: Pair<number>) {
  const grade = gemGrade(control)
  const side = grade.winner
  if (side === null) {
    if (!grade.tied) return 0
    return s.hp[0] <= 4 && !s.inventory[0].includes('feather')
      ? 60
      : s.hp[1] <= 4 && !s.inventory[1].includes('feather')
        ? -60
        : 0
  }
  const reward = s.gems[segment].reward
  const damage = gemDamage(grade)
  const rival = 1 - side
  let value = damage
  if (reward === 'heal') {
    value = healGemNetDamage(s.hp[rival], damage, s.inventory[rival]) + Math.min(gemHealing(grade), 100 - s.hp[side])
  } else if (damage >= s.hp[rival] && !s.inventory[rival].includes('feather')) value += 60
  else if (reward.startsWith('grant-') && segment < s.gems.length - 1) value += 7
  return side ? value : -value
}

// Control is sampled before expiration and before landing at a boundary.
function margin(dice: Die[], at: number) {
  let total = 0
  for (const die of dice) if (die.expires >= at) total += die.side === 1 ? die.value : -die.value
  return total
}

function count(control: Pair<number>, lead: number) {
  if (lead !== 0) control[lead > 0 ? 1 : 0]++
}

// Forecast the shared lane from public information. Unsettled faces are
// unknown even when the renderer has an internal destination for the roll.
function forecast(s: State) {
  let dice = s.dice
  let at = s.elapsed
  let tick = (Math.floor(at / 1000) + 1) * 1000
  let segment = s.segment
  let bank: Pair<number> = [...s.gems[segment].control]
  function beforeLanding() {
    for (; tick <= at; tick += 1000) {
      count(bank, margin(dice, tick))
      if (tick % segmentDuration === 0) {
        bank = [0, 0]
        segment++
      }
    }
  }
  const charges = [...s.charm]
  if (s.rolling) {
    for (const entry of [s.rolling, ...s.queue]) {
      at += entry === s.rolling ? s.rolling.remain : standardRollDuration
      if (at >= roundDuration) return
      beforeLanding()
      const mean = entry.element !== 'void' && charges[entry.side]-- > 0 ? 4 : 3.5
      dice = projectLanding(s, dice, at, entry, mean)
    }
  }
  at += at < 1000 && !dice.length ? openingRollDuration : standardRollDuration
  if (at >= roundDuration) return
  beforeLanding()
  dice = dice.filter((d) => d.expires > at)
  return { dice, at, tick, segment, bank }
}

function bestElement(s: State, dice: Die[], tick: number, slots: number[], hard: boolean, rng: () => number) {
  const front = dice.at(-1)
  const rival = available(s, 0).map((i) => s.trays[0][i])
  const tray = s.trays[1]
  let best = slots[0]
  let high = -Infinity
  const board = { ...s, dice }
  for (const slot of slots) {
    const element = tray[slot]
    const target = counterTarget(board, 1, element)
    // A counter on an expiring die cannot change the next sample. Still
    // respect contact at landing, since a hit on our new die persists.
    const scoresCounter = target && (!hard || target.expires >= tick)
    const exposed = front?.side === 0 && beats(front.element, element)
    // Keep counters for the remaining opposition and expose the least
    // vulnerable face when there is no immediate elemental opportunity.
    const risk = rival.filter((e) => beats(e, element)).length
    const counters = rival.filter((e) => beats(element, e)).length
    const duplicate = slots.filter((i) => tray[i] === element).length
    const reserve = hard ? -0.75 * risk - 0.21 * counters : 0
    const score =
      (scoresCounter ? 8 : exposed ? -8 : 0) +
      reserve +
      0.25 * duplicate +
      (element === 'generic' ? 0.7 : 0) +
      (hard ? 0 : rng() * 0.6)
    if (score > high) {
      high = score
      best = slot
    }
  }
  return best
}

function reserveValue(s: State, segment: number) {
  const reward = s.gems[segment].reward
  if (reward.startsWith('grant-')) return 26
  // The target and prize are still unknown. An open slot is enough to
  // value that opportunity below a grant, which can replace the last die.
  return reward === 'wager' && s.inventory[1].length < 2 ? 17 : 0
}

function decide(s: State, hard: boolean, rng: () => number): number | 'void' | undefined {
  if (queueFull(s)) return
  const voidSlot = s.inventory[1].indexOf('void')
  const slots = available(s, 1)
  if (!slots.length && voidSlot < 0) return
  const ownPending = s.rolling?.side === 1 || s.queue.some((entry) => entry.side === 1)
  const projection = forecast(s)
  if (!projection) return
  const { dice, at, segment, tick, bank } = projection
  const end = (segment + 1) * segmentDuration
  const future = s.gems.length - segment - 1
  const enemyLeft = s.trays[0].length - s.spent[0].length
  const openingLead = margin(dice, tick)
  // Winning by one earns as much time as winning by ten. Reassess when
  // the lead will actually lapse, or the opponent commits another die.
  // Hard values the lead at the scoring sample. A die still present at
  // landing may disappear before it can earn that second.
  const reversal = hard && openingLead < 0
  if (openingLead > 0 || (!reversal && margin(dice, at) > 0 && !s.rolling)) return
  // A lead that already secures this gem needn't be reinforced while
  // the next one is still more than a second away.
  if (segment !== s.segment && segment * segmentDuration - s.elapsed > 1000 && margin(s.dice, s.elapsed) > 0)
    return
  if (ownPending && (future || openingLead >= -1)) return
  // Normal waits to see the contested roll. Hard can price the queue
  // before the faces become public and act one move sooner.
  if (!hard && s.rolling && s.elapsed > 0 && s.dice.length > 0) return

  function evaluate(field: Die[], nextGem = false) {
    const control: Pair<number> = nextGem ? [0, 0] : [...bank]
    const start = nextGem ? end + 1000 : tick
    const stop = nextGem ? end + segmentDuration : end
    for (let t = start; t <= stop; t += 1000) count(control, margin(field, t))
    return worth(s, segment + Number(nextGem), control)
  }

  const wait = evaluate(dice)
  const exposed = bank[0] - bank[1]
  const samples = 1 + (end - tick) / 1000
  const doomed = exposed > samples
  const gap = -openingLead
  const cost = !future
    ? 0
    : slots.length > future + 2
      ? 3
      : slots.length > future
        ? 6
        : slots.length === future
          ? 10
          : 14

  // The final sample can turn a banked lead into a lethal tie. With no
  // pending rolls, clearing the field preserves the bank exactly. Compare
  // all legal faces before spending Void, including a Charm's minimum roll.
  // A lost gem can also have a last safe sample. At 15 HP, seven
  // seconds cost 14 HP but eight are lethal. Reserve Void until the next
  // rival second would close this window, then compare all six faces.
  const rescueWindow = hard && voidSlot >= 0 && !s.rolling && gap > 0 && wait <= -50 &&
    (samples === 1 || (doomed && worth(s, segment, [bank[0] + 1, bank[1]]) <= -50))
  const finalRescue = rescueWindow && evaluate([]) > -50
  if (finalRescue && (!slots.length || dice.length >= boardLimit)) return 'void'
  if (
    !finalRescue && voidSlot >= 0 &&
    (gap >= 4 || (hard && gap > 0 && !slots.length && wait <= -50)) &&
    !s.queue.some((e) => e.element === 'void') &&
    (gap >= 6 || !slots.length || wait <= -50) &&
    evaluate([]) - wait > (future ? 5 : 0)
  )
    return 'void'
  if (!slots.length || dice.length >= boardLimit) return
  // Budget one die per later gem. A grant can replenish the tray.
  // Leave the opening fight after two commitments, or three for a grant.
  // A possible knockout justifies breaking the budget.
  const grant = s.gems[segment].reward.startsWith('grant-')
  const lastDie = slots.length === 1
  let opportunity = 0
  if (lastDie && !grant) {
    for (let later = segment + 1; later < s.gems.length; later++)
      opportunity = Math.max(opportunity, reserveValue(s, later))
  }
  const plansLastDie = lastDie && (grant || opportunity > 0)
  const reserve = Math.max(0, future - Number(grant || hard))
  const urgent = wait <= -50 || worth(s, segment, [bank[0], bank[1] + samples]) >= 50
  if (!plansLastDie && !urgent && future && slots.length <= reserve && enemyLeft > 0 && (!hard || !grant || slots.length < 2))
    return
  if (segment <= 2 && slots.length <= 2 && !urgent && !grant && !plansLastDie) return
  if (!urgent && segment === 0 && s.spent[1].length >= 2 && (!grant || s.spent[1].length >= 3)) return
  if (!urgent && !grant && segment <= 1 && slots.length <= 4 && gap > 2 && !plansLastDie) return
  if (enemyLeft === 0 && gap > 0 && slots.length <= future && !urgent && !grant && !plansLastDie) return
  if (doomed && future && wait > -50 && samples > 1) return
  if (
    gap === 0 &&
    !dice.length &&
    !s.rolling &&
    !s.queue.length &&
    opportunity === 0 &&
    !doomed &&
    samples >= 3 &&
    (slots.length > future || !enemyLeft || samples >= 7)
  )
    return bestElement(s, dice, tick, slots, hard, rng)

  const slot = bestElement(s, dice, tick, slots, hard, rng)
  const entry = { side: 1 as const, slot, element: s.trays[1][slot] }
  const charm = s.charm[1] > 0 || s.inventory[1].includes('charm')
  const canSpan = lastDie && future > 0 && reserveValue(s, segment + 1) > 0 &&
    at + segmentDuration >= end + 3000
  const waitNext = canSpan ? evaluate(dice, true) : 0
  let gain = 0
  let carryGain = 0
  let chances = 0
  let unsafe = false
  for (let face = 1; face <= 6; face++) {
    const field = projectLanding(s, dice, at, entry, charm ? Math.max(3, face) : face)
    const outcome = evaluate(field)
    if (outcome <= -50) unsafe = true
    const lift = outcome - wait
    gain += lift / 6
    if (canSpan) carryGain += (evaluate(field, true) - waitNext) / 6
    if (lift > 0) chances++
  }
  if (finalRescue) return unsafe ? 'void' : slot
  // A roll that improves both gems can contest the future reward without
  // saving the die. Discount the forecast because the rival can still act.
  const coversBoth = gain > 0 && carryGain >= 5
  const reserveCost = coversBoth || urgent ? 0 : opportunity
  const spendCost = lastDie && wait <= -50 ? 0 : cost * (hard ? 0.85 : 1)
  if (
    gain + (coversBoth ? carryGain / 2 : 0) > Math.max(spendCost, reserveCost) &&
    (chances >= 2 || !future || wait <= -50)
  ) return slot
  // One throw may be insufficient. Commit toward a second only if there
  // is time, a real swing available and enough dice to cover later gems.
  const secondArrival = at + standardRollDuration
  const canDouble =
    slots.length >= 2 &&
    secondArrival < end &&
    !ownPending &&
    (slots.length > future + 1 || !future || wait <= -50)
  if (
    canDouble &&
    (hard || grant || slots.length > future + 2 || urgent || !future) &&
    wait < -6 &&
    gap <= 8 &&
    (samples - exposed >= 3 || wait <= -50)
  )
    return slot
  // Near reset a backup throw matters only if it can reach the table.
  // A single throw with no beneficial face cannot improve the payout.
  if (
    !future && wait < 0 && slots.length > 1 && gap < 6 * slots.length && !doomed &&
    (chances > 0 || secondArrival < end)
  ) return slot
  return undefined
}

export function createCpu(
  difficulty: Difficulty,
  rng = Math.random,
): (s: State, ms: number, countdownMs?: number) => void {
  const hard = difficulty === 'hard'
  const easy = difficulty === 'easy'
  let round = -1
  let next = 0
  let wagerTime = 0
  let wagerStep = ''
  let lastEvent = -1
  let lastTick = -1
  let lastPressure = -1
  let response = 0
  return (s, ms, countdownMs) => {
    if (s.phase === 'wager') {
      const wager = s.wager!
      if (wager.turn !== 1) {
        wagerStep = ''
        return
      }
      const step = wager.phase + wager.rolls.length
      if (step !== wagerStep) wagerTime = 0
      wagerStep = step
      wagerTime += ms
      const delay = hard ? 480 : easy ? 690 : wager.phase === 'offer' ? 3000 : 800
      if (wagerTime >= delay) playWager(s, difficulty, rng)
      return
    }
    wagerStep = ''
    if (s.phase !== 'play') return
    if (round !== s.round) {
      round = s.round
      response = 0
      next = easy ? 950 : 0
      lastEvent = lastTick = lastPressure = -1
    }
    const items = s.inventory[1]
    if (countdownMs !== undefined) {
      if (easy || s.spent[1].length || queueFull(s) || (!s.spent[0].length && countdownMs > 1000)) return
      const slot = hard ? decide(s, true, rng) : s.trays[1].indexOf('generic')
      if (typeof slot === 'number' && slot >= 0) act(s, 1, { type: 'throw', slot })
      return
    }
    const gem = s.gems[s.segment]
    const potion = items.indexOf('potion')
    if (
      potion >= 0 &&
      (s.hp[1] <= 23 || (s.hp[1] <= (hard || easy ? 80 : 50) && (hard ? !potionWouldCrowdHeal(s) : easy || gem.reward !== 'heal')))
    ) {
      if (act(s, 1, { type: 'use', slot: potion })) return
    }
    next -= ms
    if (next > 0 || queueFull(s)) return
    const charm = preferredCharm(s, 1)
    if (easy) {
      next = 1400 + rng() * 1200
      const slots = available(s, 1)
      const pending = forecast(s)
      if (
        !slots.length ||
        !pending ||
        s.rolling?.side === 1 ||
        s.queue.some((entry) => entry.side === 1) ||
        margin(pending.dice, pending.at) > 0 ||
        slots.length <= s.gems.length - pending.segment - 1 ||
        (pending.segment === 0 && s.spent[1].length >= 2)
      )
        return
      const [player, cpu] = scores(s)
      const clear = items.indexOf('void')
      if (clear >= 0 && player >= cpu + 6 && act(s, 1, { type: 'use', slot: clear })) return
      if (charm >= 0 && !s.charm[1] && slots.length > 1 && act(s, 1, { type: 'use', slot: charm })) return
      act(s, 1, { type: 'throw', slot: slots[Math.floor(rng() * slots.length)] })
      return
    }
    // Evaluate once per change in commitment, board or reachable scoring
    // window. No search on animation frames between those boundaries.
    const event = s.events.at(-1)?.id ?? 0
    const pressure = s.spent[0].length
    const tick = Math.floor((s.elapsed + standardRollDuration) / 1000)
    if (!hard && pressure > lastPressure && lastPressure !== -1 && response <= 0) response = 1200
    if (!hard && response > 0) {
      lastPressure = pressure
      response -= ms
      if (response > 0) return
      lastTick = -1
    }
    if (event === lastEvent && tick === lastTick && pressure === lastPressure) return
    lastEvent = event
    lastPressure = pressure
    lastTick = tick
    if (!hard && !pressure && !s.spent[1].length && s.elapsed < 1700 && !s.trays[1].includes('generic'))
      return
    if (!hard && !pressure && s.spent[1].length && s.elapsed % segmentDuration < 1700) return
    const decision = decide(s, hard, rng)
    if (decision === undefined) return
    if (decision === 'void') {
      act(s, 1, { type: 'use', slot: items.indexOf('void') })
    } else {
      if (charm >= 0 && !s.charm[1]) act(s, 1, { type: 'use', slot: charm })
      act(s, 1, { type: 'throw', slot: decision })
    }
    next = hard ? 240 : 2540
  }
}
