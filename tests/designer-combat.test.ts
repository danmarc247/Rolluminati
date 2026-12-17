import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createGame, scores } from '../src/engine'
import { boardLimit, defaultTray, roundDuration, segmentDuration } from '../src/types'
import type { Item, Reward } from '../src/types'

const six = () => 0.99
const one = () => 0.01

function rewardAt(state: ReturnType<typeof createGame>, index: number, reward: Reward) {
  const prior = state.gems.findIndex((gem) => gem.reward === reward)
  const displaced = state.gems[index]
  state.gems[index] = state.gems[prior]
  state.gems[prior] = displaced
}

test('holding a weaker die can reclaim control after expiry without spending another slot', () => {
  const state = createGame([['water'], ['generic']], six)
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }))
  advance(state, 650, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 9349, one)
  assert.deepEqual(scores(state), [1, 6])
  assert.deepEqual(state.gems[0].control, [0, 9])
  assert.deepEqual(state.hp, [100, 100], 'even a large pip lead deals no early damage')

  advance(state, 1, six)
  assert.deepEqual(state.gems[0].control, [0, 10])
  assert.deepEqual(state.hp, [77, 100])
  advance(state, 650, six)
  assert.deepEqual(scores(state), [1, 0])
  assert.deepEqual(state.gems[1].control, [0, 0], 'expiry can flip the lead between samples')
  advance(state, 350, six)
  assert.deepEqual(state.gems[1].control, [1, 0])
  assert.deepEqual(state.spent, [[0], [0]])
})

test('Counter grant falls back to all five elementals when the reserve has only Generic', () => {
  const granted = new Set<string>()
  for (let index = 0; index < 5; index++) {
    const state = createGame([defaultTray, Array<'generic'>(8).fill('generic')], six)
    rewardAt(state, 0, 'grant-counter')
    assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
    advance(state, 650, six)
    advance(state, segmentDuration - 650, () => (index + 0.5) / 5)
    assert.deepEqual(state.hp, [100, 77])
    assert.equal(state.trays[0].length, 9)
    granted.add(state.trays[0][8])
  }
  assert.deepEqual(granted, new Set(['water', 'fire', 'grass', 'ground', 'electric']))
})

test('an empty board and two spent trays do not skip the remaining gems', () => {
  const state = createGame([['generic'], ['generic']], six)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }))
  advance(state, 12_000, six)
  assert.deepEqual(state.dice, [])
  assert.deepEqual(state.spent, [[0], [0]])
  assert.equal(state.round, 1)
  assert.equal(state.phase, 'play')
  advance(state, roundDuration - 12_001, six)
  assert.equal(state.segment, 5)
  assert.equal(state.elapsed, roundDuration - 1)
  advance(state, 1, six)
  assert.equal(state.round, 2)
  assert.equal(state.elapsed, 0)
  assert.deepEqual(state.spent, [[], []])
})

test('Void clears a full board including Generic and preserves spent slots', () => {
  const tray = Array<'generic'>(8).fill('generic')
  const state = createGame([tray, tray], six, [['void'], []])
  // Seed the defensive cap directly. The current landing cadence with exact expiry
  // cannot naturally fit ten simultaneously live ordinary dice.
  for (let index = 0; index < boardLimit; index++) {
    const side = index % 2 === 0 ? 0 : 1
    const slot = Math.floor(index / 2)
    state.spent[side].push(slot)
    state.dice.push({ id: index + 1, side, slot, element: 'generic', rolled: 1, value: 1, expires: 10_000 })
  }
  assert.ok(act(state, 0, { type: 'use', slot: 0 }))
  advance(state, state.rolling!.duration - 1, six)
  assert.equal(state.dice.length, boardLimit)
  advance(state, 1, six)
  assert.deepEqual(state.dice, [])
  assert.deepEqual(state.spent, [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4]])
  assert.deepEqual(state.inventory[0], [])
  assert.equal(state.events.at(-1)?.amount, boardLimit)
})

test('the last ordinary hit either ends the fight or resets only after automatic Feather', () => {
  for (const revives of [false, true]) {
    const items: Item[] = revives ? ['feather'] : []
    const state = createGame([defaultTray, defaultTray], six, [[], items])
    rewardAt(state, 5, 'damage')
    advance(state, 50_000, six)
    state.hp[1] = 3
    assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
    advance(state, 9999, six)
    assert.deepEqual(state.hp, [100, 3])
    advance(state, 1, six)
    assert.equal(state.events.find(({ kind }) => kind === 'hit')?.amount, 3, 'overkill is capped at actual HP lost')
    assert.deepEqual(state.inventory[1], [])
    if (revives) {
      assert.deepEqual(state.hp, [100, 10])
      assert.equal(state.winner, null)
      assert.equal(state.round, 2)
      assert.equal(state.elapsed, 0)
      assert.deepEqual(state.events.slice(-2).map(({ kind }) => kind), ['item', 'round'])
    } else {
      assert.deepEqual(state.hp, [100, 0])
      assert.equal(state.winner, 0)
      assert.equal(state.phase, 'over')
      assert.equal(state.round, 1)
      assert.equal(state.elapsed, roundDuration)
    }
  }
})
