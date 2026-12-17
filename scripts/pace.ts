import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createCpu } from '../src/cpu.ts'
import { act, advance, createGame, scores } from '../src/engine.ts'
import { defaultTray, elements, roundDuration, segmentDuration } from '../src/types.ts'
import type { State } from '../src/types.ts'

// node --import tsx scripts/pace.ts [path/to/optional/older-cpu.ts]
const baseline = process.argv[2]
const policies: [string, typeof createCpu][] = baseline
  ? [['baseline', (await import(pathToFileURL(resolve(baseline)).href)).createCpu], ['current', createCpu]]
  : [['current', createCpu]]
const rounds = 40
const stepMs = 50
const gapMs = 10_000

function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function ready(state: State, side: 0 | 1) {
  return state.trays[side].map((_, slot) => slot).filter((slot) => !state.spent[side].includes(slot))
}

function gapCounter() {
  let duration = 0
  let longestMs = 0
  let gaps = 0
  return {
    add(elapsedMs: number) {
      duration += elapsedMs
      longestMs = Math.max(longestMs, duration)
    },
    end() {
      if (duration >= gapMs) gaps++
      duration = 0
    },
    result() {
      return { gaps, longestMs }
    },
  }
}

function measure(label: string, policy: typeof createCpu, style: 'spaced' | 'aggressive') {
  const emptyTable = gapCounter()
  const cpuBetweenCommits = gapCounter()
  let cpuCommitments = 0

  for (let seed = 1; seed <= rounds; seed++) {
    const tableRandom = seeded(seed * 23 + 5)
    const cpu = policy('normal', seeded(seed * 101 + 71))
    const playerRandom = seeded(seed * 71 + 29)
    const cpuTray = defaultTray.map(() => elements[Math.floor(tableRandom() * elements.length)])
    const state = createGame([defaultTray, cpuTray], tableRandom, [['charm', 'potion'], ['charm', 'potion']])
    let playerThrows = 0
    let nextThrow = 0
    let nextWager = 0
    let finished = false

    // Both policies start at Roll, with neither side reserving in countdown.
    for (let wallTime = 0; wallTime < 180_000; wallTime += stepMs) {
      const elapsed = state.elapsed
      const noDice = state.dice.length === 0 && !state.rolling && !state.queue.length
      const cpuHasDice = ready(state, 1).length > 0
      advance(state, stepMs, tableRandom)
      const played = (state.round === 1 ? state.elapsed : roundDuration) - elapsed
      if (noDice) emptyTable.add(played)
      else emptyTable.end()
      if (cpuHasDice) cpuBetweenCommits.add(played)
      else cpuBetweenCommits.end()

      if (state.round === 1 && state.phase !== 'over') {
        const wager = state.wager
        if (wager?.turn === 0 && wallTime >= nextWager) {
          const total = wager.rolls.reduce((sum, value) => sum + value, 0)
          const hold = wager.phase === 'winner-turn' && total > 0 && wager.target - total <= 2
          act(state, 0, { type: wager.phase === 'offer' ? 'wager' : hold ? 'hold' : 'roll' }, playerRandom)
          nextWager = wallTime + 550
        } else if (state.phase === 'play' && state.elapsed >= nextThrow && playerThrows < defaultTray.length) {
          const [player, rival] = scores(state)
          const reconsider = !state.rolling && (player <= rival || state.elapsed % segmentDuration < 1100)
          if (style === 'aggressive' || reconsider) {
            const slots = ready(state, 0)
            const slot = slots[Math.floor(playerRandom() * slots.length)]
            if (slot !== undefined && act(state, 0, { type: 'throw', slot }, playerRandom)) playerThrows++
          }
          nextThrow = state.elapsed + (style === 'spaced' ? 2300 : 780)
        }
      }

      if (state.round === 1 && state.phase !== 'over') {
        const spent = state.spent[1].length
        cpu(state, stepMs)
        if (state.round === 1 && state.spent[1].length > spent) {
          cpuCommitments += state.spent[1].length - spent
          cpuBetweenCommits.end()
        }
      }
      if (state.round !== 1 || state.phase === 'over') {
        finished = true
        break
      }
    }
    if (!finished) throw new Error('Round did not finish in seed ' + seed)
    emptyTable.end()
    cpuBetweenCommits.end()
  }
  return {
    policy: label,
    style,
    rounds,
    stepMs,
    gapThresholdMs: gapMs,
    emptyTable: emptyTable.result(),
    cpuBetweenCommits: cpuBetweenCommits.result(),
    cpuCommitments,
  }
}

for (const style of ['spaced', 'aggressive'] as const) {
  for (const [label, policy] of policies) console.log(JSON.stringify(measure(label, policy, style)))
}
