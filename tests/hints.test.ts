import { voidPosition } from './void-position'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, act, advance } from '../src/engine'
import { defaultTray, elements } from '../src/types'
import { counterAdvice, flightContact, flightShield, leadLasts, missesRound, openingDie, usefulItem, voidSavesLead, waitingAdvice } from '../src/hints'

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

test('wait advice respects neutral ties, strict clinches and fresh rolls', () => {
  const s = setup()
  act(s, 0, { type: 'throw', slot: 0 }, six)
  advance(s, 4000, six)
  s.gems[0].control = [5, 0]
  assert.equal(waitingAdvice(s, 0), undefined)
  advance(s, 1000, six)
  assert.equal(waitingAdvice(s, 0), 'secure')
  s.gems[0].control = [0, 6]
  assert.equal(waitingAdvice(s, 0), 'lost')
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }, six))
  assert.equal(waitingAdvice(s, 0), undefined)
})

test('waiting for an expiry only highlights a lead the player can actually inherit', () => {
  const s = setup()
  act(s, 1, { type: 'throw', slot: 0 }, six)
  advance(s, 2200, six)
  act(s, 0, { type: 'throw', slot: 0 }, () => .2)
  const grant = s.gems.findIndex((gem) => gem.reward === 'damage')
  ;[s.gems[0], s.gems[grant]] = [s.gems[grant], s.gems[0]]
  s.dice[0].expires = 11000
  advance(s, 8000, () => .2)
  assert.equal(s.phase, 'play')
  assert.equal(waitingAdvice(s, 0), undefined, 'an exact boundary still samples the old board')
  s.dice[0].expires = 10999
  const unchanged = structuredClone(s)
  assert.equal(waitingAdvice(s, 0), s.dice[0])
  assert.deepEqual(s, unchanged)
})

test('counter advice reads the real contact chain and its remaining life', () => {
  const s = setup()
  act(s, 1, { type: 'throw', slot: 2 }, six)
  advance(s, 2700, six)
  assert.deepEqual(counterAdvice(s, 0), { slot: 1, target: s.dice[0] })
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }, six))
  assert.equal(counterAdvice(s, 0), undefined)
  advance(s, 1300, six)
  assert.deepEqual(counterAdvice(s, 0), { slot: 5, target: s.dice[0] })
  s.dice[1].element = 'generic'
  assert.equal(counterAdvice(s, 0), undefined)
  s.dice[1].element = 'fire'
  s.dice[0].expires = s.elapsed + 1300
  assert.equal(counterAdvice(s, 0), undefined, 'the target expires before contact at a shared boundary')
})

test('Void advice accounts for the shared queue and the last millisecond before reset', () => {
  const s = setup()
  advance(s, 50000, six)
  for (const slot of [0, 1, 2]) {
    assert.ok(act(s, 1, {type: 'throw', slot}))
    advance(s, 1300, six)
  }
  advance(s, 58699 - s.elapsed, six)
  assert.equal(missesRound(s), false)
  assert.equal(usefulItem(s, 0), 'void')
  advance(s, 1, six)
  assert.equal(missesRound(s), true)
  assert.equal(usefulItem(s, 0), undefined)
  assert.ok(act(s, 0, {type: 'use', slot: 1}))
  const queued = setup()
  advance(queued, 56100, six)
  assert.ok(act(queued, 1, {type:'throw', slot: 0}))
  assert.equal(missesRound(queued), false)
  assert.ok(act(queued, 1, {type:'throw', slot: 1}))
  assert.equal(missesRound(queued), true)
})

