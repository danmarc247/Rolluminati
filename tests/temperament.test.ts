import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Temperament } from '../src/temperament'
import { createGame } from '../src/engine'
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
