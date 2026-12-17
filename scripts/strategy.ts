import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createCpu } from '../src/cpu.ts'
import { act, advance, beats, counterTarget, createGame, queueFull, scores } from '../src/engine.ts'
import { defaultTray, elements, openingRollDuration, roundDuration, segmentDuration, standardRollDuration } from '../src/types.ts'
import type { Difficulty, Pair, Side, State } from '../src/types.ts'

// node --import tsx scripts/strategy.ts [optional path to an earlier CPU module]
// STRATEGY_GAMES=120 STRATEGY_LEVELS=easy,normal,hard node --import tsx scripts/strategy.ts
const seeds = Number(process.env.STRATEGY_GAMES ?? 100)
if (!Number.isSafeInteger(seeds) || seeds < 1) throw new Error('STRATEGY_GAMES must be a positive integer.')
const levels = (process.env.STRATEGY_LEVELS ?? 'normal,hard').split(',').map((level) => level.trim())
if (levels.some((level) => !['easy', 'normal', 'hard'].includes(level)))
  throw new Error('STRATEGY_LEVELS supports easy, normal, and hard.')

const versions: [string, typeof createCpu][] = [['current', createCpu]]
if (process.argv[2]) {
  const prior = await import(pathToFileURL(resolve(process.argv[2])).href)
  if (typeof prior.createCpu !== 'function') throw new Error('The previous CPU module must export createCpu.')
  versions.unshift(['baseline', prior.createCpu])
}
const stepMs = 50
const countdownMs = 3000
const styles = ['rush', 'spaced', 'counter', 'patient'] as const
type Style = typeof styles[number]

function randomStream(seed: number, stream: number) {
  let value = (Math.imul(seed, 0x9e3779b9) ^ Math.imul(stream, 0x85ebca6b)) >>> 0
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    return value / 2 ** 32
  }
}

function available(state: State, side: Side) {
  return state.trays[side].map((_, slot) => slot).filter((slot) => !state.spent[side].includes(slot))
}

function remaining(state: State): Pair<number> {
  return [state.trays[0].length - state.spent[0].length, state.trays[1].length - state.spent[1].length]
}

function picksCounter(state: State, ready: number[], random: () => number) {
  const pending = state.rolling ? [state.rolling, ...state.queue] : state.queue
  const flight = state.elapsed < 1000 && !state.dice.length && !pending.length
    ? openingRollDuration : standardRollDuration
  const wait = (state.rolling?.remain ?? 0) + state.queue.length * standardRollDuration + flight
  const landing = state.elapsed + wait
  if (landing >= roundDuration || pending.some((entry) => entry.side === 0)) return undefined

  const live = state.dice.filter((die) => die.expires > landing)
  const margin = pending.reduce((total, entry) =>
    entry.element === 'void' ? 0 : total + (entry.side === 0 ? 3.5 : -3.5),
  live.reduce((total, die) => total + (die.side === 0 ? die.value : -die.value), 0))
  const gem = state.gems[state.segment]
  const end = (state.segment + 1) * segmentDuration
  const sampleBudget = (end - Math.floor(state.elapsed / 1000) * 1000) / 1000
  const control = gem.control[0] - gem.control[1]
  const lastGem = state.segment === state.gems.length - 1
  const decisive = gem.reward === 'heal' && state.hp[0] < state.hp[1] ||
    gem.reward === 'damage' && state.hp[0] <= 24

  if (margin >= 2 && !(state.hp[1] <= 18 && margin < 3)) return undefined
  if (!decisive && landing < end - 800) {
    if (control - sampleBudget > 0) return undefined
    if (control + sampleBudget < 0 && !lastGem) return undefined
    if (ready.length <= 2 && state.segment < 3 && margin >= -2) return undefined
  }

  const front = pending.at(-1) ?? live.at(-1)
  const foe = front?.side === 1 && front.element !== 'void' ? front.element : undefined
  const tray = state.trays[0]
  const weighed = ready.map((slot) => {
    const element = tray[slot]
    const safe = !foe || !beats(foe, element)
    const counter = foe && beats(element, foe) ||
      !pending.length && live.length === state.dice.length && counterTarget(state, 0, element)
    return { slot, value: (counter ? 6 : 0) + (safe ? 2 : -4) + (element === 'generic' ? 0.3 : 0) }
  })
  const best = Math.max(...weighed.map(({ value }) => value))
  const choices = weighed.filter(({ value }) => value === best)
  return choices[Math.floor(random() * choices.length)]?.slot
}

