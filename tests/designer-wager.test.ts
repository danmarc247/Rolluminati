import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { defaultTray, type Side, type State } from '../src/types'

const six = () => .99
const face = (value: number) => () => (value - .5) / 6

function offer({
  owner = 0,
  seconds = 6,
  prize = 0,
  inventory,
}: { owner?: Side; seconds?: number; prize?: number; inventory?: State['inventory'] } = {}) {
  const state = createGame([defaultTray, defaultTray], six, inventory)
  state.gems[0].reward = 'wager'
  const beforeThrow = (10 - seconds) * 1000 - 600
  advance(state, beforeThrow)
  assert.ok(act(state, owner, { type: 'throw', slot: 0 }))
  const draws = [.99, 1.5 / 11, prize]
  advance(state, 10_000 - beforeThrow, () => draws.shift() ?? assert.fail('Unexpected offer RNG draw'))
  assert.deepEqual(draws, [])
  assert.equal(state.wager?.target, 7)
  assert.equal(state.wager?.owner, owner)
  assert.equal(state.gems[0].purity, seconds / 10)
  assert.deepEqual(state.hp, [100, 100])
  return state
}

test('the independent prize draw reveals all four items at the quartile boundaries', () => {
  for (const [draw, item] of [
    [0, 'potion'], [.249999, 'potion'], [.25, 'feather'], [.499999, 'feather'],
    [.5, 'charm'], [.749999, 'charm'], [.75, 'void'], [.999999, 'void'],
  ] as const) {
    const state = offer({ prize: draw })
    assert.equal(state.wager?.prize, item)
    assert.deepEqual(state.inventory, [[], []])
  }
})

test('an armed Lucky Charm leaves the claimant and stealer wager faces and charges alone', () => {
  const state = createGame([defaultTray, defaultTray], six, [['charm'], ['charm']])
  state.gems[0].reward = 'wager'
  assert.ok(act(state, 0, { type: 'use', slot: 0 }))
  assert.ok(act(state, 1, { type: 'use', slot: 0 }))
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }))
  const draws = [.99, 1.5 / 11, 0]
  advance(state, 10_000, () => draws.shift() ?? assert.fail('Unexpected offer RNG draw'))
  assert.deepEqual(state.charm, [2, 3])
  assert.ok(act(state, 0, { type: 'wager' }))
  assert.ok(act(state, 0, { type: 'roll' }, face(1)))
  assert.ok(act(state, 0, { type: 'hold' }))
  assert.equal(state.wager?.bank, 1)
  assert.ok(act(state, 1, { type: 'roll' }, face(1)))
  assert.equal(state.wager?.phase, 'steal-turn')
  assert.deepEqual(state.wager?.rolls, [1])
  assert.ok(act(state, 1, { type: 'roll' }, face(6)))
  assert.equal(state.events.at(-1)?.kind, 'stolen')
  assert.deepEqual(state.hp, [100, 100])
  assert.deepEqual(state.charm, [2, 3])
  assert.deepEqual(state.inventory, [['charm'], ['charm']])
})

test('a failed steal pays only the original non-perfect grade damage and offered prize', () => {
  for (const [seconds, damage] of [[5, 8], [6, 11], [7, 14], [9, 21]]) {
    const state = offer({ owner: 1, seconds, prize: .75 })
    assert.equal(state.wager?.damage, damage)
    assert.ok(act(state, 1, { type: 'wager' }))
    assert.ok(act(state, 1, { type: 'roll' }, six))
    assert.ok(act(state, 1, { type: 'hold' }))
    assert.ok(act(state, 0, { type: 'roll' }, face(5)))
    assert.ok(act(state, 0, { type: 'roll' }, face(3)))
    assert.equal(state.wager, null)
    assert.equal(state.gems[0].damage, damage)
    assert.deepEqual(state.hp, [100 - damage, 100])
    assert.deepEqual(state.inventory, [[], ['void']])
  }
})

test('a six-HP claimant bust can knock out, with only an equipped Feather preventing defeat', () => {
  for (const feather of [false, true]) {
    const state = offer({ owner: 1, inventory: [[], feather ? ['feather'] : []] })
    state.hp[1] = 6
    assert.ok(act(state, 1, { type: 'wager' }))
    assert.ok(act(state, 1, { type: 'roll' }, six))
    assert.ok(act(state, 1, { type: 'roll' }, face(2)))
    assert.equal(state.wager, null)
    assert.equal(state.winner, feather ? null : 0)
    assert.equal(state.phase, feather ? 'play' : 'over')
    assert.deepEqual(state.hp, [100, feather ? 10 : 0])
    assert.deepEqual(state.inventory, [[], []])
    assert.equal(state.gems[0].damage, 0)
  }
})
