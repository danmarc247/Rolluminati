import type { Item, Side, State } from './types'
import { boardLimit, roundDuration, segmentDuration, standardRollDuration } from './types'
import { beats, counterTarget, gemDamage, gemGrade, potionHealing, projectLanding, queueFull, scores } from './engine'

// Roll numbers follow the visible field, even when the forecast has
// already excluded dice that will expire before landing.
export function duplicateNumber(dice: State['dice'], id: number | null): string {
  if (id === null) return ''
  const index = dice.findIndex(die => die.id === id)
  const target = dice[index]
  return target && dice.some(die => die.id !== id && die.side === target.side && die.element === target.element)
    ? ' #' + (index + 1) : ''
}

// Advice is read-only. No unrevealed roll, CPU plan or random draw is used.
export function openingDie(s: State, side: Side): number | undefined {
  if (
    s.phase !== 'play' ||
    s.elapsed < 2400 ||
    s.elapsed >= 6100 ||
    s.spent[side].length ||
    s.rolling ||
    s.queue.length ||
    s.dice.length >= boardLimit ||
    s.dice.some((d) => d.side === side)
  )
    return
  const last = s.dice.at(-1)
  if (last && last.expires <= s.elapsed + standardRollDuration) return
  const tray = s.trays[side]
  const strong = tray.findIndex((element) => counterTarget(s, side, element))
  if (strong >= 0) return strong
  // Prefer one of the duplicates over the only copy of a counter.
  const safe = tray
    .map((element, index) => ({ element, index }))
    .filter(({ element }) => !last || !beats(last.element, element))
  return (safe.find(({ element, index }) => tray.lastIndexOf(element) !== index) ?? safe[0])?.index
}

// Near reset every new throw uses standard timing. An arrival exactly
// on the final sample is discarded before landing, including Void.
export function missesRound(s: State) {
  const wait = (s.rolling?.remain ?? 0) + s.queue.length * standardRollDuration
  return s.elapsed + wait + standardRollDuration >= roundDuration
}

const tieDamage = gemDamage(gemGrade([1, 1]))

// A Void landing after the ninth sample preserves a one-second banked
// lead. Only suggest it when waiting would turn that lead into a lethal tie.
export function voidSavesLead(s: State, side: Side): boolean {
  const bag = s.inventory[side]
  if (s.hp[side] > tieDamage || s.hp[1 - side] <= tieDamage) return false
  if (s.phase !== 'play' || s.rolling || s.queue.length || !bag.includes('void') ||
      bag.includes('potion') || bag.includes('feather')) return false
  const end = (s.segment + 1) * segmentDuration
  const arrival = s.elapsed + standardRollDuration
  if (arrival < end - 1000 || arrival >= end) return false
  const control = s.gems[s.segment].control
  let lead = control[side] - control[1 - side]
  for (let tick = (Math.floor(s.elapsed / 1000) + 1) * 1000; tick <= end; tick += 1000) {
    let margin = 0
    for (const die of s.dice) {
      if (die.expires >= tick) margin += die.side === side ? die.value : -die.value
    }
    if (tick < end) lead += Math.sign(margin)
    else if (margin >= 0) return false
  }
  return lead === 1
}

export function usefulItem(s: State, side: Side): Item | undefined {
  if (s.phase !== 'play') return
  const bag = s.inventory[side]
  if (s.hp[side] <= 50 && bag.includes('potion')) return 'potion'
  if (bag.includes('void') && !queueFull(s) && s.dice.length >= 3 && !missesRound(s)) {
    // Don't advise throwing away a lead or clearing dice about to expire.
    const arrival = s.elapsed + (s.rolling?.remain ?? 0) + (s.queue.length + 1) * standardRollDuration
    const survivors = s.dice.filter((d) => d.expires > arrival)
    const totals = scores({ dice: survivors })
    if (survivors.length >= 3 && totals[side] < totals[1 - side]) return 'void'
  }
  if (
    bag.includes('charm') &&
    !s.charm[side] &&
    s.trays[side].length - s.spent[side].length >= 3 &&
    s.elapsed >= 2400 &&
    s.elapsed < 6100 &&
    !s.spent[side].length
  )
    return 'charm'
}

function fieldAtLanding(s: State, at: number): Pick<State, 'dice'> | undefined {
  // A contact needs a surviving neighbour. Most throws do not cross an
  // expiry, so reuse the read-only field unless there is a die to remove.
  if (!s.dice.length) return
  if (!s.dice.some(die => die.expires <= at)) return s.dice.length < boardLimit ? s : undefined
  const dice = s.dice.filter((die) => die.expires > at)
  if (dice.length && dice.length < boardLimit) return { dice }
}

