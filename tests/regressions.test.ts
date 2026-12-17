import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { defaultTray } from '../src/types'

const one = () => 0
const six = () => .99
const setup = () => createGame([defaultTray, defaultTray], six)

test('final-gem wager freezes pending animation and permanently retires the old round', () => {
  const state = setup()
  state.gems[5].reward = 'wager'
  advance(state, 57_000, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 7 }))
  advance(state, 2500, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 6 }))
  advance(state, 900, one)
  assert.equal(state.phase, 'wager')
  assert.equal(state.round, 1)
  assert.equal(state.elapsed, 60_000)
  assert.deepEqual(state.spent[0], [7, 6])
  assert.equal(state.rolling?.remain, 800)
  const frozen = structuredClone(state)
  advance(state, 90_000, one)
  assert.deepEqual(state, frozen)
  assert.ok(act(state, 0, { type: 'cash-out' }, six))
  assert.equal(state.phase, 'play')
  assert.equal(state.round, 2)
  assert.equal(state.elapsed, 0)
  assert.deepEqual(state.dice, [])
  assert.deepEqual(state.spent, [[], []])
  assert.equal(state.rolling, null)
  assert.ok(act(state, 0, { type: 'throw', slot: 7 }))
})

test('elapsed time and awarded results are stable across uneven slices', () => {
  const direct = setup()
  direct.gems[5].reward = 'damage'
  advance(direct, 57_000, one)
  act(direct, 0, { type: 'throw', slot: 0 })
  advance(direct, 1000, one)
  act(direct, 1, { type: 'throw', slot: 0 })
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
  assert.equal(sliced.round, 2)
  assert.equal(sliced.elapsed, 12_750)
})

test('a roll whose animation exactly meets a wager boundary lands once after the offer', () => {
  const state = setup()
  state.gems[0].reward = 'wager'
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 8700, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 1 }))
  advance(state, 1300, six)
  assert.equal(state.wager?.phase, 'offer')
  assert.equal(state.rolling?.remain, 0)
  assert.ok(act(state, 0, { type: 'cash-out' }, six))
  advance(state, .5, six)
  assert.deepEqual(state.dice.map(die => die.slot), [0, 1])
  assert.deepEqual(state.gems[1].control, [0, 0])
  advance(state, 999.5, six)
  assert.deepEqual(state.gems[1].control, [1, 0])
})

test('an active die at exact expiry can supply its final sample but never reopens its slot', () => {
  const state = setup()
  advance(state, 1700)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 11_299, six)
  assert.equal(state.elapsed, 12_999)
  assert.equal(state.dice.length, 1)
  assert.equal(state.dice[0].expires, 13_000)
  advance(state, 1, six)
  assert.deepEqual(state.dice, [])
  assert.deepEqual(state.gems[1].control, [3, 0])
  assert.equal(act(state, 0, { type: 'throw', slot: 0 }), false)
})