test('flight hints match actual pip loss for every ordered pair and either thrower', () => {
  for (const side of [0,1] as const) {
    for (let first = 0; first < elements.length; first++) {
      for (let incoming = 0; incoming < elements.length; incoming++) {
        const s = setup()
        for (const tray of s.trays) tray[5] = 'generic'
        assert.ok(act(s, side === 0 ? 1 : 0, {type:'throw', slot:first}, six))
        advance(s, 2700, six)
        assert.ok(act(s, side, {type:'throw', slot:incoming}, six))
        assert.equal(flightContact(s), undefined)
        advance(s, 550, six)
        const snapshot = structuredClone(s)
        const contact = flightContact(s)
        assert.deepEqual(s, snapshot)
        advance(s, 750, six)
        assert.equal(s.dice.length, 2)
        const damaged = s.dice.find(d => d.value === 5)
        assert.equal(!!contact, !!damaged)
        if (!contact || !damaged) continue
        assert.equal(contact.target.element, damaged.element)
        assert.equal(contact.target.id, damaged.side === side ? null : damaged.id)
        assert.notEqual(contact.source.side, damaged.side)
      }
    }
  }
})

test('an untouched hand can already have lost the gem, but a possible tie stays open', () => {
  const s = setup()
  act(s, 1, {type:'throw', slot:2}, six)
  advance(s, 5000, six)
  assert.deepEqual(s.gems[0].control, [0,5])
  assert.equal(waitingAdvice(s, 0), undefined)
  advance(s, 1000, six)
  assert.deepEqual(s.spent[0], [])
  assert.equal(waitingAdvice(s, 0), 'lost')
  assert.equal(waitingAdvice(s, 1), 'secure')
})

test('the last gem never advises hoarding and a throw at the exact reset cannot land', () => {
  const s = setup()
  advance(s, 50000, six)
  act(s, 1, {type:'throw', slot:2}, six)
  advance(s, 7000, six)
  assert.equal(waitingAdvice(s, 0), 'lastLoss')
  assert.equal(waitingAdvice(s, 1), 'lastLead')
  advance(s, 1699, six)
  assert.equal(waitingAdvice(s, 0), 'lastLoss')
  const before = structuredClone(s)
  assert.ok(act(before, 0, {type:'throw', slot:1}, six))
  advance(before, 1300, six)
  assert.equal(before.dice.at(-1)?.side, 0)
  advance(s, 1, six)
  assert.equal(waitingAdvice(s, 0), 'late')
  assert.equal(waitingAdvice(s, 1), 'late')
  assert.ok(act(s, 0, {type:'throw', slot:1}, six))
  advance(s, 1300, six)
  assert.equal(s.phase, 'wager')
  assert.equal(waitingAdvice(s, 0), undefined)
  assert.ok(act(s, 1, {type:'cash-out'}, six))
  assert.equal(s.round, 2)
  assert.equal(s.dice.length, 0)
})

test('a silver shield is explained only for a live, otherwise effective contact', () => {
  for (const side of [0, 1] as const) {
    const s = setup()
    const rival = side === 0 ? 1 : 0
    s.trays[rival][0] = 'generic'
    for (const slot of [2, 0]) {
      act(s, rival, {type:'throw', slot}, six)
      advance(s, 1300, six)
    }
    act(s, side, {type:'throw', slot:1}, six)
    assert.equal(flightShield(s), undefined)
    advance(s, 550, six)
    const snapshot = structuredClone(s)
    assert.equal(flightContact(s), undefined)
    assert.deepEqual(flightShield(s), {shield:s.dice[1], protectedDie:s.dice[0], element:'fire'})
    assert.deepEqual(s, snapshot)
    const landing = s.elapsed + s.rolling!.remain
    s.dice[0].expires = landing
    assert.equal(flightShield(s), undefined)
    s.dice[0].expires = landing + 1
    s.dice[0].element = 'water'
    assert.equal(flightShield(s), undefined)
    s.dice[0].element = 'grass'
    s.dice[0].side = side
    assert.equal(flightShield(s), undefined)
    s.dice[0].side = rival
    s.dice[0].expires = 11000
    s.elapsed = 10000 - s.rolling!.remain
    s.gems[0].reward = 'heal'
    assert.ok(flightShield(s))
    s.gems[0].reward = 'wager'
    assert.equal(flightShield(s), undefined)
    advance(snapshot, 1300, six)
    assert.deepEqual(snapshot.dice.map(d => d.value), [6,6,6])
    assert.equal(flightShield(snapshot), undefined)
  }
})

