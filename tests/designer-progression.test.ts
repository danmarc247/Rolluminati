import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceCampaign, createCampaign, createCampaignDuel, equipCampaignItems } from '../src/campaign'
import type { CampaignRun } from '../src/campaign'
import { act, advance } from '../src/engine'
import { parseSoloSnapshot } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Element, Pair, State } from '../src/types'

const six = () => .99
const first = () => 0
const trays: Pair<Element[]> = [defaultTray, defaultTray]

function winStage(run: CampaignRun, rng = first) {
  return advanceCampaign(run, {
    phase: 'over', winner: 0, hp: [100, 0], inventory: [[], []], charm: [0, 0], charmSlot: [null, null],
  }, rng)
}

function firstEndless() {
  let run = createCampaign(0, first)
  for (let stage = 0; stage < 4; stage++) run = winStage(run, six)
  return run
}

function knockOutOpponent(state: State) {
  state.gems[0].reward = 'damage'
  state.hp[1] = 4
  assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
  advance(state, 10_000, six)
  assert.equal(state.phase, 'over')
  assert.equal(state.winner, 0)
}

test('the mirror knockout brings unspent Campaign gear into Endless and keeps unequipped copies', () => {
  let run = createCampaign(0, first)
  for (let stage = 0; stage < 3; stage++) {
    run = winStage(run)
  }

  const mirror = createCampaignDuel({ ...run, playerItems: ['void', 'feather'] }, trays, six)
  assert.equal(run.opponent, run.player)
  knockOutOpponent(mirror)
  assert.deepEqual(mirror.inventory, [['void', 'feather'], []])

  const endless = advanceCampaign(run, mirror, six)
  assert.equal(endless.mode, 'endless')
  assert.equal(endless.score, 400)
  const equipped = equipCampaignItems(endless, [0, 0, 2])
  const duel = createCampaignDuel(equipped.run, trays, six, { charges: equipped.charges, previousRound: mirror.round })
  assert.equal(duel.round, 1)
  assert.deepEqual(duel.hp, [100, 100])
  assert.deepEqual(duel.inventory, [['void'], ['void', 'charm']])
  assert.deepEqual(equipped.run.reserve, [{ item: 'feather' }])

  const saved = parseSoloSnapshot(JSON.stringify({
    state: duel, cast: [endless.player, endless.opponent], level: 'normal', campaign: equipped.run,
  }), 4)
  assert.ok(saved?.campaign)
  assert.ok(act(saved.state, 0, { type: 'use', slot: 0 }, six))
  advance(saved.state, 1300, six)
  knockOutOpponent(saved.state)
  const next = advanceCampaign(saved.campaign, saved.state, first)
  assert.deepEqual(next.reserve, [{ item: 'feather' }])
  assert.deepEqual(equipCampaignItems(next, [0]).run.playerItems, ['feather'])
})

test('an Endless match resumed from a save advances from its live inventory, including consumed slots', () => {
  const run: CampaignRun = { ...firstEndless(), playerItems: ['potion', 'feather'] }

  const state = createCampaignDuel(run, trays, six)
  state.hp[0] = 65
  assert.ok(act(state, 0, { type: 'use', slot: 0 }, six))
  assert.deepEqual(state.inventory[0], ['feather'])

  const saved = parseSoloSnapshot(JSON.stringify({
    state, cast: [run.player, run.opponent], level: 'normal', campaign: run,
  }), 4)
  assert.ok(saved?.campaign)
  assert.deepEqual(saved.campaign.playerItems, ['potion', 'feather'])
  knockOutOpponent(saved.state)

  const next = advanceCampaign(saved.campaign, saved.state, first)
  assert.equal(next.endlessWins, 1)
  assert.equal(next.score, 485)
  assert.deepEqual(createCampaignDuel(equipCampaignItems(next, [0]).run, trays, six).inventory, [['feather'], ['potion', 'feather']])
})

for (const armed of [true, false]) {
  test(`an Endless challenger advances the round and carries a partially spent ${armed ? 'armed' : 'disarmed'} Charm`, () => {
    const run: CampaignRun = { ...firstEndless(), playerItems: ['feather', 'charm'] }
    const state = createCampaignDuel(run, trays, six)
    advance(state, 60_000, six)
    assert.ok(act(state, 0, { type: 'use', slot: 1 }, six))
    if (!armed) {
      assert.ok(act(state, 0, { type: 'throw', slot: 0 }, six))
      advance(state, 60_000, six)
      assert.deepEqual(state.charmReserve?.[0], [null, 2])
    }
    knockOutOpponent(state)
    assert.equal(state.charm[0], armed ? 2 : 0)
    const next = advanceCampaign(run, state, first)
    const picked = equipCampaignItems(next, [1])
    const duel = createCampaignDuel(picked.run, trays, six, { charges: picked.charges, previousRound: state.round })
    assert.equal(duel.round, state.round + 1)
    assert.deepEqual(duel.hp, [100, 100])
    assert.deepEqual(duel.charm, [0, 0])
    assert.deepEqual(duel.charmReserve, [[2], []])
    const saved = parseSoloSnapshot(JSON.stringify({
      state: duel, cast: [next.player, next.opponent], level: 'normal', campaign: picked.run,
    }), 4)
    assert.ok(saved)
    assert.ok(act(saved.state, 0, { type: 'use', slot: 0 }, six))
    assert.equal(saved.state.charm[0], 2)

    assert.deepEqual(picked.run.reserve, [{ item: 'feather' }])
  })
}
