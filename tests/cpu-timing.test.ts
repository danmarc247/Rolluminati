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

test('Hard lets a healing gem land before spending a Potion that would overflow', () => {
  const state = createGame([defaultTray, defaultTray], six, [[], ['potion']])
  state.hp[1] = 80
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  assert.ok(act(state, 1, {type:'throw', slot:0}, six))
  advance(state, 9200, six)
  const cpu = createCpu('hard', six)
  cpu(state, 50)
  assert.deepEqual(state.inventory[1], ['potion'])
  advance(state, 800, six)
  cpu(state, 50)
  assert.equal(state.hp[1], 96)
  assert.deepEqual(state.inventory[1], ['potion'])
  // A later wound can now use all twenty points.
  state.hp[1] = 76
  cpu(state, 50)
  assert.equal(state.hp[1], 96)
  assert.deepEqual(state.inventory[1], [])
})

test('Hard still drinks when both heals fit, the heal is lost, or survival requires it', () => {
  for (const [hp, lost] of [[64,false],[80,true],[1,false]] as const) {
    const state = createGame([defaultTray, defaultTray], six, [[], ['potion']])
    state.gems[0].reward = 'heal'
    state.hp[1] = hp
    if (lost) {
      assert.ok(act(state, 0, {type:'throw', slot:0}, six))
      advance(state, 7000, six)
    }
    createCpu('hard', six)(state, 50)
    assert.equal(state.hp[1], hp + 20)
    assert.deepEqual(state.inventory[1], [])
  }
})

test('Hard preserves the value of a full Potion across final healing samples', () => {
  // Nine samples are known. With no active dice the last sample is neutral.
  // Check all possible splits including ties, losing gems and neutral time.
  for (let player = 0; player <= 9; player++) {
    for (let rival = 0; rival <= 9 - player; rival++) {
      for (let hp = 64; hp <= 80; hp++) {
        const s = createGame([defaultTray, defaultTray], six, [[], ['potion']])
        s.hp[1] = hp
        s.elapsed = 9990
        s.gems[0].reward = 'heal'
        s.gems[0].control = [player, rival]
        const baseline = structuredClone(s)
        advance(baseline, 10, six)
        createCpu('hard', six)(s, 50)
        advance(s, 10, six)
        const reserve = s.inventory[1].includes('potion') ? 20 : 0
        assert.equal(s.hp[1] + reserve, baseline.hp[1] + 20,
          'HP ' + hp + ', control ' + player + '–' + rival)
      }
    }
  }
})