test('one-pip removal forecasts match real landings for both sides and all elemental pairs', () => {
  const one = () => 0.01
  let removals = 0
  for (const side of [0, 1] as const) {
    for (let first = 0; first < 5; first++) {
      for (let second = 0; second < 5; second++) {
        const s = setup()
        act(s, side === 0 ? 1 : 0, { type: 'throw', slot: first }, one)
        advance(s, 2700, one)
        act(s, side, { type: 'throw', slot: second }, one)
        advance(s, 550, one)
        const forecast = structuredClone(flightContact(s))
        advance(s, 750, one)
        assert.equal(forecast?.target.value === 1, s.dice.length === 1)
        if (!forecast) continue
        removals++
        assert.equal(s.dice[0].side, forecast.source.side)
        assert.equal(s.dice[0].element, forecast.source.element)
        assert.equal(s.events.at(-1)?.contact?.to, forecast.target.element)
      }
    }
  }
  assert.equal(removals, 20)
})

test('cross-gem contact follows the final sample, knockout, feather, wager and round reset', () => {
  for (const delta of [0, 300]) {
    const s = setup()
    advance(s, 4500, six)
    act(s, 1, {type:'throw', slot:2}, six)
    advance(s, 4200 + delta, six)
    act(s, 0, {type:'throw', slot:1}, six)
    advance(s, 550, six)
    s.gems[0].reward = 'heal'
    const check = (lands: boolean) => {
      const copy = structuredClone(s)
      assert.equal(Boolean(flightContact(s)), lands)
      assert.deepEqual(s, copy)
      advance(copy, 750, six)
      assert.equal(copy.dice.some(d => d.element === 'grass' && d.value === 5), lands)
    }
    check(true)
    s.hp[0] = 1
    check(true)
    s.gems[0].reward = 'damage'
    check(false)
    s.inventory[0] = ['feather']
    check(true)
    s.gems[0].reward = 'wager'
    check(false)
    // The tenth sample ties the gem so the wager is never opened.
    s.gems[0].control = [5,4]
    check(true)
    s.inventory[0] = []
    check(false)
    s.hp[0] = 100
    s.segment = 5
    s.elapsed += 50000
    s.dice[0].expires += 50000
    s.gems[5].reward = 'heal'
    check(false)
  }
})

test('Void saves a lethal tie only while the ninth sample can still be banked', () => {
  for (const side of [0, 1] as const) {
    const s = voidPosition(side)
    assert.equal(voidSavesLead(s, side), true)
    const wait = structuredClone(s)
    advance(wait, 1900, six)
    assert.equal(wait.winner, 1 - side)
    const save = structuredClone(s)
    assert.ok(act(save, side, {type:'use', slot:0}))
    assert.equal(voidSavesLead(save, side), false)
    advance(save, 1900, six)
    assert.equal(save.round, 2)
    assert.ok(save.hp[side] > 4)
    for (const item of ['feather','potion'] as const) {
      s.inventory[side].push(item)
      assert.equal(voidSavesLead(s, side), false)
      s.inventory[side].pop()
    }
    const five = s.dice.find(d => d.side === side)!
    five.expires = 60000
    assert.equal(voidSavesLead(s, side), false)
    five.expires = 59000
    assert.equal(voidSavesLead(s, side), true)
    advance(s, 600, six)
    assert.equal(voidSavesLead(s, side), false)
  }
})

