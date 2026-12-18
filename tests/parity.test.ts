import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { defaultTray } from '../src/types'
import type { Element, Grade, Side } from '../src/types'

const six = () => .99
const setup = () => createGame([defaultTray, defaultTray], six)

const damage: readonly number[] = [0, 2, 3, 5, 6, 8, 11, 14, 17, 21, 23]
const healing: readonly number[] = [0, 1, 2, 3, 4, 5, 8, 10, 11, 14, 16]
const grades: readonly Grade[] = [
  'contested', 'cracked', 'cracked', 'cracked', 'cracked', 'cracked',
  'refined', 'flawless', 'flawless', 'mythic', 'mythic',
]
const scoresByControl = [1, 2, 2, 2, 2, 2, 3, 4, 4, 5, 5]

test('all 66 attainable control splits have the expected grade, purity, and payout', () => {
  for (const reward of ['damage', 'heal', 'wager'] as const) {
    for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10 - a; b++) {
      const s = setup()
      s.hp = [50, 50]
      s.gems[0].reward = reward
      // Feed the real clock a controlled board at each sample. The expected
      // payouts below are independent of gemGrade and gemDamage.
      for (let second = 0; second < 10; second++) {
        const side = second < a ? 0 : second < a + b ? 1 : null
        s.dice = side === null ? [] : [{
          id: second + 1, side, slot: 0, element: 'water', rolled: 1, value: 1, expires: 10_001,
        }]
        advance(s, 1000, six)
      }
      const gem = s.gems[0]
      const max = Math.max(a, b)
      const tied = a === b && a > 0
      const winner = a === b ? null : a > b ? 0 : 1
      const context = `${reward}, control [${a}, ${b}]`
      assert.deepEqual(gem.control, [a, b], context)
      assert.equal(gem.tied, tied, context)
      assert.equal(gem.winner, winner, context)
      assert.equal(gem.purity, tied ? .5 : max / 10, context)
      assert.equal(gem.grade, grades[max], context)
      assert.equal(gem.score, scoresByControl[max], context)
      const expected = [50, 50]
      if (tied) {
        expected.fill(46)
        assert.equal(gem.damage, 4, context)
      } else if (winner !== null) {
        if (reward === 'heal') expected[winner] += healing[max]
        if (reward !== 'wager') expected[1 - winner] -= damage[max]
        assert.equal(gem.damage, reward === 'wager' ? 0 : damage[max], context)
      }
      assert.deepEqual(s.hp, expected, context)
      if (reward === 'wager' && winner !== null) {
        assert.equal(s.wager?.damage, damage[max], context)
        assert.ok(act(s, winner, { type: 'cash-out' }, six))
        expected[1 - winner] -= damage[max]
        assert.deepEqual(s.hp, expected, context)
        assert.equal(gem.damage, damage[max], context)
        assert.deepEqual(s.inventory, [[], []], context)
        assert.equal(s.events.at(-1)?.kind, 'pass', context)
      }
      assert.equal(s.wager, null, context)
    }
  }
})

const faces: Element[] = ['water', 'fire', 'grass', 'ground', 'electric', 'generic']
const weaknesses: Partial<Record<Element, Element>> = {
  water: 'electric', fire: 'water', grass: 'fire', ground: 'grass', electric: 'ground',
}

test('2,592 adjacent die pairs resolve the right pips, removals and counter direction', () => {
  for (const left of faces) for (const right of faces) {
    for (const side of [0, 1] as const) for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
      const opposite: Side = side === 0 ? 1 : 0
      const trays = side === 0 ? [[left], [right]] : [[right], [left]]
      const s = createGame([trays[0], trays[1]], six)
      assert.ok(act(s, side, { type: 'throw', slot: 0 }))
      assert.ok(act(s, opposite, { type: 'throw', slot: 0 }))
      advance(s, 650, () => (a - .5) / 6)
      advance(s, 1300, () => (b - .5) / 6)
      const expected = [a - Number(weaknesses[left] === right), b - Number(weaknesses[right] === left)]
      const context = `${left} ${a} beside ${right} ${b} on side ${side}`
      assert.deepEqual(s.dice.map(die => die.value), expected.filter(value => value > 0), context)
      assert.equal(s.events.filter(event => event.kind === 'counter').length, Number(expected[0] !== a || expected[1] !== b), context)
    }
  }
})

