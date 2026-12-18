import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Temperament } from '../src/temperament'
import { act, advance, createGame, scores } from '../src/engine'
import { defaultTray } from '../src/types'

test('pressure builds, accelerates against an empty hand and breaks on a comeback', () => {
  const s = createGame([defaultTray,defaultTray])
  const actor = new Temperament()
  assert.equal(actor.read(s,0,[6,0]),'composed')
  s.elapsed = 4000
  s.gems[0].control = [4,0]
  assert.equal(actor.read(s,0,[6,0]),'smug')
  s.spent[1] = defaultTray.map((_,i)=>i)
  assert.equal(actor.read(s,0,[6,0]),'frenzy')
  assert.notEqual(actor.read(s,0,[6,7]),'frenzy')
})

test('repeated low rolls frustrate, then recover with combat time', () => {
  const s = createGame([defaultTray,defaultTray])
  const actor = new Temperament()
  s.events = [1,2].map(id=>({id,side:1,kind:'throw',amount:1}))
  assert.equal(actor.read(s,1,[3,2]),'frustrated')
  s.elapsed = 3500
  assert.equal(actor.read(s,1,[3,2]),'composed')
})

test('a comeback between samples breaks the laugh even when immediately countered', () => {
  const s = createGame([defaultTray, defaultTray])
  const actor = new Temperament()
  s.elapsed = 9000
  s.gems[0].control = [9, 0]
  assert.equal(actor.read(s, 0, [4, 0]), 'frenzy')
  s.elapsed += 100
  assert.equal(actor.read(s, 0, [4, 5]), 'startled')
  s.elapsed += 500
  assert.equal(actor.read(s, 0, [6, 5]), 'startled')
  s.elapsed += 700
  assert.equal(actor.read(s, 0, [6, 5]), 'smug')
})

test('an exhausted rival sees one sustained performance between spaced throws', () => {
  const s = createGame([defaultTray, defaultTray])
  const actor = new Temperament()
  s.elapsed = 6000
  s.gems[0].control = [5, 0]
  s.spent[1] = defaultTray.map((_, i) => i)
  assert.equal(actor.read(s, 0, [3, 0]), 'frenzy')
  s.rolling = { side: 0, slot: 1, element: 'fire', rolled: null, duration: 1300, remain: 800 }
  assert.equal(actor.read(s, 0, [0, 0]), 'frenzy')
  s.rolling = null
  assert.notEqual(actor.read(s, 0, [0, 0]), 'frenzy')
})

test('one checked roll counts once and a checked six preserves earlier setbacks', () => {
  for (const first of [0, .99]) {
    const s = createGame([defaultTray, defaultTray], () => .99)
    const actor = new Temperament()
    act(s, 1, { type: 'throw', slot: 1 })
    advance(s, 650, () => .99)
    act(s, 0, { type: 'throw', slot: 2 })
    advance(s, 1300, () => first)
    assert.equal(s.events.at(-1)?.kind, 'counter')
    assert.notEqual(actor.read(s, 0, scores(s)), 'frustrated')
    // A surviving Grass would also be hit by a second Fire. Let both
    // expire before the next pair so there are exactly two contacts.
    if (first) {
      advance(s, 10000, () => .99)
      act(s, 1, { type: 'throw', slot: 5 })
      advance(s, 1300, () => .99)
    }
    act(s, 0, { type: 'throw', slot: 7 })
    advance(s, 1300, () => .99)
    assert.equal(s.events.at(-1)?.kind, 'counter')
    assert.equal(s.events.filter(e => e.kind === 'counter').length, 2)
    assert.equal(actor.read(s, 0, scores(s)), 'frustrated')
  }
})

test('a one that clears Grass earns confidence and a later counter breaks it', () => {
  const s = createGame([defaultTray, defaultTray])
  const actor = new Temperament()
  act(s, 1, { type: 'throw', slot: 2 })
  advance(s, 650, () => 0)
  act(s, 0, { type: 'throw', slot: 1 })
  advance(s, 1300, () => 0)
  assert.equal(actor.read(s, 0, scores(s)), 'smug')
  act(s, 1, { type: 'throw', slot: 0 })
  advance(s, 1300, () => .99)
  assert.equal(actor.read(s, 0, scores(s)), 'thoughtful')
})