test('Void forecast counts both remaining samples through an exact ninth-second landing', () => {
  const s = voidPosition(0, 57700)
  assert.deepEqual(s.gems[5].control, [3, 4])
  assert.equal(voidSavesLead(s, 0), true)
  const safe = structuredClone(s)
  assert.ok(act(safe, 0, {type:'use', slot:0}))
  advance(safe, 1300, six)
  assert.deepEqual(safe.gems[5].control, [5, 4])
  assert.equal(safe.dice.length, 0)
  // Two more uncontested samples already secure this variant.
  s.gems[5].control = [3, 3]
  assert.equal(voidSavesLead(s, 0), false)
  assert.equal(voidSavesLead(voidPosition(0, 57699), 0), false)
})

test('save the second Fire only while the visible lead lasts through the closing sample', () => {
  for (const side of [0, 1] as const) {
    const s = setup()
    act(s, side === 0 ? 1 : 0, { type: 'throw', slot: 2 }, six)
    advance(s, 2700, six)
    act(s, side, { type: 'throw', slot: 1 }, six)
    advance(s, 1300, six)
    assert.equal(counterAdvice(s, side)?.slot, 5)
    const snapshot = structuredClone(s)
    assert.equal(leadLasts(s, side), true)
    advance(snapshot, 6000, six)
    assert.equal(snapshot.gems[0].control[side] - s.gems[0].control[side], 6)
    s.dice[1].expires = 10000
    assert.equal(leadLasts(s, side), true)
    s.dice[1].expires = 9999
    assert.equal(leadLasts(s, side), false)
    s.dice[1].expires = 10500
    s.dice[1].value = 5
    assert.equal(leadLasts(s, side), false)
  }
})

test('reserve advice agrees with the engine across overlapping expiry boundaries', () => {
  const base = setup()
  for (const [side, slot] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    act(base, side, { type: 'throw', slot }, six)
    advance(base, base.rolling!.duration, six)
  }
  assert.equal(base.dice.length, 4)
  const boundaries = [4999, 5000, 5001, 6999, 7000, 9999, 10000, 11000]
  for (const first of boundaries) for (const second of boundaries) {
    for (const side of [0, 1] as const) {
      const s = structuredClone(base)
      const times = [first, second, 7000, 10000].sort((a, b) => a - b)
      s.dice.forEach((die, i) => {
        die.expires = times[i]
        die.value = die.side === side ? 5 : 4
      })
      const prediction = leadLasts(s, side)
      const before = s.gems[0].control[side]
      const remaining = 10 - Math.floor(s.elapsed / 1000)
      advance(s, 10000 - s.elapsed, six)
      assert.equal(prediction, s.gems[0].control[side] - before === remaining, times.join(','))
    }
  }
})

test('counter suggestions require a scoring opportunity but an actual throw still shows contact', () => {
  for (const side of [0, 1] as const) {
    for (const landing of [2650, 2999, 3000, 3001]) {
      const s = setup()
      const heal = s.gems.findIndex(g => g.reward === 'heal')
      ;[s.gems[0], s.gems[heal]] = [s.gems[heal], s.gems[0]]
      advance(s, landing - 1300, six)
      assert.ok(act(s, side === 0 ? 1 : 0, {type:'throw', slot:2}))
      advance(s, 11000 - s.elapsed, six)
      assert.equal(s.dice[0].expires, landing + 10000)
      assert.equal(counterAdvice(s, side)?.slot, landing >= 3000 ? 1 : undefined)
      assert.ok(act(s, side, {type:'throw', slot:1}))
      advance(s, 600, () => .8)
      assert.equal(flightContact(s)?.target.id, s.dice[0].id)
      advance(s, 700, () => .8)
      assert.equal(s.dice[0].value, 5)
      advance(s, 700, six)
      assert.equal(s.gems[1].control[side], landing >= 3000 ? 0 : 1)
    }
  }
})

