import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, beats, createCpu, createGame, scores } from '../src/engine'
import { defaultTray } from '../src/types'
import type { Difficulty, State } from '../src/types'

const zero = () => 0
const six = () => .99

function seeded(initial: number) {
  let seed = initial >>> 0
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function simulatedPlayer(style: 'casual' | 'veteran', rng: () => number) {
  const reaction = style === 'casual' ? 1100 : 210
  let nextThrow = reaction
  let nextWager = 350
  return (s: State, step: number) => {
    if (s.wager?.turn === 0) {
      nextWager -= step
      if (nextWager > 0) return
      nextWager = 500
      const total = s.wager.rolls.reduce((sum, roll) => sum + roll, 0)
      const hold = total > 0 && (s.wager.prize !== 'damage' || s.wager.target - total <= 4)
      act(s, 0, { type: hold ? 'hold' : 'roll' }, rng)
      return
    }
    if (s.phase !== 'play') return
    nextWager = 350
    nextThrow -= step
    if (nextThrow > 0) return
    nextThrow = reaction

    const potion = s.inventory[0].indexOf('potion')
    if (potion >= 0 && s.hp[0] <= 80 && act(s, 0, { type: 'use', slot: potion })) return
    const [mine, theirs] = scores(s)
    if (mine - theirs >= (style === 'casual' ? 3 : 6)) return
    const ready = s.trays[0].map((_, slot) => slot).filter(slot => !s.dice.some(die => die.side === 0 && die.slot === slot))
    if (!ready.length) return
    if (style === 'veteran') {
      const charm = s.inventory[0].indexOf('charm')
      if (charm >= 0 && s.charm[0] === 0 && mine <= theirs) act(s, 0, { type: 'use', slot: charm })
      const last = s.dice.findLast(die => die.side === 1)
      const counter = last && last.value > 0 ? ready.find(slot => beats(s.trays[0][slot], last.element)) : undefined
      if (counter !== undefined) {
        act(s, 0, { type: 'throw', slot: counter }, rng)
        return
      }
    }
    act(s, 0, { type: 'throw', slot: ready[Math.floor(rng() * ready.length)] }, rng)
  }
}

function assertLiveRules(s: State) {
  assert.ok(s.elapsed >= s.segment * 10_000 && s.elapsed <= (s.segment + 1) * 10_000)
  assert.ok(s.hp.every(hp => Number.isInteger(hp) && hp >= 0 && hp <= 100))
  assert.equal(s.dice.length, new Set(s.dice.map(die => `${die.side}:${die.slot}`)).size)
  assert.ok(s.dice.every(die => die.expires > s.elapsed && die.expires <= s.elapsed + 10_000 &&
    die.element === s.trays[die.side][die.slot] && die.value >= 0 && die.value <= die.rolled))
  assert.ok(scores(s).every(score => Number.isInteger(score) && score >= 0 && score <= defaultTray.length * 6))
  for (const [index, gem] of s.gems.entries()) {
    const budget = Math.min(10_000, Math.max(0, s.elapsed - 10_000 * index))
    assert.ok(gem.control.every(time => time >= 0) && gem.control[0] + gem.control[1] <= budget)
    if (index < s.segment || (index === s.segment && s.phase !== 'play')) {
      const [ours, theirs] = gem.control
      assert.equal(gem.winner, ours > theirs ? 0 : ours < theirs ? 1 : null)
      const max = Math.round(14 * Math.max(ours, theirs) / 10_000) * (gem.reward === 'double' ? 2 : 1)
      assert.ok(gem.damage <= max)
    }
  }
}

function duel(seed: number, difficulty: Difficulty, style: 'casual' | 'veteran') {
  // Independent seeded streams prevent a strategy from advancing another
  // participant's rolls by taking more actions.
  const tableRng = seeded(seed * 23 + 5)
  const cpu = createCpu(difficulty, seeded(seed * 101 + 71))
  const player = simulatedPlayer(style, seeded(seed * 71 + 29))
  const s = createGame([defaultTray, defaultTray], tableRng, [['charm', 'potion'], ['charm', 'potion']])
  for (let frame = 0; frame < 14_400; frame++) {
    advance(s, 50, tableRng)
    if (s.phase === 'over') break
    // Alternate who acts first when both are ready on the same frame.
    if (frame % 2 === 0) {
      cpu(s, 50)
      player(s, 50)
    } else {
      player(s, 50)
      cpu(s, 50)
    }
    if (s.winner !== null) break
    if (frame % 20 === 0) assertLiveRules(s)
  }
  assert.equal(s.phase, 'over', `seed ${seed}, ${style} vs ${difficulty}`)
  assert.notEqual(s.winner, null)
  assert.equal(s.hp[s.winner === 0 ? 1 : 0], 0)
  assert.ok(s.hp[s.winner!] > 0)
  return s.winner
}

test('CPU difficulty separates a casual baseline from an experienced player, with knockouts for both sides on Hard', context => {
  const trials = 40
  const seeds = Array.from({ length: trials }, (_, index) => index + 1)
  const wins = (difficulty: Difficulty, player: 'casual' | 'veteran') =>
    seeds.reduce((total, seed) => total + Number(duel(seed, difficulty, player) === 0), 0)
  const easy = wins('easy', 'casual')
  const normal = wins('normal', 'casual')
  const hard = wins('hard', 'casual')
  const veteran = wins('hard', 'veteran')
  context.diagnostic(`Player knockouts out of ${trials}: casual Easy ${easy}, Normal ${normal}, Hard ${hard}; veteran Hard ${veteran}.`)
  assert.ok(easy >= 26, 'casual baseline can learn and win on Easy')
  assert.ok(normal > hard + 7, 'Normal should stay substantially more approachable than Hard')
  assert.ok(hard <= 10, 'Hard should routinely defeat players who do not react or counter quickly')
  assert.ok(veteran > hard + 1, 'faster counter-aware play improves the chance to win')
  assert.ok(veteran > 0 && veteran < trials, 'both sides can knock out the other on Hard with legal rolls')
})

test('same-time primary dice expiry closes both slots without awarding control on a tie', () => {
  const s = createGame([defaultTray, defaultTray], zero)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 9999, zero)
  assert.deepEqual(scores(s), [6, 6])
  assert.deepEqual(s.gems[0].control, [0, 0])
  assert.equal(act(s, 1, { type: 'throw', slot: 0 }, six), false)
  advance(s, 1, zero)
  assert.deepEqual(s.dice, [])
  assert.deepEqual(s.hp, [100, 100])
  assert.equal(s.gems[0].winner, null)
  assert.ok(act(s, 0, { type: 'throw', slot: 0 }, six))
  assert.ok(act(s, 1, { type: 'throw', slot: 0 }, six))
  assertLiveRules(s)
})

