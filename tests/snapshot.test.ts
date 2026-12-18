import { advanceCampaign, createCampaign } from '../src/campaign'
import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Snapshot } from '../src/snapshot'
import type { Item, Reward, State } from '../src/types'

const zero = () => 0
const six = () => .99
const setup = (inventory: [Item[], Item[]] = [[], []]): Snapshot =>
  ({ state: createGame([defaultTray, defaultTray], six, inventory), level: 'normal', cast: [0, 3] })
const parse = (data: unknown) => parseSoloSnapshot(JSON.stringify(data), 4)

function rewardAt(state: State, segment: number, reward: Reward) {
  const index = state.gems.findIndex(gem => gem.reward === reward)
  ;[state.gems[index], state.gems[segment]] = [state.gems[segment], state.gems[index]]
}

function rejectPatches(snapshot: Snapshot, patches: object[]) {
  for (const patch of patches) {
    assert.equal(parse({ ...snapshot, state: { ...snapshot.state, ...patch } }), null, JSON.stringify(patch))
  }
}

test('solo saves accept recovery from a lethal Heal but reject room state', () => {
  const snapshot = setup()
  const { state } = snapshot
  rewardAt(state, 0, 'heal')
  state.hp[1] = 4
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
  advance(state, 10_000, six)
  assert.equal(state.hp[1], 2)
  assert.deepEqual(parse(snapshot), snapshot)
  rejectPatches(snapshot, [{ privateDuel: true }])
})

test('solo saves retain a live die, spent slots, pending Void and both stages of the rolling die', () => {
  const snapshot = setup([[], ['void']])
  const state = snapshot.state
  assert.ok(act(state, 0, { type: 'throw', slot: 1 }, six))
  advance(state, 650, six)
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }, zero))
  assert.ok(act(state, 1, { type: 'use', slot: 0 }, zero))
  advance(state, 44.725, zero)
  assert.equal(state.rolling?.rolled, null)
  assert.equal(state.queue[0]?.element, 'void')
  assert.deepEqual(state.spent, [[1], [0]])
  assert.equal(soloSaveKey, 'rolluminati.duel.4')
  assert.deepEqual(parse(snapshot), snapshot)
  advance(state, 500, zero)
  assert.equal(state.rolling?.rolled, 1)
  assert.deepEqual(parse({ ...snapshot, version: 4 }), snapshot)
})

test('a queued Void retains its reservation after an earlier item is consumed and the duel is resumed', () => {
  const snapshot = setup([['potion', 'void'], []])
  const state = snapshot.state
  state.hp[0] = 90
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }, six))
  assert.ok(act(state, 0, { type: 'use', slot: 1 }, six))
  assert.ok(act(state, 0, { type: 'use', slot: 0 }, six))
  assert.equal(state.queue[0]?.itemSlot, 0)
  assert.deepEqual(state.inventory[0], ['void'])
  const restored = parse(snapshot)
  assert.deepEqual(restored, snapshot)
  assert.ok(restored)
  assert.equal(act(restored.state, 0, { type: 'use', slot: 0 }, six), false)
  advance(restored.state, 1949, six)
  assert.deepEqual(restored.state.inventory[0], ['void'])
  assert.equal(restored.state.dice.length, 1)
  advance(restored.state, 1, six)
  assert.deepEqual(restored.state.inventory[0], [])
  assert.equal(restored.state.dice.length, 0)
  assert.equal(restored.state.events.at(-1)?.item, 'void')
})