// Revealed flights last at most 800 ms. Only the closing sample can
// intervene, and dice expiring exactly then still count for that sample.
function flightContinues(s: State, at: number) {
  const end = (s.segment + 1) * segmentDuration
  if (at < end) return true
  if (at >= roundDuration || end - s.elapsed > 1000) return false
  const gem = s.gems[s.segment]
  const [a, b] = gem.control
  let lead = 0
  for (const die of s.dice) {
    if (die.expires >= end) lead += die.side === 0 ? die.value : -die.value
  }
  const grade = gemGrade([a + Number(lead > 0), b + Number(lead < 0)])
  if (grade.winner !== null) {
    if (gem.reward === 'wager') return false
    if (gem.reward === 'heal') return true
  }
  const damage = gemDamage(grade)
  return s.hp.every((hp, side) =>
    side === grade.winner || hp > damage || s.inventory[side as Side].includes('feather'))
}

export function flightContact(s: State) {
  const roll = s.rolling
  if (s.phase !== 'play' || !roll || roll.rolled === null || roll.element === 'void') return
  const at = s.elapsed + roll.remain
  if (!flightContinues(s, at)) return
  const field = fieldAtLanding(s, at)
  if (!field) return
  const target = counterTarget(field, roll.side, roll.element)
  if (target) return { source: roll, target }
  // An incoming weak die loses a pip to its immediate neighbour. Only the
  // incoming attacker can reach back through a chain of matching dice.
  const neighbor = field.dice.at(-1)
  if (neighbor && neighbor.side !== roll.side && beats(neighbor.element, roll.element)) {
    return { source: neighbor, target: { id: null, element: roll.element, value: roll.rolled } }
  }
}

// Explain only a direct shield. A deeper chain could include other blockers.
// Dice expire in landing order, so a surviving pair stays at the end.
export function flightShield(s: State) {
  const roll = s.rolling
  if (s.phase !== 'play' || !roll || roll.rolled === null || roll.element === 'void') return
  const shield = s.dice.at(-1)
  const protectedDie = s.dice.at(-2)
  if (shield?.element !== 'generic' || !protectedDie || protectedDie.side === roll.side) return
  const at = s.elapsed + roll.remain
  if (protectedDie.expires <= at || shield.expires <= at || !flightContinues(s, at)) return
  if (!beats(roll.element, protectedDie.element) || !fieldAtLanding(s, at)) return
  return { shield, protectedDie, element: roll.element }
}

// Recommend a contact only if the target and chain will still be live when
// the die arrives. Pending throws can move that boundary, so wait for them.
export function counterAdvice(s: State, side: Side) {
  if (s.phase !== 'play' || s.elapsed < 2400 || s.rolling || s.queue.length) return
  const at = s.elapsed + standardRollDuration
  if (at >= (s.segment + 1) * segmentDuration) return
  // Scoring precedes landing on an exact second. A counter must still
  // matter on the first later sample. Flight feedback covers all hits.
  const firstSample = (Math.floor(at / 1000) + 1) * 1000
  const field = fieldAtLanding(s, at)
  if (!field) return
  const tray = s.trays[side]
  for (const [slot, element] of tray.entries()) {
    if (s.spent[side].includes(slot)) continue
    const target = counterTarget(field, side, element)
    if (target && target.expires >= firstSample) return { slot, target }
  }
}

// A legal counter can still waste a die. With no further throws, a
// lead can shrink only on the first sample after one of our dice expires.
// Check those boundaries, including simultaneous rival expiries.
export function leadLasts(s: State, side: Side): boolean {
  const end = (s.segment + 1) * segmentDuration
  let margin = 0
  for (const die of s.dice) {
    margin += die.side === side ? die.value : -die.value
    if (die.side !== side || die.expires >= end) continue
    const next = (Math.floor(die.expires / 1000) + 1) * 1000
    let after = 0
    for (const other of s.dice) {
      if (other.expires >= next) after += other.side === side ? other.value : -other.value
    }
    if (after <= 0) return false
  }
  return margin > 0
}

