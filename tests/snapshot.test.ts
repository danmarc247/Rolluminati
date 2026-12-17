import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Snapshot } from '../src/snapshot'

const zero = () => 0
const six = () => .99
const setup = (rng = zero): Snapshot => ({ state: createGame([defaultTray, defaultTray], rng), level: 'normal', cast: [0, 3] })
const parse = (data: unknown) => parseSoloSnapshot(JSON.stringify(data), 4)

test('solo save loads the existing storage format and active dice at fractional time', () => {
  const snapshot = setup()
  act(snapshot.state, 0, { type: 'throw', slot: 1 }, six)
  advance(snapshot.state, 44.725, zero)
  act(snapshot.state, 1, { type: 'throw', slot: 0 }, zero)
  assert.equal(soloSaveKey, 'rolluminati.duel.2')
  assert.deepEqual(parse(snapshot), snapshot)
  assert.deepEqual(parse({ ...snapshot, version: 2 }), snapshot)
})

test('expired early-round history and dice carried into the next round are valid', () => {
  const snapshot = setup()
  const state = snapshot.state
  for (let i = 0; i < 5; i++) {
    for (let slot = 0; slot < 3; slot++) act(state, 0, { type: 'throw', slot }, zero)
    advance(state, 10_000, zero)
  }
  advance(state, 9350.433333, zero)
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 725.183333, zero)
  assert.equal(state.round, 2)
  assert.equal(state.events.length, 16)
  assert.ok(state.events[0].id > 1)
  assert.equal(state.dice.length, 1)
  assert.deepEqual(parse(snapshot), snapshot)
})

test('solo saves can reopen a wager or steal, including one at the end of a round', () => {
  const snapshot = setup(six)
  const state = snapshot.state
  advance(state, 50_000, zero)
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 10_000, () => .4)
  assert.equal(state.phase, 'wager')
  assert.equal(state.elapsed, 60_000)
  act(state, 0, { type: 'roll' }, six)
  assert.deepEqual(parse(snapshot), snapshot)
  act(state, 0, { type: 'roll' }, six)
  advance(state, 555.333, zero)
  assert.equal(state.wager?.turn, 1)
  assert.deepEqual(parse(snapshot), snapshot)
})

test('malformed, incomplete and stale solo saves are ignored', () => {
  const snapshot = setup()
  for (const raw of [null, '', 'not json', '{', '[]', 'null', 'true', ' '.repeat(65_537)]) {
    assert.equal(parseSoloSnapshot(raw, 4), null, String(raw?.slice(0, 15)))
  }
  for (const data of [
    { ...snapshot, version: 1 },
    { ...snapshot, version: 3 },
    { ...snapshot, level: 'legendary' },
    { ...snapshot, cast: [1, 4] },
    { ...snapshot, cast: { 0: 0, 1: 1, length: 2 } },
    { ...snapshot, state: null },
    { ...snapshot, state: { phase: 'play' } },
    { ...snapshot, state: { ...snapshot.state, charm: undefined } },
  ]) assert.equal(parse(data), null, JSON.stringify(data))
})

test('solo saves reject out-of-range clock, HP, tray, and item state', () => {
  const snapshot = setup()
  for (const patch of [
    { phase: 'over' }, { winner: 0 }, { round: 0 }, { segment: 6 },
    { elapsed: 10_000 }, { elapsed: -0.1 }, { hp: [100, 0] }, { hp: [100, 101] },
    { charm: [0, 3.5] }, { inventory: [[], ['void', 'potion', 'charm']] },
    { inventory: [['heal'], []] }, { trays: [defaultTray.slice(1), defaultTray] },
    { trays: [{ length: defaultTray.length }, defaultTray] },
  ]) assert.equal(parse({ ...snapshot, state: { ...snapshot.state, ...patch } }), null, JSON.stringify(patch))
})

test('solo saves reject invalid dice, control and event references', () => {
  const snapshot = setup()
  const state = snapshot.state
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 2000, zero)
  const [die] = state.dice
  const [event] = state.events
  const [gem, pending, ...others] = state.gems
  const patches = [
    { dice: [die, { ...die, id: 2 }] }, { dice: [{ ...die, expires: state.elapsed }] },
    { dice: [{ ...die, expires: state.elapsed + 10_001 }] }, { dice: [{ ...die, value: 7 }] },
    { dice: [{ ...die, element: 'fire' }] }, { dice: [{ ...die, side: 3 }] },
    { dice: [{ ...die, slot: -1 }] }, { dice: [{ ...die, id: 50 }] },
    { events: [{ ...event, amount: 5 }] }, { events: [event, event] }, { events: [{ ...event, kind: 'invented' }] },
    { gems: [{ ...gem, control: [2300, 500] }, pending, ...others] },
    { gems: [{ ...gem, damage: 1, winner: 0 }, pending, ...others] },
    { gems: [gem, { ...pending, control: [1, 0] }, ...others] },
  ]
  for (const patch of patches) assert.equal(parse({ ...snapshot, state: { ...state, ...patch } }), null, JSON.stringify(patch))
})

test('solo saves reject inconsistent or already resolved wagers', () => {
  const snapshot = setup(six)
  const state = snapshot.state
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 10_000, () => .4)
  assert.ok(state.wager)
  for (const patch of [
    { owner: 1 }, { turn: 8 }, { left: 0 }, { left: 8001 },
    { limit: 600 }, { prize: 'shield' }, { target: 17 },
    { rolls: [5, 5] }, { rolls: [6, 6] }, { rolls: [1, 1, 1] }, { rolls: [0] },
  ]) {
    assert.equal(parse({ ...snapshot, state: { ...state, wager: { ...state.wager, ...patch } } }), null, JSON.stringify(patch))
  }
  assert.equal(parse({ ...snapshot, state: { ...state, elapsed: 9999 } }), null)
  assert.equal(parse({ ...snapshot, state: { ...state, wager: null } }), null)
})
