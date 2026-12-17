import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, act, advance } from '../src/engine'
import { defaultTray } from '../src/types'
import { openingDie, usefulItem } from '../src/hints'

const six = () => 0.99
const setup = () =>
  createGame([defaultTray, defaultTray], six, [
    ['potion', 'void'],
    ['charm', 'feather'],
  ])

test('opening advice is early, safe and limited to the first commitment of a round', () => {
  const s = setup()
  advance(s, 2399, six)
  assert.equal(openingDie(s, 0), undefined)
  advance(s, 1, six)
  assert.equal(openingDie(s, 0), 0)
  assert.equal(usefulItem(s, 1), 'charm')
  act(s, 1, { type: 'throw', slot: 2 }, six)
  assert.equal(openingDie(s, 0), undefined)
  advance(s, 1300, six)
  assert.equal(openingDie(s, 0), 1)
  assert.equal(openingDie(s, 1), undefined)
  advance(s, 2400, six)
  assert.equal(openingDie(s, 0), undefined)
})
test('hint lights prefer a low-health Potion, ignore an expiring board and never waste a lead', () => {
  const s = setup()
  s.hp[0] = 51
  for (const slot of [0, 1, 2]) {
    act(s, 1, { type: 'throw', slot }, six)
    advance(s, 1300, six)
  }
  assert.equal(usefulItem(s, 0), 'void')
  s.hp[0] = 50
  assert.equal(usefulItem(s, 0), 'potion')
  act(s, 0, { type: 'use', slot: 0 }, six)
  assert.equal(usefulItem(s, 0), 'void')
  s.dice[0].expires = s.elapsed + 500
  assert.equal(usefulItem(s, 0), undefined)
  for (const d of s.dice) {
    d.side = 0
    d.expires = s.elapsed + 8000
  }
  assert.equal(usefulItem(s, 0), undefined)
})