// A lost gem can still be survived. Compare the visible field with a
// hypothetical reply, including the sample just before an exact landing.
const maxHit = gemDamage(gemGrade([10, 0]))
function survivalAdvice(s: State, side: Side, end: number) {
  const hp = s.hp[side]
  const bag = s.inventory[side]
  const gem = s.gems[s.segment]
  if (hp > maxHit || bag.includes('feather') || gem.reward === 'heal') return
  const arrival = s.elapsed + standardRollDuration
  const damage = (after: State['dice']) => {
    const control: [number, number] = [...gem.control]
    for (let tick = (Math.floor(s.elapsed / 1000) + 1) * 1000; tick <= end; tick += 1000) {
      let margin = 0
      for (const die of tick <= arrival ? s.dice : after) {
        if (die.expires >= tick) margin += die.side === 0 ? die.value : -die.value
      }
      if (margin) control[margin > 0 ? 0 : 1]++
    }
    return gemDamage(gemGrade(control))
  }
  const hit = damage(s.dice)
  if (hit < hp) return
  // At 1–3 HP a single Potion cannot survive full control. Only recommend
  // spending it when healing alone or a timely follow-up can still help.
  let healed = hp
  for (const item of bag) {
    if (item === 'potion') healed += potionHealing(healed)
  }
  if (healed > hit) return 'healNow'
  if (arrival < end && damage([]) < healed) {
    const counter = counterAdvice(s, side)
    // Against the settled field, test the weakest possible face first.
    // Only an already active Charm raises that floor. A die landing last
    // can gain pips on higher rolls but cannot give any back to the rival.
    if (healed === hp && bag.includes('void') && fieldAtLanding(s, arrival)) {
      const floor = s.charm[side] > 0 ? 3 : 1
      const checked = new Set<State['trays'][number][number]>()
      const saves = (slot: number) => {
        const element = s.trays[side][slot]
        if (checked.has(element) || s.spent[side].includes(slot)) return false
        checked.add(element)
        return damage(projectLanding(s, s.dice, arrival, { side, slot, element }, floor)) < hp
      }
      if (counter && saves(counter.slot)) return 'contest'
      const saveSlot = s.trays[side].findIndex((_, slot) => saves(slot))
      if (saveSlot >= 0) return { saveSlot }
    }
    if (bag.includes('void')) return healed > hp ? 'healVoid' : 'clearNow'
    if (counter) {
      const slot = counter.slot
      const entry = { side, slot, element: s.trays[side][slot] }
      if (damage(projectLanding(s, s.dice, arrival, entry, 6)) < healed) return healed > hp ? 'healCounter' : 'contest'
    }
  }
  return 'danger'
}

// Assess only the visible board between throws. Advertise the next sample a
// player can save a die for, without making promises about the rival's reserve.
export function waitingAdvice(s: State, side: Side): State['dice'][number] | { saveSlot: number } | 'secure' | 'lost' | 'lastLead' | 'lastLoss' | 'late' | 'healNow' | 'healVoid' | 'healCounter' | 'clearNow' | 'contest' | 'danger' | undefined {
  if (
    s.phase !== 'play' ||
    s.rolling ||
    s.queue.length
  )
    return

  const hasDie = s.trays[side].length > s.spent[side].length
  const rival = side === 0 ? 1 : 0
  const end = (s.segment + 1) * segmentDuration
  const remaining = Math.ceil((end - s.elapsed) / 1000)
  const control = s.gems[s.segment].control
  const lead = control[side] - control[rival]
  if (-lead > remaining) {
    const survival = survivalAdvice(s, side, end)
    if (survival) return survival
  }
  if (!hasDie) return
  if (missesRound(s)) return 'late'
  // A fresh tray replaces every remaining die at reset. A decided final
  // gem can still change in purity, so never advise saving for the next one.
  if (lead > remaining) return end === roundDuration ? 'lastLead' : 'secure'
  if (-lead > remaining) return end === roundDuration ? 'lastLoss' : 'lost'
  const current = scores(s)
  if (current[side] >= current[rival]) return

  const nextSample = Math.floor(s.elapsed / 1000) * 1000 + 1000
  for (let at = nextSample; at <= Math.min(end, s.elapsed + standardRollDuration); at += 1000) {
    // Expiry on the sample itself still scores. Point to the last rival
    // clock that must run out before we inherit the lead.
    let margin = 0
    let target: State['dice'][number] | undefined
    for (const die of s.dice) {
      if (die.expires >= at) margin += die.side === side ? die.value : -die.value
      else if (die.side === rival && (!target || die.expires > target.expires)) target = die
    }
    if (margin > 0) return target
  }
}