test('solo saves validate distinct pending Void slots and consume each copy once', () => {
  const snapshot = setup([['void', 'void'], []])
  const state = snapshot.state
  assert.ok(act(state, 0, { type: 'use', slot: 0 }, six))
  assert.ok(act(state, 0, { type: 'use', slot: 1 }, six))
  assert.equal(act(state, 0, { type: 'use', slot: 1 }, six), false)
  rejectPatches(snapshot, [
    { inventory: [['void', 'potion'], []] },
    { queue: [{ ...state.queue[0], itemSlot: 0 }] },
    { queue: [{ ...state.queue[0], itemSlot: 2 }] },
  ])
  advance(state, 650, six)
  assert.deepEqual(state.inventory[0], ['void'])
  assert.equal(state.rolling?.itemSlot, 0)
  const restored = parse(snapshot)
  assert.deepEqual(restored, snapshot)
  assert.ok(restored)
  assert.equal(act(restored.state, 0, { type: 'use', slot: 0 }, six), false)
  advance(restored.state, 650, six)
  assert.deepEqual(restored.state.inventory[0], [])
  assert.equal(restored.state.events.filter(event => event.item === 'void').length, 2)
})

test('a legacy pending Void finishes without charging another equipped copy', () => {
  const snapshot = setup([['void'], []])
  const state = snapshot.state
  state.elapsed = 150
  state.rolling = { side: 0, slot: -1, element: 'void', rolled: 6, remain: 500, duration: 650 }
  const restored = parse(snapshot)
  assert.deepEqual(restored, snapshot)
  assert.ok(restored)
  advance(restored.state, 500, six)
  assert.deepEqual(restored.state.inventory[0], ['void'])
  assert.equal(restored.state.events.at(-1)?.item, 'void')
})

test('a legacy save with three waiting dice in prep drains without admitting new throws', () => {
  const snapshot = setup()
  const state = snapshot.state
  for (const slot of [0, 1, 2]) assert.ok(act(state, 0, { type: 'throw', slot }))
  state.spent[0].push(3)
  state.queue.push({ side: 0, slot: 3, element: defaultTray[3] })
  const restored = parse(snapshot)
  assert.deepEqual(restored, snapshot)
  assert.ok(restored)
  assert.equal(act(restored.state, 0, { type: 'throw', slot: 4 }), false)
  advance(restored.state, 650, six)
  assert.deepEqual(restored.state.queue.map(entry => entry.slot), [2, 3])
  assert.equal(act(restored.state, 0, { type: 'throw', slot: 4 }), false)
  advance(restored.state, 500, six)
  assert.ok(act(restored.state, 0, { type: 'throw', slot: 4 }))
})

test('solo saves retain live counter damage and earned dice across a round reset', () => {
  const snapshot = setup()
  const state = snapshot.state
  rewardAt(state, 0, 'grant-generic')
  assert.ok(act(state, 1, { type: 'throw', slot: 1 }, () => .4))
  advance(state, 650, () => .4)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
  advance(state, 1350, six)
  assert.deepEqual(state.dice[0]?.damagedBy, [state.dice[1]?.id])
  assert.deepEqual(parse(snapshot), snapshot)
  advance(state, 8000, six)
  assert.equal(state.trays[0][8], 'generic')
  assert.ok(act(state, 0, { type: 'throw', slot: 8 }, six))
  advance(state, 1500, six)
  assert.deepEqual(parse(snapshot), snapshot)

  // Reach another round and ensure old grants and spent slots are cleared.
  for (let iteration = 0; iteration < 16; iteration++) {
    advance(state, 5000, six)
    if (state.wager) act(state, state.wager.owner, { type: 'cash-out' }, six)
    assert.deepEqual(parse(snapshot), snapshot)
  }
  assert.ok(state.round >= 2)
  assert.deepEqual(state.spent, [[], []])
  assert.deepEqual(state.trays[0], defaultTray)
})

