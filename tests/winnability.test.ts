import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, counterTarget, createCpu, createGame, gemDamage, gemGrade, scores } from '../src/engine'
import { boardLimit, defaultTray, items, pendingQueueLimit, trayLimit } from '../src/types'
import type { Difficulty, State } from '../src/types'

const six = () => .99

function seeded(initial: number) {
  let seed = initial >>> 0
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

function simulatedPlayer(style: 'casual'|'veteran', rng: () => number) {
  const reaction = style === 'casual' ? 1700 : 590
  let nextThrow = reaction
  let nextWager = 350
  return (s: State, step: number) => {
    if (s.wager?.turn === 0) {
      nextWager -= step
      if (nextWager > 0) return
      nextWager = 500
      const { phase, target, rolls } = s.wager
      if (phase === 'offer') {
        act(s, 0, { type: target === 6 && style === 'casual' ? 'cash-out' : 'wager' }, rng)
      } else {
        const total = rolls.reduce((sum, roll) => sum + roll, 0)
        const hold = phase === 'winner-turn' && total > 0 && target - total <= (style === 'casual' ? 3 : 2)
        act(s, 0, { type: hold ? 'hold' : 'roll' }, rng)
      }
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
    if (mine - theirs >= 1) return
    const ready = s.trays[0].map((_, slot) => slot).filter(slot => !s.spent[0].includes(slot))
    if (!ready.length) return
    if (style === 'veteran') {
      if (s.rolling?.side === 0 || s.queue.some(entry => entry.side === 0)) return
      const charm = s.inventory[0].indexOf('charm')
      if (charm >= 0 && s.charm[0] === 0 && mine <= theirs) act(s, 0, { type: 'use', slot: charm })
      const counter = ready.find(slot => counterTarget(s, 0, s.trays[0][slot]))
      if (counter !== undefined) {
        act(s, 0, { type: 'throw', slot: counter })
        return
      }
    }
    act(s, 0, { type: 'throw', slot: ready[Math.floor(rng() * ready.length)] })
  }
}

function assertLiveRules(s: State) {
  assert.ok(s.elapsed >= s.segment * 10_000 && s.elapsed <= (s.segment + 1) * 10_000)
  assert.ok(s.hp.every(hp => Number.isInteger(hp) && hp >= 0 && hp <= 100))
  assert.ok(s.charm.every(charges => Number.isInteger(charges) && charges >= 0 && charges <= 3))
  assert.ok(s.inventory.every(bag => bag.length <= 2 && bag.every(item => items.includes(item))))
  assert.ok(s.dice.length <= boardLimit)
  assert.ok(s.queue.length <= pendingQueueLimit)
  const inFlight = [...s.dice, ...s.queue, ...(s.rolling ? [s.rolling] : [])].filter(die => die.slot >= 0)
  assert.equal(inFlight.length, new Set(inFlight.map(die => `${die.side}:${die.slot}`)).size)
  assert.ok(inFlight.every(die => s.spent[die.side].includes(die.slot) && s.trays[die.side][die.slot] === die.element))
  assert.ok(s.trays.every((tray, side) => tray.length <= trayLimit && s.spent[side].length === new Set(s.spent[side]).size))
  assert.ok(s.dice.every(die => die.expires > s.elapsed && die.expires <= s.elapsed + 10_000 &&
    die.rolled >= 1 && die.rolled <= 6 && die.value > 0 && die.value <= die.rolled))
  assert.ok(s.events.length <= 16)
  assert.ok(s.events.every((event, index) => !index || event.id === s.events[index - 1].id + 1))
  assert.equal(s.wager !== null, s.phase === 'wager')
  for (const [index, gem] of s.gems.entries()) {
    const budget = Math.min(10, Math.max(0, Math.floor((s.elapsed - 10_000 * index) / 1000)))
    assert.ok(gem.control.every(time => Number.isInteger(time) && time >= 0) && gem.control[0] + gem.control[1] <= budget)
    if (index < s.segment || (index === s.segment && s.phase !== 'play')) {
      const expected = gemGrade(gem.control)
      assert.equal(gem.winner, expected.winner)
      assert.equal(gem.grade, expected.grade)
      assert.equal(gem.purity, expected.purity)
      assert.ok(gem.damage <= gemDamage(gem))
    }
  }
}

function duel(seed: number, difficulty: Difficulty, style: 'casual'|'veteran') {
  const tableRng = seeded(seed * 23 + 5)
  const cpu = createCpu(difficulty, seeded(seed * 101 + 71))
  const player = simulatedPlayer(style, seeded(seed * 71 + 29))
  const s = createGame([defaultTray, defaultTray], tableRng, [['charm', 'potion'], ['charm', 'potion']])
  let wagers = 0
  for (let frame = 0; frame < 36_000; frame++) {
    advance(s, 50, tableRng)
    if (s.phase === 'over') break
    if (s.wager) wagers++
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
  return { winner: s.winner, wagers, round: s.round }
}

test('seeded complete knockouts remain winnable even on the strongest CPU', context => {
  const trials = 40
  const seeds = Array.from({ length: trials }, (_, index) => index + 1)
  const simulate = (difficulty: Difficulty, player: 'casual'|'veteran') =>
    seeds.map(seed => duel(seed, difficulty, player))
  const all = [simulate('easy', 'casual'), simulate('normal', 'casual'), simulate('hard', 'casual'), simulate('hard', 'veteran')]
  const [easy, normal, hard, veteran] = all.map(matches => matches.filter(match => match.winner === 0).length)
  assert.ok(all.every(matches => matches.some(match => match.wagers > 0 && match.round > 1)))
  context.diagnostic(`Player knockouts out of ${trials}: casual Easy ${easy}, Normal ${normal}, Hard ${hard}; veteran Hard ${veteran}.`)
  assert.ok(easy >= 26 && easy > normal)
  assert.ok(normal > hard + 3)
  assert.ok(hard <= 9 && veteran > hard + 1)
  assert.ok(veteran > 0 && veteran < trials)
})

test('Hard conserves a finite tray ahead and selects the legal immediate counter', () => {
  const s = createGame([defaultTray, defaultTray], six)
  const cpu = createCpu('hard', six)
  assert.ok(act(s, 1, { type: 'throw', slot: 2 }))
  advance(s, 650, six)
  cpu(s, 500)
  assert.equal(Boolean(s.rolling), false)
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }))
  advance(s, 1300, six)
  cpu(s, 500)
  assert.equal(s.rolling?.element, 'water')
  assert.equal(s.rolling?.rolled, null)
  advance(s, 1300, six)
  assert.equal(s.dice.at(-1)?.rolled, 6)
  assert.equal(s.dice.find(die => die.side === 0)?.value, 5)
})
