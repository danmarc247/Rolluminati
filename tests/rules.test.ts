import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, beats, createGame, potionHealing, scores } from '../src/engine'
import { boardLimit, defaultTray } from '../src/types'
import type { Reward } from '../src/types'

const zero = () => 0
const six = () => .99

test('samples use the board at whole seconds, award purity grades, and ignore pip ties', () => {
  const state = createGame([defaultTray, defaultTray], six)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 999, six)
  assert.deepEqual(state.gems[0].control, [0, 0])
  advance(state, 1, six)
  assert.deepEqual(state.gems[0].control, [1, 0])
  advance(state, 3700, six)
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }))
  advance(state, 5300, six)
  // The roll lands exactly at 6000ms after that sample is taken.
  assert.deepEqual(state.gems[0].control, [6, 0])
  assert.equal(state.gems[0].purity, .6)
  assert.equal(state.gems[0].grade, 'refined')
  assert.equal(state.gems[0].score, 3)
  assert.deepEqual(state.hp, [100, 89])
  assert.deepEqual(scores(state), [6, 6])
})

test('an earned tie harms both sides and an empty tie harms neither', () => {
  const equal = createGame([defaultTray, defaultTray], six)
  equal.gems[0].reward = 'wager'
  advance(equal, 1000)
  assert.ok(act(equal, 0, { type: 'throw', slot: 0 }))
  advance(equal, 4300, zero)
  assert.ok(act(equal, 1, { type: 'throw', slot: 0 }))
  advance(equal, 4700, six)
  assert.deepEqual(equal.gems[0].control, [4, 4])
  assert.equal(equal.gems[0].tied, true)
  assert.equal(equal.gems[0].purity, .5)
  assert.equal(equal.gems[0].winner, null)
  assert.equal(equal.wager, null)
  assert.deepEqual(equal.hp, [96, 96])
  const empty = createGame([defaultTray, defaultTray], six)
  advance(empty, 10_000)
  assert.equal(empty.gems[0].tied, false)
  assert.equal(empty.gems[0].grade, 'contested')
  assert.deepEqual(empty.hp, [100, 100])
})

test('grant gems append usable slots and counter only against unspent elemental dice', () => {
  for (const reward of ['grant-generic','grant-random','grant-counter'] satisfies Reward[]) {
    const state = createGame([defaultTray, ['water','fire','fire','fire','generic','generic','fire','fire']], six)
    state.gems[0].reward = reward
    assert.ok(act(state, 1, { type:'throw', slot:0 }))
    advance(state, 650, zero)
    assert.ok(act(state, 0, { type:'throw', slot:0 }))
    advance(state, 9350, () => .5)
    assert.equal(state.gems[0].winner, 0)
    const granted = state.trays[0][8]
    if (reward === 'grant-generic') assert.equal(granted, 'generic')
    if (reward === 'grant-random') assert.notEqual(granted, 'generic')
    if (reward === 'grant-counter') assert.ok(beats(granted, 'fire'))
    assert.equal(state.events.find(event => event.kind === 'grant')?.amount, 8)
    assert.ok(act(state, 0, { type:'throw', slot:8 }))
  }
})

test('healing rewards deal ordinary grade damage and cap the owner at 100 HP', () => {
  const state = createGame([defaultTray, defaultTray], six)
  state.gems[0].reward = 'heal'
  state.hp[0] = 94
  assert.ok(act(state, 0, { type:'throw', slot:0 }))
  advance(state, 10_000, six)
  assert.equal(state.gems[0].grade, 'mythic')
  assert.deepEqual(state.hp, [100, 77])
  assert.equal(state.events.find(event => event.kind === 'heal')?.amount, 6)
})

test('a lethal Heal hit restores the victim to 2 HP when no Feather revives them first', () => {
  for (const feather of [false, true]) {
    const state = createGame([defaultTray, defaultTray], six, [[], feather ? ['feather'] : []])
    state.gems[0].reward = 'heal'
    state.hp = [90, 1]
    assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
    advance(state, 10_000, six)
    assert.equal(state.phase, 'play')
    assert.equal(state.winner, null)
    assert.deepEqual(state.hp, [100, feather ? 10 : 2])
    assert.deepEqual(state.inventory[1], [])
    assert.equal(state.gems[0].damage, 1)
    assert.deepEqual(state.events.slice(-3).map(({ kind, side, amount }) => [kind, side, amount]), [
      ['heal', 0, 10],
      ['hit', 0, 1],
      feather ? ['item', 1, 10] : ['heal', 1, 2],
    ])
  }
})

test('a tied Heal still deals ordinary tie damage and allows a knockout', () => {
  const state = createGame([defaultTray, defaultTray], six)
  state.gems[0].reward = 'heal'
  state.gems[0].control = [3, 3]
  state.elapsed = 9_999
  state.hp = [4, 5]
  advance(state, 1, six)
  assert.equal(state.gems[0].damage, 4)
  assert.deepEqual(state.hp, [0, 1])
  assert.equal(state.phase, 'over')
  assert.equal(state.winner, 1)
})

test('a crowded board spends a die that cannot land without overflowing', () => {
  const neutral = Array<'generic'>(8).fill('generic')
  const s = createGame([neutral, neutral], six)
  for (let index = 0; index < boardLimit; index++) {
    const side = index % 2 === 0 ? 0 : 1
    const slot = Math.floor(index / 2)
    s.spent[side].push(slot)
    s.dice.push({ id:index + 1, side, slot, element:'generic', rolled:3, value:3, expires:10_000 })
  }
  assert.ok(act(s, 0, { type:'throw', slot:5 }))
  advance(s, 1300, six)
  assert.equal(s.dice.length, boardLimit)
  assert.equal(s.spent[0].includes(5), true)
  assert.equal(s.events.some(event => event.kind === 'throw'), false)
})

test('Potion preview matches the applied heal at every playable HP on either side', () => {
  for (const side of [0,1] as const) {
    for (let hp = 1; hp <= 100; hp++) {
      const state = createGame([defaultTray, defaultTray], six, [['potion'], ['potion']])
      state.hp[side] = hp
      const amount = potionHealing(hp)
      assert.equal(amount, Math.min(20, 100 - hp))
      assert.equal(act(state, side, {type:'use', slot:0}), hp < 100)
      assert.equal(state.hp[side], hp + amount)
      assert.equal(state.inventory[side].length, hp === 100 ? 1 : 0)
    }
  }
})
