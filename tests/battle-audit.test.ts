import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, advance, createGame, scores } from '../src/engine'
import { parseSoloSnapshot } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Element, Item, Pair, Side } from '../src/types'

const die = (value: number) => () => (value - .5) / 6
const six = die(6)
const stableOrder = () => .99

function matchFaces(defender: Element, defenderFace: number, attack: Element, attackFace: number) {
  const state = createGame([[defender], [attack]], stableOrder)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 650, die(defenderFace))
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }))
  advance(state, 1300, die(attackFace))
  return state
}

test('a lone Grass 1 is cleared by any arriving Fire face', () => {
  for (const fire of [1, 2, 3, 4, 5, 6]) {
    const state = matchFaces('grass', 1, 'fire', fire)
    assert.deepEqual(scores(state), [0, fire])
    assert.deepEqual(state.dice.map((active) => active.element), ['fire'])
  }
})

test('against Grass 2, Fire 1 ties and every higher Fire face takes the lead', () => {
  for (const fire of [1, 2, 3, 4, 5, 6]) {
    assert.deepEqual(scores(matchFaces('grass', 2, 'fire', fire)), [1, fire])
  }
})

test('a Generic 1 neither receives nor deals elemental contact damage', () => {
  for (const element of ['fire', 'water', 'grass', 'ground', 'electric'] as const) {
    assert.deepEqual(scores(matchFaces('generic', 1, element, 6)), [1, 6])
    assert.deepEqual(scores(matchFaces(element, 1, 'generic', 6)), [1, 6])
  }
})

test('an exact expiry sample is neutral when pips tie before removal', () => {
  const state = createGame([['water'], ['generic']], stableOrder)
  advance(state, 1700)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 1300, six)
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }))
  advance(state, 10_000, six)
  assert.deepEqual(state.gems[1].control, [0, 0])
  assert.deepEqual(scores(state), [0, 6])
  advance(state, 1000, six)
  assert.deepEqual(state.gems[1].control, [0, 1])
})

test('the attacker knocked out by the landing die cannot strike at an old boundary', () => {
  const state = createGame([['fire'], ['grass', 'grass', 'water']], stableOrder)
  const land = (side: Side, slot: number, face: number) => {
    assert.ok(act(state, side, { type: 'throw', slot }))
    advance(state, state.rolling!.duration, die(face))
  }
  land(1, 0, 4)
  land(1, 1, 1)
  land(0, 0, 1)
  assert.deepEqual(state.dice.map(({ element, value }) => [element, value]), [['grass', 4], ['fire', 1]])
  land(1, 2, 6)
  assert.deepEqual(state.dice.map(({ element, value }) => [element, value]), [['grass', 4], ['water', 6]])
  assert.deepEqual(
    state.events.filter(({ kind }) => kind === 'counter').map(({ side, amount }) => [side, amount]),
    [[0, 0], [1, 0]],
  )
})

test('a die landing between samples contributes ten ticks and its slot stays spent', () => {
  const state = createGame([defaultTray, defaultTray], stableOrder)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  advance(state, 10_649, six)
  assert.equal(state.dice[0]?.expires, 10_650)
  assert.deepEqual(state.gems[0].control, [10, 0])
  assert.deepEqual(state.gems[1].control, [0, 0])
  advance(state, 1, six)
  assert.deepEqual(state.gems[1].control, [0, 0])
  assert.deepEqual(state.dice, [])
  assert.equal(act(state, 0, { type: 'throw', slot: 0 }), false)
})