function human(style: Style, decide: () => number, wagers: () => number) {
  let untilThrow = style === 'rush' ? 350 : 1700
  let wagerWait = 450
  return (state: State, countdown?: number) => {
    if (state.wager?.turn === 0) {
      wagerWait -= stepMs
      if (wagerWait > 0) return
      wagerWait = 550
      const { phase, target, rolls, damage } = state.wager
      const total = rolls.reduce((sum, value) => sum + value, 0)
      const cash = style === 'counter' || style === 'patient'
        ? damage >= state.hp[1] || target < 8 || target > 13 || state.hp[0] <= 6
        : style === 'spaced' && (target < 8 || target > 13)
      const hold = phase === 'winner-turn' && total > 0 && target - total <= 2
      act(state, 0, { type: phase === 'offer' ? (cash ? 'cash-out' : 'wager') : hold ? 'hold' : 'roll' }, wagers)
      return
    }
    if (state.phase !== 'play') return
    wagerWait = 450
    untilThrow -= stepMs
    if (untilThrow > 0) return
    untilThrow = style === 'rush' ? 650 : style === 'spaced' ? 2100 : 650
    if (countdown === undefined) {
      const potion = state.inventory[0].indexOf('potion')
      if (potion >= 0 && state.hp[0] <= (style === 'rush' ? 80 : 65) &&
        act(state, 0, { type: 'use', slot: potion }, wagers)) return
    }
    if (queueFull(state) || (countdown !== undefined && state.spent[0].length >= 3)) return
    const ready = available(state, 0)
    if (!ready.length) return
    const [mine, theirs] = scores(state)
    if (style === 'spaced' && (mine > theirs || state.rolling?.side === 0 || state.queue.some((entry) => entry.side === 0))) return
    const slot = style === 'patient'
      ? picksPatient(state, ready, decide, mine, theirs)
      : style === 'counter'
        ? picksCounter(state, ready, decide)
        : ready[Math.floor(decide() * ready.length)]
    if (slot === undefined) return
    if (countdown === undefined && (style === 'counter' || style === 'patient') && mine <= theirs && state.charm[0] === 0) {
      const charm = state.inventory[0].indexOf('charm')
      if (charm >= 0) act(state, 0, { type: 'use', slot: charm }, wagers)
    }
    act(state, 0, { type: 'throw', slot }, wagers)
  }
}

function picksPatient(state: State, ready: number[], random: () => number, mine: number, theirs: number) {
  // Slots are spent when queued, so this also budgets dice reserved in countdown.
  if (state.elapsed < segmentDuration && state.spent[0].length >= 2) return undefined
  if (mine > theirs) return undefined

  const end = (state.segment + 1) * segmentDuration
  const remainingSamples = (end - Math.floor(state.elapsed / 1000) * 1000) / 1000
  const [ours, enemy] = state.gems[state.segment].control
  if (enemy - ours > remainingSamples || ours - enemy > remainingSamples) return undefined

  // Give an imminent expiry a chance to settle the board before spending.
  // Do not wait if this would forfeit the last useful scoring opportunity.
  const afterExpiry = state.elapsed + 1800
  if (theirs > mine && afterExpiry + 1000 <= end) {
    const lastingLead = state.dice.reduce((lead, die) =>
      die.expires <= afterExpiry ? lead : lead + die.value * (die.side === 0 ? 1 : -1), 0)
    if (lastingLead >= 0) return undefined
  }
  return picksCounter(state, ready, random)
}