test('a lost gem still merits a counter if it can prevent knockout', () => {
  for (const side of [0,1] as const) {
    const s = createGame([defaultTray,defaultTray],six)
    const rival = side === 0 ? 1 : 0
    s.hp[side] = 18
    act(s, rival, {type:'throw', slot:2}, six)
    advance(s, 6200, six)
    const before = structuredClone(s)
    assert.equal(waitingAdvice(s, side),'contest')
    assert.deepEqual(s,before)
    const reply = counterAdvice(s, side)!
    assert.equal(s.trays[side][reply.slot],'fire')
    act(s,side,{type:'throw',slot:reply.slot},six)
    advance(s,3800,six)
    assert.equal(s.gems[0].winner,rival)
    assert.ok(s.hp[side] > 0)
    advance(before,3800,six)
    assert.equal(before.winner,rival)
  }
})

test('survival advice respects items, the Heal safeguard and exact arrival boundaries', () => {
  const s = createGame([defaultTray,defaultTray],six)
  s.hp[0] = 18
  act(s,1,{type:'throw',slot:2},six)
  advance(s,6200,six)
  s.inventory[0] = ['feather']
  assert.equal(waitingAdvice(s,0),'lost')
  s.inventory[0] = []
  s.gems[0].reward = 'heal'
  assert.equal(waitingAdvice(s,0),'lost')
  s.gems[0].reward = 'damage'
  s.spent[0] = defaultTray.map((_,slot)=>slot)
  s.inventory[0] = ['void','potion']
  assert.equal(waitingAdvice(s,0),'healNow')
  s.inventory[0] = ['void']
  assert.equal(waitingAdvice(s,0),'clearNow')
  advance(s,1499,six)
  assert.equal(waitingAdvice(s,0),'clearNow')
  advance(s,1,six)
  assert.equal(waitingAdvice(s,0),'danger')
})

test('full control requires more than one Potion at three HP', () => {
  const s = createGame([defaultTray, defaultTray], six, [['potion'], []])
  act(s, 1, { type: 'throw', slot: 2 }, six)
  advance(s, 6200, six)
  s.hp[0] = 4
  assert.equal(waitingAdvice(s, 0), 'healNow')
  s.hp[0] = 3
  assert.equal(waitingAdvice(s, 0), 'healCounter')
  s.spent[0] = defaultTray.map((_, slot) => slot)
  assert.equal(waitingAdvice(s, 0), 'danger')
  s.inventory[0].push('potion')
  assert.equal(waitingAdvice(s, 0), 'healNow')
  s.inventory[0][1] = 'void'
  assert.equal(waitingAdvice(s, 0), 'healVoid')
  const alone = structuredClone(s)
  act(alone, 0, { type: 'use', slot: 0 }, six)
  advance(alone, 3800, six)
  assert.equal(alone.winner, 1)
  act(s, 0, { type: 'use', slot: 0 }, six)
  assert.equal(waitingAdvice(s, 0), 'clearNow')
  act(s, 0, { type: 'use', slot: 0 }, six)
  advance(s, 3800, six)
  assert.ok(s.hp[0] > 0)
  assert.equal(s.gems[0].winner, 1)
})

test('save Void only when the weakest ordinary face survives the settled field', () => {
  for (const pips of [1, 2, 3, 4]) {
    const s = createGame([defaultTray, defaultTray], six, [['void', 'charm'], []])
    s.hp[0] = 15
    s.trays[0][0] = 'generic'
    s.spent[0] = [1, 2, 3, 4, 5, 6, 7]
    act(s, 1, { type: 'throw', slot: 2 })
    advance(s, 6200, () => (pips - .5) / 6)
    for (const armed of [false, true]) {
      if (armed) act(s, 0, { type: 'use', slot: 1 })
      const safe = pips <= (armed ? 3 : 1)
      assert.deepEqual(waitingAdvice(s, 0), safe ? { saveSlot: 0 } : 'clearNow')
      for (let face = 1; face <= 6; face++) {
        const trial = structuredClone(s)
        act(trial, 0, { type: 'throw', slot: 0 })
        advance(trial, 3800, () => (face - .5) / 6)
        assert.equal(trial.hp[0] > 0, safe || face >= pips)
      }
    }
  }
})
