import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  advanceCampaign, campaignMatch, campaignScore, createCampaign, equipCampaignItems, leaderboardKey, parseCampaign,
  readLeaderboard, saveCampaignScore,
} from '../src/campaign'
import type { CampaignRun, LeaderboardEntry } from '../src/campaign'
import type { Item, Pair } from '../src/types'

const last = () => .99
const first = () => 0
const win = (hp: number, inventory: Pair<Item[]> = [[], []]) =>
  ({ phase: 'over' as const, winner: 0 as const, hp: [hp, 0] as Pair<number>, inventory,
    charm: [0, 0] as Pair<number>, charmSlot: [null, null] as Pair<null> })
const loss = { ...win(0), winner: 1 as const, hp: [0, 27] as Pair<number> }

function clearCampaign(): CampaignRun {
  let run = createCampaign(0, last)
  for (const hp of [76, 80, 52, 94]) run = advanceCampaign(run, win(hp), first)
  return run
}

function device() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
  }
}

test('campaign trains against all three rivals and then the chosen duelist', () => {
  for (const player of [0, 1, 2, 3]) {
    let run = createCampaign(player, first)
    assert.equal(run.opponents[3], player)
    assert.deepEqual([...run.opponents].sort(), [0, 1, 2, 3])
    for (const [index, opponent] of run.opponents.entries()) {
      const kit: Item[] = index === 0 ? ['charm'] : []
      const match = campaignMatch(run)
      assert.deepEqual(match, {
        phase: 'campaign', opponent, number: index + 1,
        inventory: [kit, []],
      })
      match.inventory[0].pop()
      assert.deepEqual(campaignMatch(run).inventory, [kit, []])
      assert.deepEqual(parseCampaign(JSON.parse(JSON.stringify(run))), run)
      run = advanceCampaign(run, win(92), last)
    }
    assert.equal(run.mode, 'endless')
    assert.notEqual(run.opponent, player)
    assert.equal(campaignScore(run), 368)
  }
  assert.throws(() => createCampaign(4), /duelist/)
  assert.notDeepEqual(createCampaign(0, first).opponents, createCampaign(0, last).opponents)
})

test('Endless allows repeat rivals, draws two distinct CPU items on confirmation and preserves remaining player items', () => {
  const endless = clearCampaign()
  const next = advanceCampaign(endless, win(33.6, [['feather'], []]), first)
  assert.deepEqual(campaignMatch(endless), {
    phase: 'endless', opponent: 1, number: 5, inventory: [[], ['potion', 'feather']],
  })
  assert.deepEqual(campaignMatch(equipCampaignItems(next, [0]).run), {
    phase: 'endless', opponent: 1, number: 6, inventory: [['feather'], ['potion', 'feather']],
  })
  assert.equal(next.endlessWins, 1)
  assert.equal(campaignScore(next), 76 + 80 + 52 + 94 + 34)
  assert.deepEqual(parseCampaign(JSON.parse(JSON.stringify(next))), next)
  assert.deepEqual(campaignMatch(advanceCampaign(next, win(99), last)).inventory[1], ['void', 'charm'])
})

test('loss ends the run without adding points and leaderboard eligibility requires reaching Endless', () => {
  const storage = device()
  const started = advanceCampaign(createCampaign(0, last), win(85))
  const lostTraining = advanceCampaign(started, loss)
  assert.equal(lostTraining.status, 'lost')
  assert.equal(campaignScore(lostTraining), 85)
  assert.equal(saveCampaignScore(lostTraining, 'Renard', storage), null)
  const endless = clearCampaign()
  assert.equal(saveCampaignScore(endless, 'Renard', storage), null)
  const lostEndless = advanceCampaign(endless, loss)
  assert.equal(campaignScore(lostEndless), 302)
  assert.equal(advanceCampaign(lostEndless, win(100)), lostEndless)
  assert.equal(advanceCampaign(endless, { ...loss, phase: 'play' }), endless)
  assert.equal(saveCampaignScore(lostEndless, '  ', storage), null)
  const entries = saveCampaignScore(lostEndless, '  Extraordinarily long duelist name  ', storage)
  assert.ok(entries)
  assert.equal(entries[0].name, 'Extraordinarily long')
  assert.equal(entries[0].score, 302)
  assert.deepEqual(readLeaderboard(storage), entries)
})

test('campaign validation rejects impossible stages, rival orders, items and score totals', () => {
  const run = createCampaign(0, last)
  for (const patch of [
    { player: 4 }, { opponent: 0 }, { stage: -1 }, { stage: 4 }, { opponents: [1, 2, 2, 0] },
    { opponents: [0, 1, 2, 3] }, { mode: 'exhibition' }, { endlessWins: 1 }, { score: 1 },
    { playerItems: ['potion'] }, { cpuItems: ['potion'] }, { status: 'won' },
    { reserve: [{ item: 'void' }] },
  ]) assert.equal(parseCampaign({ ...run, ...patch }), null, JSON.stringify(patch))

  const endless = clearCampaign()
  for (const patch of [
    { opponent: 0 }, { stage: 3 }, { endlessWins: 1.5 }, { score: 401 }, { score: Infinity },
    { cpuItems: ['charm', 'charm'] }, { cpuItems: ['potion'] }, { playerItems: ['fake'] },
    { reserve: [{ item: 'charm', charges: 3 }] }, { reserve: [{ item: 'void', charges: 1 }] },
    { reserve: [{ item: 'fake' }] },
  ]) assert.equal(parseCampaign({ ...endless, ...patch }), null, JSON.stringify(patch))

  assert.equal(parseCampaign(null), null)
  assert.equal(parseCampaign({}), null)
  assert.equal(parseCampaign('anything'), null)
})

test('leaderboard merges compatible local scores, preserves ties, and caps the table at 100', () => {
  const storage = device()
  const score = campaignScore(clearCampaign())
  const date = '2026-01-01T00:00:00.000Z'
  const older: LeaderboardEntry = { score, date, name: 'Earlier', id: 'existing' }
  const low = Array.from({ length: 104 }, (_, index) => ({ id: String(index), score: index, date, name: 'Other' }))
  storage.setItem(leaderboardKey, JSON.stringify([...low, older, { score: 10000 }, older]))
  const scores = saveCampaignScore(advanceCampaign(clearCampaign(), loss), 'Later', storage)
  assert.ok(scores)
  assert.equal(scores.length, 100)
  assert.deepEqual(scores.slice(0, 3).map(entry => [entry.name, entry.score]), [
    ['Earlier', score], ['Later', score], ['Other', 103],
  ])
  assert.equal(scores.at(-1)?.score, 6)
  assert.deepEqual(readLeaderboard(storage), scores)
})

test('damaged or unavailable local storage does not prevent play', () => {
  const storage = device()
  for (const serialized of ['{', 'null', '{}', ' '.repeat(65_537)]) {
    storage.setItem(leaderboardKey, serialized)
    assert.deepEqual(readLeaderboard(storage), [])
  }
  const unavailable = {
    getItem() { throw new Error('Storage disabled') },
    setItem() { throw new Error('Storage disabled') },
  }
  assert.deepEqual(readLeaderboard(unavailable), [])
  assert.equal(saveCampaignScore(advanceCampaign(clearCampaign(), loss), 'Corbeau', unavailable), null)
})