test('Hard uses normal bounded rolls and does not waste a throw in a secure visible lead', () => {
  const s = createGame([defaultTray, defaultTray], zero)
  const rolls: number[] = []
  const cpu = createCpu('hard', () => { rolls.push(1); return six() })
  act(s, 1, { type: 'throw', slot: 0 }, six)
  cpu(s, 500)
  assert.equal(rolls.length, 0)
  assert.equal(s.dice.length, 1)
  act(s, 0, { type: 'throw', slot: 1 }, six)
  cpu(s, 200)
  assert.equal(rolls.length, 1)
  assert.equal(s.dice.at(-1)?.element, 'water')
  assert.equal(s.dice.at(-1)?.rolled, 6)
  assert.equal(s.dice.find(die => die.side === 0)?.value, 5)
  assertLiveRules(s)
})

test('Hard banks a guaranteed knockout instead of risking another wager die', () => {
  const s = createGame([defaultTray, defaultTray], six)
  s.hp[0] = 24
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 10_000, () => .4)
  assert.equal(s.wager?.target, 10)
  act(s, 1, { type: 'roll' }, six)
  const cpu = createCpu('hard', () => { throw new Error('an extra roll is unnecessary') })
  cpu(s, 500)
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, 1)
  assert.deepEqual(s.hp, [0, 100])
})


test('Hard replaces a lead that is about to expire when the gem is still contested', () => {
  const s = createGame([defaultTray, defaultTray], zero)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 9700, zero)
  act(s, 0, { type: 'throw', slot: 0 }, zero)
  const cpu = createCpu('hard', six)
  cpu(s, 200)
  assert.equal(s.dice.filter(die => die.side === 1).length, 2)
  advance(s, 300, zero)
  assert.equal(s.dice.some(die => die.side === 1 && die.slot === 0), false)
  assert.ok(scores(s)[1] > scores(s)[0])
  assert.equal(s.gems[0].winner, 1)
  assertLiveRules(s)
})

test('Hard banks an item as soon as the roll qualifies', () => {
  const s = createGame([defaultTray, defaultTray], six)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 10_000, () => .5)
  assert.equal(s.wager?.prize, 'potion')
  act(s, 1, { type: 'roll' }, zero)
  const cpu = createCpu('hard', () => { throw new Error('an extra roll does not improve the item') })
  cpu(s, 500)
  assert.equal(s.phase, 'play')
  assert.deepEqual(s.inventory[1], ['potion'])
})