test('queued Void respects prep and animation limits, preserves the tail, and stays off the board', () => {
  const s = createGame([defaultTray, defaultTray], six, [['void'], []])
  for (let slot = 0; slot < 3; slot++) assert.ok(act(s, 1, { type: 'throw', slot }))
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  assert.deepEqual(s.inventory[0], ['void'])
  advance(s, 150, six)
  assert.ok(act(s, 1, { type: 'throw', slot: 3 }))
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  advance(s, 500, six)
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  advance(s, 500, six)
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  advance(s, 1300, six)
  assert.ok(act(s, 0, { type: 'throw', slot: 0 }))
  advance(s, 3399, six)
  assert.equal(s.rolling?.element, 'void')
  assert.equal(s.dice.length, 4)
  assert.deepEqual(s.inventory[0], ['void'])
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  advance(s, 1, six)
  assert.equal(s.dice.length, 0)
  assert.deepEqual(s.inventory[0], [])
  assert.deepEqual(s.spent, [[0], [0, 1, 2, 3]])
  assert.equal(s.rolling?.element, 'water')
  assert.equal(s.events.at(-1)?.amount, 4)
  advance(s, 1300, six)
  assert.deepEqual(s.dice.map(die => die.side), [0])
})

test('all three grant gems can expand a hand to eleven without mutating its saved eight', () => {
  const s = setup()
  const grants = ['grant-generic', 'grant-random', 'grant-counter'] as const
  for (const [segment, reward] of grants.entries()) {
    s.gems[segment].reward = reward
    assert.ok(act(s, 0, { type: 'throw', slot: segment }))
    advance(s, 10_000, six)
  }
  assert.equal(s.trays[0].length, 11)
  assert.equal(s.trays[0][8], 'generic')
  assert.equal(s.trays[0][9], 'electric')
  assert.equal(s.trays[0][10], 'fire')
  assert.deepEqual(s.events.filter(event => event.kind === 'grant').map(event => event.amount), [8, 9, 10])
  assert.equal(act(s, 0, { type: 'throw', slot: 11 }), false)
  advance(s, 30_000, six)
  assert.equal(s.round, 2)
  assert.deepEqual(s.trays[0], defaultTray)
  assert.deepEqual(s.spent[0], [])
})

test('the armed Charm stays in its chosen slot through two ordinary reveals and a Void', () => {
  const s = createGame([defaultTray, defaultTray], six, [['void', 'charm'], []])
  const one = () => 0
  assert.ok(act(s, 0, { type: 'use', slot: 1 }))
  assert.equal(s.charmSlot[0], 1)
  assert.deepEqual(s.inventory[0], ['void', 'charm'])
  assert.ok(act(s, 0, { type: 'throw', slot: 0 }))
  advance(s, 149, one)
  assert.equal(s.charm[0], 3)
  advance(s, 501, one)
  assert.equal(s.charm[0], 2)
  assert.equal(s.dice[0].rolled, 3)
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  assert.equal(s.charmSlot[0], 1)
  advance(s, 1300, one)
  assert.equal(s.charm[0], 2)
  assert.equal(s.charmSlot[0], 0)
  assert.deepEqual(s.inventory[0], ['charm'])
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }))
  assert.ok(act(s, 0, { type: 'throw', slot: 2 }))
  advance(s, 1300, one)
  assert.equal(s.dice[0].rolled, 3)
  assert.equal(s.charm[0], 1)
  assert.deepEqual(s.inventory[0], ['charm'])
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  advance(s, 500, one)
  assert.equal(s.rolling?.rolled, 3)
  assert.equal(s.charm[0], 0)
  assert.equal(s.charmSlot[0], null)
  assert.deepEqual(s.inventory[0], [])
})

test('duplicated charms consume the selected copy and can be rearmed next round', () => {
  const s = createGame([defaultTray, defaultTray], six, [['charm', 'charm'], []])
  assert.ok(act(s, 0, { type: 'use', slot: 1 }))
  assert.equal(s.charmSlot[0], 1)
  for (let slot = 0; slot < 3; slot++) assert.ok(act(s, 0, { type: 'throw', slot }))
  advance(s, 3250, six)
  assert.deepEqual(s.inventory[0], ['charm'])
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  advance(s, 56_750, six)
  assert.equal(s.round, 2)
  assert.deepEqual(s.inventory[0], ['charm'])
  assert.deepEqual(s.charmSlot, [null, null])
  assert.equal(s.charm[0], 0)
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
})
