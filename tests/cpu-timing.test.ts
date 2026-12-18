import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createCpu } from '../src/cpu'
import { act, advance, createGame } from '../src/engine'
import { defaultTray } from '../src/types'

const six = () => 0.99
const genericTray = ['generic', ...defaultTray.slice(1)] as const

test('Normal waits for countdown one, then readies a single Generic opening die', () => {
  const state = createGame([defaultTray, [...genericTray]], six)
  const cpu = createCpu('normal', six)
  cpu(state, 300, 2700)
  assert.equal(Boolean(state.rolling), false)
  cpu(state, 750, 1950)
  assert.equal(Boolean(state.rolling), false)
  cpu(state, 1000, 950)
  assert.equal(state.rolling?.side, 1)
  assert.equal(state.rolling?.element, 'generic')
  assert.equal(state.elapsed, 0)
  cpu(state, 1000, 950)
  cpu(state, 1000)
  assert.equal(state.spent[1].length, 1)
  assert.equal(state.queue.length, 0)
})

test('Normal reserves behind the player and answers an exposed elemental counter promptly', () => {
  const reserved = createGame([defaultTray, [...genericTray]], six)
  const duringCountdown = createCpu('normal', six)
  assert.ok(act(reserved, 0, { type: 'throw', slot: 1 }, six))
  duringCountdown(reserved, 50, 2700)
  assert.equal(reserved.rolling?.side, 0)
  assert.equal(reserved.queue.filter((entry) => entry.side === 1).length, 1)

  const live = createGame([defaultTray, defaultTray], six)
  const cpu = createCpu('normal', six)
  assert.ok(act(live, 0, { type: 'throw', slot: 1 }, six))
  advance(live, 650, six)
  cpu(live, 50)
  assert.equal(live.rolling?.side, 1)
  assert.equal(live.rolling?.element, 'water')
})

test('Normal holds a durable lead instead of exhausting the tray into empty opposition', () => {
  const state = createGame([defaultTray, [...genericTray]], six)
  const cpu = createCpu('normal', six)
  cpu(state, 50)
  advance(state, 650, six)
  for (let frame = 0; frame < 60; frame++) {
    advance(state, 50, six)
    cpu(state, 50)
  }
  assert.equal(state.spent[1].length, 1)
  assert.equal(state.rolling, null)
  advance(state, 8000, six)
  cpu(state, 8000)
  assert.equal(state.spent[1].length, 1, 'a quiet opponent does not draw another die after the opener expires')
})

test('Normal may wait through countdown when the CPU hand has no safe Generic opener', () => {
  const state = createGame([defaultTray, defaultTray], six)
  const cpu = createCpu('normal', six)
  cpu(state, 3000, 100)
  assert.equal(state.spent[1].length, 0)
  advance(state, 1700, six)
  cpu(state, 50)
  assert.equal(state.spent[1].length, 1)
})

test('Normal uses Potion at half health but waits for a heal gem', () => {
  const state = createGame([defaultTray, defaultTray], six, [[], ['potion']])
  const cpu = createCpu('normal', six)
  state.hp[1] = 50
  state.gems[0].reward = 'heal'
  cpu(state, 500)
  assert.equal(state.hp[1], 50)
  assert.deepEqual(state.inventory[1], ['potion'])
  state.gems[0].reward = 'damage'
  cpu(state, 50)
  assert.equal(state.hp[1], 70)
  assert.deepEqual(state.inventory[1], [])
})

test('Normal considers a favorable wager for three seconds before choosing', () => {
  for (const [throwAt, expected] of [[0, 'winner-turn'], [2800, undefined]] as const) {
    const state = createGame([defaultTray, defaultTray], six)
    state.gems[0].reward = 'wager'
    advance(state, throwAt, six)
    assert.ok(act(state, 1, { type: 'throw', slot: 1 }, six))
    advance(state, 10_000 - throwAt, () => 0.4)
    assert.equal(state.wager?.target, 10)
    const cpu = createCpu('normal', six)
    cpu(state, 2999)
    assert.equal(state.wager?.phase, 'offer')
    cpu(state, 1)
    assert.equal(state.wager?.phase, expected)
  }
})

test('the CPU uses the shorter Charm first to make space for the next prize', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    const s = createGame([defaultTray, defaultTray], six, [[], ['charm', 'charm']])
    s.charmReserve = [[], [null, 1]]
    act(s, 0, {type:'throw',slot:1}, six)
    advance(s, 650, six)
    const cpu = createCpu(level, six)
    cpu(s, level === 'easy' ? 950 : 50)
    assert.equal(s.charmSlot[1], 1, level)
    assert.equal(s.charm[1], 1)
    if (level === 'easy') cpu(s, 3000)
    advance(s, 650, () => 0)
    assert.deepEqual(s.inventory[1], ['charm'])
    assert.equal(s.charm[1], 0)
    assert.ok(act(s, 1, {type:'use', slot:0}))
    assert.equal(s.charm[1], 3)
  }
})

test('Charm ties preserve slot order and never point at a different item', () => {
  for (const reserve of [[1,1], [1,2], [2,null], [null,null]]) {
    const s = createGame([defaultTray, defaultTray], six, [[], ['charm', 'charm']])
    s.charmReserve = [[], reserve]
    createCpu('easy', six)(s, 950)
    assert.equal(s.charmSlot[1], 0)
  }
  const s = createGame([defaultTray, defaultTray], six, [[], ['feather', 'charm']])
  createCpu('easy', six)(s, 950)
  assert.equal(s.charmSlot[1], 1)
})