test('solo saves reopen the wager offer, winner turn and steal at the final gem', () => {
  const snapshot = setup()
  const state = snapshot.state
  advance(state, 50_000, zero)
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 10_000, () => .4)
  assert.equal(state.phase, 'wager')
  assert.equal(state.elapsed, 60_000)
  assert.equal(state.wager?.phase, 'offer')
  assert.deepEqual(parse(snapshot), snapshot)
  assert.ok(act(state, 0, { type: 'wager' }, six))
  assert.ok(act(state, 0, { type: 'roll' }, six))
  assert.equal(state.wager?.phase, 'winner-turn')
  assert.deepEqual(parse(snapshot), snapshot)
  assert.ok(act(state, 0, { type: 'hold' }, six))
  advance(state, 555.333, zero)
  assert.equal(state.wager?.turn, 1)
  assert.equal(state.wager?.phase, 'steal-turn')
  assert.deepEqual(parse(snapshot), snapshot)
  assert.ok(act(state, 1, { type: 'roll' }, zero))
  assert.deepEqual(parse(snapshot), snapshot)
})

test('solo saves preserve an exact-target steal in progress after a bust', () => {
  const snapshot = setup()
  const state = snapshot.state
  rewardAt(state, 0, 'wager')
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }, six))
  advance(state, 10_000, () => .2)
  assert.equal(state.wager?.target, 8)
  assert.ok(act(state, 1, { type: 'wager' }))
  assert.ok(act(state, 1, { type: 'roll' }, six))
  assert.ok(act(state, 1, { type: 'roll' }, () => .5))
  assert.equal(state.wager?.bank, 0)
  assert.equal(state.wager?.turn, 0)
  assert.ok(act(state, 0, { type: 'roll' }, zero))
  assert.ok(act(state, 0, { type: 'roll' }, zero))
  const restored = parse(snapshot)
  assert.deepEqual(restored, snapshot)
  assert.ok(restored)
  assert.deepEqual(restored.state.wager?.ownerRolls, [6, 4])
  assert.ok(act(restored.state, 0, { type: 'roll' }, six))
  assert.deepEqual(restored.state.hp, [100, 100])
  assert.deepEqual(restored.state.inventory[0], ['potion'])
  assert.deepEqual(parse(restored), restored)

  rejectPatches(snapshot, [
    { wager: { ...state.wager, rolls: [4, 4] } },
    { wager: { ...state.wager, ownerRolls: [5, 5] } },
    { wager: { ...state.wager, ownerRolls: [4, 6] } },
    { wager: { ...state.wager, ownerRolls: [7, 3] } },
    { wager: { ...state.wager, ownerRolls: ['<img>', 4] } },
    { events: state.events.filter(({ kind }) => kind !== 'bust') },
  ])
  const legacy = structuredClone(snapshot)
  delete legacy.state.wager?.ownerRolls
  assert.deepEqual(parse(legacy), legacy)
})

test('a roll exactly at its reveal boundary survives a wager and can resume afterward', () => {
  const snapshot = setup()
  const state = snapshot.state
  rewardAt(state, 0, 'wager')
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 9500, six)
  act(state, 0, { type: 'throw', slot: 1 }, six)
  advance(state, 500, zero)
  assert.equal(state.rolling?.rolled, null)
  assert.equal(state.rolling?.remain, 800)
  assert.equal(state.phase, 'wager')
  assert.deepEqual(parse(snapshot), snapshot)
  act(state, 0, { type: 'cash-out' }, six)
  assert.deepEqual(parse(snapshot), snapshot)
  advance(state, 800, six)
  assert.deepEqual(state.dice.map((die) => die.slot), [1])
  assert.equal(state.dice[0]?.expires, 20_800)
  assert.deepEqual(parse(snapshot), snapshot)
})

test('a save with an exact fractional die expiration retains that deadline', () => {
  const snapshot = setup()
  act(snapshot.state, 0, { type: 'throw', slot: 0 })
  advance(snapshot.state, 650, six)
  assert.equal(snapshot.state.dice[0].expires, 10_650)
  const resumed = parse(snapshot)
  assert.deepEqual(resumed, snapshot)
  advance(resumed!.state, 10_000, six)
  assert.deepEqual(resumed!.state.dice, [])
})

