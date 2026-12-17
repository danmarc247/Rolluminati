import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, beats, createCpu, createGame, scores } from '../src/engine'
import { defaultTray, traySize } from '../src/types'
import type { Element, Pair } from '../src/types'

const zero = () => 0
const six = () => 0.99
const trays: Pair<Element[]> = [defaultTray, defaultTray]

test('all five element counters form a single directed cycle', () => {
  const cycle: Element[] = ['water', 'fire', 'grass', 'ground', 'electric']
  cycle.forEach((element, index) => {
    assert.deepEqual(cycle.filter(target => beats(element, target)), [cycle[(index + 1) % cycle.length]])
  })
})

test('counters stack on the newest opposing die and slots reopen exactly at expiry', () => {
  const s = createGame([['water', 'water'], ['fire', 'fire']], zero)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  act(s, 1, { type: 'throw', slot: 1 }, six)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  act(s, 0, { type: 'throw', slot: 1 }, six)
  assert.deepEqual(s.dice.slice(0, 2).map(die => die.value), [6, 4])
  advance(s, 9999, zero)
  assert.equal(act(s, 0, { type: 'throw', slot: 0 }, six), false)
  advance(s, 1, zero)
  assert.deepEqual(scores(s), [0, 0])
  assert.equal(act(s, 0, { type: 'throw', slot: 0 }, six), true)
})

test('the eighth slot is playable and the next slot is out of bounds', () => {
  const s = createGame(trays, zero)
  assert.equal(traySize, 8)
  assert.equal(s.gems.length, 6)
  assert.ok(act(s, 0, { type: 'throw', slot: 7 }, zero))
  assert.equal(act(s, 0, { type: 'throw', slot: 8 }, zero), false)
})

test('control accrues only for the leader, including across expirations mid-segment', () => {
  const s = createGame(trays, zero)
  advance(s, 2000, zero)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 4000, zero)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 4000, zero)
  assert.deepEqual(s.gems[0].control, [4000, 0])
  assert.deepEqual(s.hp, [100, 94])
  advance(s, 10_000, zero)
  assert.deepEqual(s.gems[1].control, [0, 4000])
  assert.deepEqual(s.hp, [94, 94])
})

test('a late die keeps the remainder of its lifespan when a new round starts', () => {
  const s = createGame(trays, zero)
  advance(s, 59_000, zero)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 1000, zero)
  assert.equal(s.round, 2)
  assert.equal(s.elapsed, 0)
  assert.deepEqual(s.hp, [100, 99])
  assert.equal(s.dice[0].expires, 9000)
  advance(s, 9000, zero)
  assert.deepEqual(s.dice, [])
})

test('owner bust hands a fresh wager to the opponent and timeout banks the prize', () => {
  const s = createGame(trays, six)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 10_000, () => 0.5)
  assert.equal(s.wager?.prize, 'potion')
  assert.equal(act(s, 1, { type: 'roll' }, six), false)
  for (let i = 0; i < 3; i++) act(s, 0, { type: 'roll' }, six)
  assert.equal(s.wager?.turn, 1)
  assert.deepEqual(s.wager?.rolls, [])
  act(s, 1, { type: 'roll' }, six)
  advance(s, 8500, zero)
  assert.equal(s.phase, 'play')
  assert.equal(s.elapsed, 10_500)
  assert.deepEqual(s.inventory[1], ['potion'])
  assert.ok(act(s, 1, { type: 'use', slot: 0 }))
  assert.equal(s.hp[1], 100)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 9500, () => 0.5)
  assert.deepEqual(s.inventory[1], [])
  assert.equal(s.hp[1], 87)
})

test('double damage can end the match and freeze future actions', () => {
  const s = createGame(trays, () => 0.7)
  for (let i = 0; i < 4; i++) {
    act(s, 0, { type: 'throw', slot: 0 }, six)
    advance(s, 10_000, zero)
  }
  assert.equal(s.winner, 0)
  assert.equal(s.phase, 'over')
  assert.equal(s.hp[1], 0)
  assert.equal(act(s, 1, { type: 'throw', slot: 0 }, six), false)
  advance(s, 50_000, zero)
  assert.equal(s.elapsed, 40_000)
})

test('CPU selects available counters on hard and events retain increasing IDs', () => {
  const s = createGame(trays, zero)
  const cpu = createCpu('hard', zero)
  act(s, 0, { type: 'throw', slot: 1 }, six)
  cpu(s, 1000)
  assert.deepEqual(scores(s), [5, 1])
  for (let i = 0; i < 100; i++) {
    advance(s, 250, zero)
    cpu(s, 250)
  }
  assert.equal(s.events.length, 16)
  assert.deepEqual(s.events.map(entry => entry.id), Array.from({ length: 16 }, (_, index) => s.events[0].id + index))
})

test('equal control time awards neither player the gem', () => {
  const s = createGame(trays, zero)
  act(s, 0, { type: 'throw', slot: 0 }, zero)
  advance(s, 5000, zero)
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 5000, zero)
  assert.deepEqual(s.gems[0].control, [5000, 5000])
  assert.equal(s.gems[0].winner, null)
  assert.deepEqual(s.hp, [100, 100])
})

test('healing is applied to the claimant and capped at starting HP', () => {
  const s = createGame(trays, () => 0.6)
  s.hp = [95, 100]
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 10_000, zero)
  assert.deepEqual(s.hp, [100, 86])
  assert.ok(s.events.some(entry => entry.kind === 'heal' && entry.amount === 5))
})

test('charm floors three throws, void clears the board, and feather revives once', () => {
  const s = createGame(trays, zero, [['charm', 'void'], ['feather']])
  assert.equal(act(s, 1, { type: 'use', slot: 0 }), false)
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  for (let slot = 0; slot < 4; slot++) assert.ok(act(s, 0, { type: 'throw', slot }, zero))
  assert.deepEqual(s.dice.map(die => die.value), [3, 3, 3, 1])
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  assert.deepEqual(s.dice, [])
  s.hp[1] = 4
  assert.ok(act(s, 0, { type: 'throw', slot: 0 }, six))
  advance(s, 10_000, zero)
  assert.equal(s.hp[1], 10)
  assert.equal(s.phase, 'play')
  assert.deepEqual(s.inventory[1], [])
  assert.ok(act(s, 0, { type: 'throw', slot: 0 }, six))
  advance(s, 10_000, zero)
  assert.equal(s.phase, 'over')
})

test('the third wager roll automatically banks a legal total', () => {
  const s = createGame(trays, six)
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 10_000, zero)
  assert.equal(s.wager?.target, 6)
  assert.equal(s.wager?.prize, 'damage')
  for (let i = 0; i < 3; i++) assert.ok(act(s, 0, { type: 'roll' }, zero))
  assert.equal(s.phase, 'play')
  assert.equal(s.hp[1], 75)
})