test('a saved partial Charm keeps its charge and follows its slot when inventory compacts', () => {
  const state = createGame([defaultTray, defaultTray], stableOrder, [['potion', 'charm'], []])
  assert.ok(act(state, 0, { type: 'use', slot: 1 }))
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  assert.ok(act(state, 0, { type: 'throw', slot: 1 }))
  advance(state, 60_000, six)
  assert.equal(state.round, 2)
  assert.deepEqual(state.charm, [0, 0])
  assert.deepEqual(state.charmReserve, [[null, 1], []])

  const save = { state, cast: [0, 1], level: 'easy' }
  const parse = () => parseSoloSnapshot(JSON.stringify(save), 4)
  assert.deepEqual(parse()?.state, state)
  const invalidReserves: Pair<Array<number | null>>[] = [[[1, null], []], [[null, 3], []], [[null, 1, null], []]]
  for (const invalid of invalidReserves) {
    state.charmReserve = invalid
    assert.equal(parse(), null)
  }
  state.charmReserve = [[null, 1], []]
  const restored = parse()!.state
  restored.hp[0] = 90
  assert.ok(act(restored, 0, { type: 'use', slot: 0 }))
  assert.deepEqual(restored.inventory[0], ['charm'])
  assert.deepEqual(restored.charmReserve?.[0], [1])
  assert.ok(act(restored, 0, { type: 'use', slot: 0 }))
  assert.equal(restored.charm[0], 1)
  assert.deepEqual(
    parseSoloSnapshot(JSON.stringify({ ...save, state: restored }), 4)?.state,
    restored,
  )
  assert.ok(act(restored, 0, { type: 'throw', slot: 2 }))
  advance(restored, 150, die(1))
  assert.equal(restored.rolling?.rolled, 3)
  assert.deepEqual(restored.inventory[0], [])
  assert.equal(restored.charm[0], 0)
})

test('simultaneous lethal ties revive eligible fighters before choosing a winner', () => {
  for (const [left, right, hp, winner] of [
    [false, false, [0, 0], 1],
    [true, false, [10, 0], 0],
    [false, true, [0, 10], 1],
    [true, true, [10, 10], null],
  ] as const) {
    const inventory: Pair<Item[]> = [left ? ['feather'] : [], right ? ['feather'] : []]
    const state = createGame([defaultTray, defaultTray], stableOrder, inventory)
    state.hp = [4, 4]
    state.gems[0].control = [3, 3]
    advance(state, 10_000, six)
    assert.deepEqual(state.hp, hp)
    assert.deepEqual(state.inventory, [[], []])
    assert.equal(state.winner, winner)
    assert.equal(state.phase, winner === null ? 'play' : 'over')
    assert.deepEqual(
      state.events.filter(({ item }) => item === 'feather').map(({ side }) => side),
      [left ? 0 : null, right ? 1 : null].filter((side) => side !== null),
    )
  }
})

test('the final wager pays once, revives its target, and then resets the round', () => {
  const state = createGame([defaultTray, defaultTray], stableOrder, [['charm', 'potion'], ['feather']])
  state.hp[1] = 3
  advance(state, 57_000, stableOrder)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  const draws = [six(), 0, 0]
  advance(state, 3_000, () => draws.shift() ?? assert.fail('Unexpected roll while entering wager'))
  assert.equal(state.wager?.target, 6)
  assert.equal(state.wager?.damage, 3)
  assert.ok(act(state, 0, { type: 'wager' }))
  assert.ok(act(state, 0, { type: 'roll' }, six))
  assert.equal(state.winner, null)
  assert.equal(state.phase, 'play')
  assert.equal(state.round, 2)
  assert.equal(state.elapsed, 0)
  assert.deepEqual(state.hp, [100, 10])
  assert.deepEqual(state.inventory, [['charm', 'potion'], []])
  assert.deepEqual(state.events.slice(-3).map(({ kind }) => kind), ['hit', 'item', 'round'])
})

test('RI-009 Void clears the field and spends its item only before the final reset', () => {
  for (const remaining of [1301,1300,1000]) {
    const s = createGame([defaultTray,defaultTray],six,[['void'],[]])
    ;[s.gems[0].reward,s.gems[5].reward] = [s.gems[5].reward,s.gems[0].reward]
    advance(s,50000,six)
    act(s,1,{type:'throw',slot:0},six)
    advance(s,10000-remaining,six)
    assert.equal(act(s,0,{type:'use',slot:0},six),true)
    assert.deepEqual(s.inventory[0],['void'])
    advance(s,remaining,six)
    assert.equal(s.round,2)
    assert.equal(s.rolling,null)
    assert.equal(s.events.some(e=>e.item==='void'),remaining>1300)
    assert.deepEqual(s.inventory[0],remaining>1300 ? [] : ['void'])
    if (remaining <= 1300) assert.ok(act(s,0,{type:'use',slot:0},six))
  }
})