test('an older tick-aligned save cannot restore more than ten seconds of die life', () => {
  const snapshot = setup()
  act(snapshot.state, 0, { type: 'throw', slot: 0 })
  advance(snapshot.state, 650, six)
  snapshot.state.dice[0].expires = 11_000
  const resumed = parse(snapshot)
  assert.equal(resumed?.state.dice[0].expires, 10_650)
  advance(resumed!.state, 9999, six)
  assert.equal(resumed!.state.dice.length, 1)
  advance(resumed!.state, 1, six)
  assert.deepEqual(resumed!.state.dice, [])
})

test('malformed, incomplete and stale solo saves are ignored', () => {
  const snapshot = setup()
  for (const raw of [null, '', 'not json', '{', '[]', 'null', 'true', ' '.repeat(65_537)]) {
    assert.equal(parseSoloSnapshot(raw, 4), null, String(raw?.slice(0, 15)))
  }
  for (const data of [
    { ...snapshot, version: 2 },
    { ...snapshot, version: 3 },
    { ...snapshot, level: 'legendary' },
    { ...snapshot, cast: [1, 4] },
    { ...snapshot, cast: { 0: 0, 1: 1, length: 2 } },
    { ...snapshot, state: null },
    { ...snapshot, state: { phase: 'play' } },
    { ...snapshot, state: { ...snapshot.state, queue: undefined } },
  ]) assert.equal(parse(data), null, JSON.stringify(data))
})

test('solo saves reject out-of-range clocks, HP, trays, items and spent slots', () => {
  const snapshot = setup()
  rejectPatches(snapshot, [
    { phase: 'over' }, { winner: 0 }, { round: 0 }, { segment: 6 },
    { elapsed: 10_000 }, { elapsed: -0.1 }, { hp: [100, 0] }, { hp: [100, 101] },
    { charm: [0, 3.5] }, { inventory: [[], ['void', 'potion', 'charm']] },
    { inventory: [['heal'], []] }, { trays: [defaultTray.slice(1), defaultTray] },
    { trays: [{ length: defaultTray.length }, defaultTray] },
    { trays: [[...defaultTray, 'generic'], defaultTray] },
    { spent: [[0, 0], []] }, { spent: [[8], []] }, { spent: [[-1], []] },
  ])
})

test('solo saves reject invalid dice, combat occupancy, gem grades and event references', () => {
  const snapshot = setup()
  const state = snapshot.state
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
  advance(state, 2000, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 1 }, six))
  assert.ok(act(state, 1, { type: 'throw', slot: 0 }, six))
  const [die] = state.dice
  const [event] = state.events
  const [gem, pending, ...others] = state.gems
  const [entry] = state.queue
  const rolling = state.rolling!
  rejectPatches(snapshot, [
    { dice: [die, { ...die, id: 2 }] }, { dice: [{ ...die, expires: state.elapsed }] },
    { dice: [{ ...die, expires: state.elapsed + 10_001 }] }, { dice: [{ ...die, value: 7 }] },
    { dice: [{ ...die, element: 'fire' }] }, { dice: [{ ...die, side: 3 }] },
    { dice: [{ ...die, slot: -1 }] }, { dice: [{ ...die, id: 50 }] },
    { dice: [{ ...die, damagedBy: [die.id], value: die.value - 1 }] },
    { events: [{ ...event, amount: 5 }] }, { events: [event, event] }, { events: [{ ...event, kind: 'invented' }] },
    { gems: [{ ...gem, control: [2, 1] }, pending, ...others] },
    { gems: [{ ...gem, control: [1.5, 0] }, pending, ...others] },
    { gems: [{ ...gem, grade: 'refined', winner: 0 }, pending, ...others] },
    { gems: [gem, { ...pending, control: [1, 0] }, ...others] },
    { gems: [gem, { ...pending, reward: gem.reward }, ...others] },
    { queue: [entry, entry] }, { queue: [{ ...entry, element: 'void' }] },
    { queue: [{ side: 0, slot: 0, element: die.element }] },
    { rolling: null }, { rolling: { ...rolling, rolled: 3 } }, { rolling: { ...rolling, remain: -1 } },
    { rolling: { ...rolling, duration: 720 } }, { rolling: { ...rolling, remain: 600, rolled: null } },
  ])
})

