import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createCpu, createGame, scores } from '../src/engine'
import { defaultTray, items, traySize } from '../src/types'
import type { State } from '../src/types'

const one = () => 0
const six = () => 0.99
const setup = (startingItems: State['inventory'] = [[], []]) =>
  createGame([defaultTray, defaultTray], one, startingItems)

test('a final-gem wager freezes combat and carries the remaining cooldown into the next round', () => {
  const state = setup()
  state.gems[5].reward = 'wager'
  advance(state, 59_000, one)
  assert.ok(act(state, 0, { type: 'throw', slot: 7 }, six))
  advance(state, 3_000, one)
  assert.equal(state.phase, 'wager')
  assert.equal(state.round, 1)
  assert.equal(state.elapsed, 60_000)
  assert.equal(state.wager?.left, 6_000)
  assert.equal(state.dice[0].expires, 69_000)
  assert.equal(act(state, 0, { type: 'throw', slot: 6 }, six), false)
  advance(state, 7_000, one)
  assert.equal(state.phase, 'play')
  assert.equal(state.round, 2)
  assert.equal(state.elapsed, 1_000)
  assert.equal(state.dice[0].expires, 9_000)
  advance(state, 7_999, one)
  assert.equal(act(state, 0, { type: 'throw', slot: 7 }, six), false)
  advance(state, 1, one)
  assert.ok(act(state, 0, { type: 'throw', slot: 7 }, six))
})

test('elapsed time is stable whether advanced in uneven frame slices or a single update', () => {
  const direct = setup()
  direct.gems[5].reward = 'wager'
  advance(direct, 57_000, one)
  act(direct, 0, { type: 'throw', slot: 0 }, six)
  advance(direct, 1_000, one)
  act(direct, 1, { type: 'throw', slot: 0 }, one)
  const sliced = structuredClone(direct)

  const total = 14_750
  advance(direct, total, one)
  let remaining = total
  for (let frame = 0; remaining > 0; frame++) {
    const delta = Math.min(remaining, 7 + (frame * 13) % 46)
    advance(sliced, delta, one)
    remaining -= delta
  }
  assert.deepEqual(sliced, direct)
})

test('rejected item actions preserve inventory, and using a potion near full health caps healing', () => {
  const state = setup([['potion', 'void'], ['charm', 'charm']])
  assert.equal(act(state, 0, { type: 'use', slot: 0 }), false)
  assert.equal(act(state, 0, { type: 'use', slot: 1 }), false)
  assert.deepEqual(state.inventory[0], ['potion', 'void'])
  state.hp[0] = 97
  assert.ok(act(state, 0, { type: 'use', slot: 0 }))
  assert.equal(state.hp[0], 100)
  assert.equal(state.events.at(-1)?.amount, 3)
  assert.ok(act(state, 1, { type: 'use', slot: 0 }))
  assert.equal(act(state, 1, { type: 'use', slot: 0 }), false)
  assert.equal(state.charm[1], 3)
  assert.deepEqual(state.inventory[1], ['charm'])
})

test('banking a wager item respects the two-slot limit', () => {
  for (const full of [false, true]) {
    const inventory: State['inventory'] = full ? [['void', 'feather'], []] : [['void'], []]
    const state = setup(inventory)
    state.gems[0].reward = 'wager'
    act(state, 0, { type: 'throw', slot: 0 }, six)
    advance(state, 10_000, () => 0.5)
    assert.equal(state.wager?.prize, 'potion')
    assert.ok(act(state, 0, { type: 'roll' }, one))
    assert.ok(act(state, 0, { type: 'hold' }, one))
    assert.equal(state.wager, null)
    assert.deepEqual(state.inventory[0], full ? inventory[0] : ['void', 'potion'])
    assert.equal(state.events.some(event => event.kind === 'prize'), !full)
  }
})

test('a seeded CPU match advances across rounds without releasing invalid dice or HP', () => {
  let seed = 246_813_579
  const rng = () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / 2 ** 32
  }
  const state = createGame([defaultTray, defaultTray], rng, [['charm', 'feather'], ['feather', 'feather']])
  state.gems[0].reward = 'wager'
  const cpu = createCpu('normal', rng)
  let rounds = 0
  let wagers = 0

  for (let frame = 0; frame < 5_000 && state.phase !== 'over'; frame++) {
    const elapsed = 50 + Math.floor(rng() * 200)
    if (frame % 14 === 0 && state.phase === 'play') {
      act(state, 0, { type: 'throw', slot: Math.floor(rng() * traySize) }, rng)
    }
    if (state.wager?.turn === 0) act(state, 0, { type: 'roll' }, rng)
    if (state.phase === 'wager') wagers++
    advance(state, elapsed, rng)
    cpu(state, elapsed)
    rounds = state.round
    assert.ok(state.elapsed >= state.segment * 10_000 && state.elapsed <= (state.segment + 1) * 10_000)
    assert.ok(state.hp.every(hp => Number.isInteger(hp) && hp >= 0 && hp <= 100))
    assert.ok(state.charm.every(charges => Number.isInteger(charges) && charges >= 0 && charges <= 3))
    assert.ok(state.inventory.every(bag => bag.length <= 2 && bag.every(item => items.includes(item))))
    assert.ok(state.gems.every(gem => gem.control.every(time => time >= 0) && gem.control[0] + gem.control[1] <= 10_000))
    assert.equal(state.dice.length, new Set(state.dice.map(die => die.side + ':' + die.slot)).size)
    assert.ok(state.dice.every(die => die.expires > state.elapsed && die.expires <= state.elapsed + 10_000 &&
      die.slot >= 0 && die.slot < traySize && die.element === state.trays[die.side][die.slot] &&
      die.rolled >= 1 && die.rolled <= 6 && die.value >= 0 && die.value <= die.rolled))
    assert.ok(scores(state).every(score => score >= 0 && score <= traySize * 6))
    assert.ok(state.events.length <= 16)
    assert.ok(state.events.every((event, index) => !index || event.id > state.events[index - 1].id))
    assert.equal(state.wager !== null, state.phase === 'wager')
  }
  assert.ok(rounds > 1)
  assert.ok(wagers > 0)
})
