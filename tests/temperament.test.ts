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