test('solo saves reject inconsistent or already resolved wagers', () => {
  const snapshot = setup()
  const state = snapshot.state
  rewardAt(state, 0, 'wager')
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 10_000, () => .4)
  assert.ok(state.wager)
  rejectPatches(snapshot, [
    { wager: null }, { elapsed: 9999 },
    ...[
      { owner: 1 }, { turn: 8 }, { phase: 'timeout' }, { prize: 'shield' }, { target: 17 },
      { rolls: [5] }, { bank: 1 }, { damage: 24 },
      { ownerRolls: [1] }, { phase: 'winner-turn', rolls: [6, 6] },
      { phase: 'steal-turn', turn: 1, bank: 0 },
      { phase: 'steal-turn', turn: 1, bank: 3, rolls: [4] },
    ].map(patch => ({ wager: { ...state.wager, ...patch } })),
  ])
})

test('every in-progress state produced by seeded play remains reloadable', () => {
  for (const seed of [8, 41, 97]) {
    let entropy = seed
    const rng = () => {
      entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0
      return entropy / 2 ** 32
    }
    const snapshot = setup([['void', 'potion'], ['charm', 'feather']])
    const state = snapshot.state
    for (let step = 0; step < 300 && state.phase !== 'over'; step++) {
      if (state.wager) {
        const { turn, phase, rolls } = state.wager
        const action = phase === 'offer' ? (rng() < .15 ? 'cash-out' : 'wager') :
          phase === 'winner-turn' && rolls.length && rng() < .5 ? 'hold' : 'roll'
        act(state, turn, { type: action }, rng)
      } else {
        const side = rng() < .5 ? 0 : 1
        if (rng() < .15) act(state, side, { type: 'use', slot: 0 }, rng)
        else act(state, side, { type: 'throw', slot: Math.floor(rng() * state.trays[side].length) }, rng)
      }
      advance(state, 300 + rng() * 600, rng)
      if (state.winner === null) {
        assert.deepEqual(parse(snapshot), snapshot, `seed ${seed}, step ${step}`)
      }
    }
  }
})

test('solo saves preserve an armed charm and reject inconsistent charge and slot pairs', () => {
  const snapshot = setup([['potion', 'charm'], []])
  const state = snapshot.state
  state.hp[0] = 50
  assert.ok(act(state, 0, { type: 'use', slot: 1 }, zero))
  assert.deepEqual(state.charmSlot, [1, null])
  assert.deepEqual(parse(snapshot), snapshot)
  rejectPatches(snapshot, [
    { charmSlot: undefined }, { charmSlot: [null, null] }, { charmSlot: [0, null] },
    { charmSlot: [1, 0] }, { charmSlot: [1.25, null] }, { charm: [0, 0] },
    { inventory: [['potion', 'void'], []] },
  ])
  assert.ok(act(state, 0, { type: 'use', slot: 0 }, zero))
  assert.deepEqual(state.charmSlot, [0, null])
  assert.deepEqual(parse(snapshot), snapshot)
  for (let slot = 0; slot < 3; slot++) {
    assert.ok(act(state, 0, { type: 'throw', slot }, zero))
    advance(state, 1300, zero)
    assert.deepEqual(parse(snapshot), snapshot)
  }
  assert.deepEqual(state.charm, [0, 0])
  assert.deepEqual(state.charmSlot, [null, null])
  assert.deepEqual(state.inventory[0], [])
})

test('Exhibition saves permit every mirror pairing and still validate both cast indices', () => {
  for (const animal of [0, 1, 2, 3]) {
    const snapshot: Snapshot = { ...setup(), cast: [animal, animal] }
    assert.deepEqual(parse(snapshot), snapshot)
  }
  assert.equal(parse({ ...setup(), cast: [4, 4] }), null)
})