function duel(seed: number, style: Style, level: Difficulty, policy: typeof createCpu) {
  const rolls = randomStream(seed, 1)
  const cpuWagers = randomStream(seed, 2)
  const playerWagers = randomStream(seed, 3)
  const cpuDecisions = randomStream(seed, 4)
  const playerDecisions = randomStream(seed, 5)
  const trayRng = randomStream(seed, 6)
  const getCpuTray = () => defaultTray.map(() => elements[Math.floor(trayRng() * elements.length)])
  const state = createGame([defaultTray, getCpuTray()], rolls, [['charm', 'potion'], ['charm', 'potion']])
  // Current and baseline CPU use their RNG for wager faces only while in a wager.
  const cpuRandom = () => state.phase === 'wager' ? cpuWagers() : cpuDecisions()
  const refills: Pair<number>[] = []
  const halfway: Pair<number>[] = []
  const cpuFirstGem: number[] = []
  const cpuSecondGem: number[] = []
  let wallMs = 0

  while (state.winner === null && wallMs < 30 * 60_000) {
    const play = human(style, playerDecisions, playerWagers)
    const cpu = policy(level, cpuRandom)
    const round = state.round
    let recordedFirstGem = false
    let recordedSecondGem = false
    let recordedHalfway = false
    for (let left = countdownMs - stepMs; left > 0; left -= stepMs) {
      play(state, left)
      cpu(state, stepMs, left)
    }
    wallMs += countdownMs
    while (state.winner === null && round === state.round && wallMs < 30 * 60_000) {
      wallMs += stepMs
      // At recap, the real match rebuilds the CPU controller and redraws its hand.
      // Capture the previous hand before any action can cause that reset.
      const actAndRecord = (action: () => void) => {
        const before = remaining(state)
        action()
        if (state.round !== round) refills.push(before)
        return state.round === round && state.winner === null
      }
      const step = state.phase === 'play' ? Math.min(stepMs, roundDuration - state.elapsed) : stepMs
      const playing = actAndRecord(() => advance(state, step, rolls))
      // The engine spends a slot at commitment. Count the authoritative spend
      // at each boundary, including reservations and rolls still in flight.
      if (!recordedFirstGem && state.elapsed >= segmentDuration) {
        recordedFirstGem = true
        cpuFirstGem.push(state.spent[1].length)
      }
      if (!recordedSecondGem && state.elapsed >= 2 * segmentDuration) {
        recordedSecondGem = true
        cpuSecondGem.push(state.spent[1].length)
      }
      if (!playing) break
      if (!recordedHalfway && state.elapsed >= roundDuration / 2) {
        recordedHalfway = true
        halfway.push(remaining(state))
      }
      if (Math.floor(wallMs / stepMs) % 2 === 0) {
        if (!actAndRecord(() => play(state))) break
        if (!actAndRecord(() => cpu(state, step))) break
      } else {
        if (!actAndRecord(() => cpu(state, step))) break
        if (!actAndRecord(() => play(state))) break
      }
    }
    if (state.round !== round) state.trays[1] = getCpuTray()
  }
  return {
    winner: state.winner,
    hp: state.hp,
    dice: remaining(state),
    rounds: state.round,
    combatMs: (state.round - 1) * roundDuration + state.elapsed,
    wallMs,
    refills,
    halfway,
    cpuFirstGem,
    cpuSecondGem,
  }
}

const mean = (values: number[]) =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) * 10 / values.length) / 10 : null
const p95 = (values: number[]) =>
  values.length ? [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] : null

for (const [policy, cpu] of versions) {
  for (const level of levels as Difficulty[]) {
    for (const style of styles) {
      const games = Array.from({ length: seeds }, (_, i) => duel(i + 1, style, level, cpu))
      const wins = [0, 1].map((side) => games.filter((game) => game.winner === side).length)
      const refills = games.flatMap((game) => game.refills)
      const halfway = games.flatMap((game) => game.halfway)
      const firstGem = games.flatMap((game) => game.cpuFirstGem)
      const secondGem = games.flatMap((game) => game.cpuSecondGem)
      console.log(JSON.stringify({
        policy, level, style, games: seeds,
        playerWins: wins[0], cpuWins: wins[1], timeouts: seeds - wins[0] - wins[1],
        // Pairs are [player, CPU]. HP and dice describe the end of the duel.
        meanHP: [0, 1].map((side) => mean(games.map((game) => game.hp[side]))),
        meanDice: [0, 1].map((side) => mean(games.map((game) => game.dice[side]))),
        meanDiceAtHalfRound: [0, 1].map((side) => mean(halfway.map((pair) => pair[side]))),
        meanDiceAtRefill: [0, 1].map((side) => mean(refills.map((pair) => pair[side]))),
        cpuSpentAt10s: { mean: mean(firstGem), p95: p95(firstGem), rounds: firstGem.length },
        cpuSpentAt20s: { mean: mean(secondGem), rounds: secondGem.length },
        meanRounds: mean(games.map((game) => game.rounds)),
        meanCombatSeconds: mean(games.map((game) => game.combatMs / 1000)),
        meanSimulatedWallSeconds: mean(games.map((game) => game.wallMs / 1000)),
      }))
    }
  }
}