test('solo saves validate the campaign and permit the scheduled mirror match', () => {
  let campaign = createCampaign(0, six)
  const snapshot: Snapshot = { ...setup(), cast: [0, campaign.opponent], campaign }
  assert.deepEqual(parse(snapshot), snapshot)
  const win = { ...snapshot.state, phase: 'over' as const, winner: 0 as const, hp: [88, 0] as [number, number] }
  for (let stage = 1; stage <= 5; stage++) {
    campaign = advanceCampaign(campaign, win, six)
    const duel: Snapshot = { ...snapshot, cast: [campaign.player, campaign.opponent], campaign }
    assert.deepEqual(parse(duel), duel)
    assert.equal(parse({ ...duel, cast: [1, campaign.opponent] }), null)
    assert.equal(parse({ ...duel, campaign: { ...campaign, score: -1 } }), null)
    assert.equal(parse({ ...duel, campaign: { ...campaign, status: 'lost' } }), null)
  }
  assert.equal(parse({ ...snapshot, campaign: null }), null)
  const { reserve: _reserve, ...legacy } = snapshot.campaign!
  assert.deepEqual(parse({ ...snapshot, campaign: { ...legacy, playerItems: [] } })?.campaign?.reserve, [])
})

test('Campaign saves retain a lethal sixth-gem prize for challenger setup', () => {
  const campaign = createCampaign(0, six)
  const snapshot: Snapshot = { ...setup([['charm'], []]), cast: [0, campaign.opponent], campaign }
  const state = snapshot.state
  state.hp[1] = 4
  advance(state, 50_000, six)
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
  advance(state, 1300, six)
  advance(state, 8700, zero)
  assert.ok(act(state, 0, { type: 'wager' }, six))
  assert.ok(act(state, 0, { type: 'roll' }, six))
  assert.equal(state.winner, 0)
  const saved = parse(snapshot)
  assert.deepEqual(saved, snapshot)
  assert.ok(saved?.campaign)
  assert.deepEqual(advanceCampaign(saved.campaign, saved.state, six).reserve, [{ item: 'charm' }, { item: 'potion' }])
  assert.equal(parse({ ...snapshot, campaign: undefined }), null)
  assert.equal(parse({ ...snapshot, state: { ...state, events: state.events.slice(0, -1) } }), null)
})

test('solo hand layout is optional and cannot hide, duplicate or manufacture dice', () => {
  const saved = setup()
  const {state} = saved
  rewardAt(state,0,'grant-generic')
  act(state,0,{type:'throw',slot:7},six)
  advance(state,10000,six)
  const legacy = parse(saved)
  assert.ok(legacy)
  assert.equal(legacy.hand,undefined)
  const slots = [0,1,2,3,4,5,6,8]
  const sortedOrder = slots.slice().reverse()
  for (const scrollFraction of [-0.01,1.1,'1',null]) {
    assert.deepEqual(parse({...saved,hand:{slots,sortedOrder,scrollFraction}})?.hand,{slots,sortedOrder})
  }
  for (const hand of [{slots},{slots,sortedOrder},{slots,scrollFraction:.45},{slots,sortedOrder,scrollFraction:1}]) {
    assert.deepEqual(parse({...saved,hand})?.hand,hand)
  }
  for (const hand of [
    null, {}, {slots:[0,1,2,3,4,5,6,7]}, {slots:[0,1,2,3,4,5,6,9]},
    {slots:[8,1,2,3,4,5,6,7]}, {slots:[0,1,2,3,4,5,8,8]},
    {slots,sortedOrder:[0,1]}, {slots,sortedOrder:[0,1,2,3,4,5,6,6]},
    {slots,sortedOrder:[0,1,2,3,4,5,6,7]}, {slots,sortedOrder:'bad'},
  ]) assert.deepEqual(parse({...saved,hand}),legacy)
})
