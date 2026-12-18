import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { createCampaign, leaderboardKey } from '../src/campaign'
import type { CampaignRun, LeaderboardEntry } from '../src/campaign'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import type { Snapshot } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Item, Pair, Side, State } from '../src/types'

const six = () => 0.99
const preferences = {
  tray: defaultTray,
  difficulty: 'easy',
  animal: 0,
  opponent: 1,
  music: false,
  ambience: false,
  effects: false,
  reduce: true,
  cover: 'nocturne',
  field: 'eclipse',
  wins: 0,
  losses: 0,
  inventory: [],
  loadouts: {},
}

async function setupPage(page: Page, fixture?: Snapshot) {
  const serialized = fixture ? JSON.stringify(fixture) : null
  if (serialized) expect(parseSoloSnapshot(serialized, 4)).toBeTruthy()
  await page.addInitScript(
    ({ preferences, serialized, key }) => {
      if (!sessionStorage.getItem('campaign-test-ready')) {
        localStorage.setItem('rolluminati.1', JSON.stringify(preferences))
        if (serialized) localStorage.setItem(key, serialized)
        sessionStorage.setItem('campaign-test-ready', 'yes')
      }
      Math.random = () => 0.99
    },
    { preferences, serialized, key: soloSaveKey },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
}

const press = (page: Page, selector: string) => page.locator(selector).press('Enter')
const save = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as Snapshot, soloSaveKey)
const scores = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!) as LeaderboardEntry[], leaderboardKey)
const dialog = (page: Page) => page.locator('#panel')

async function resume(page: Page) {
  await press(page, '#solo')
  await press(page, '#continue')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
}

function nextDamage(winner: Side, items: Pair<Item[]> = [[], []]): State {
  const state = createGame([defaultTray, defaultTray], six, items)
  act(state, winner, { type: 'throw', slot: 0 })
  advance(state, 9800, six)
  state.hp[winner === 0 ? 1 : 0] = 4
  return state
}

function stage(index: number, score = 80 * index): CampaignRun {
  const run = createCampaign(0, six)
  return { ...run, stage: index, opponent: run.opponents[index], score }
}

function snapshot(run: CampaignRun, state: State): Snapshot {
  return { campaign: run, cast: [run.player, run.opponent], level: 'easy', state }
}

async function finishAtNextGem(page: Page) {
  await page.clock.fastForward(300)
  await page.clock.fastForward(925)
  await expect(dialog(page).locator('.outcome')).toBeVisible()
}

test('Play vs CPU starts Campaign without opening the mode picker', async ({ page }) => {
  await setupPage(page)
  await press(page, '#solo')
  await expect(page.locator('#mode')).toHaveAccessibleName('Game mode · Campaign')
  await press(page, '#begin')
  const game = await save(page)
  expect(game.campaign?.stage).toBe(0)
  expect(game.state.inventory).toEqual([['charm'], []])
})

test('Campaign menu explains the stage kit and starts the first challenger with it', async ({ page }) => {
  await setupPage(page)
  await press(page, '#solo')
  await expect(page.locator('#mode')).toHaveAccessibleName('Game mode · Campaign')
  await press(page, '#mode')
  await expect(dialog(page)).toContainText('Defeat three challengers and your own reflection')
  await press(page, '#leaderboard')
  await expect(dialog(page)).toContainText('Defeat the fourth challenger to enter Endless.')
  await press(page, '#done')
  await press(page, '#campaign')
  await expect(page.locator('#opponent')).toHaveText('CPU Drawn')
  await press(page, '#edit-items')
  await expect(dialog(page)).toContainText('Start with a Lucky Charm')
  await expect(dialog(page)).toContainText('Equip up to two items before the next duel')
  await press(page, '#done')
  await press(page, '#begin')
  const game = await save(page)
  expect(game.campaign?.stage).toBe(0)
  expect(game.campaign?.opponents).toEqual([1, 2, 3, 0])
  expect(game.state.inventory).toEqual([['charm'], []])
  expect(game.cast).toEqual([0, 1])
  expect(game.state.trays[0]).toEqual(defaultTray)
  expect(game.state.spent[0]).toEqual([])
  await expect(page.locator('.board .tray button.slot:enabled')).toHaveCount(8)
  await expect(page.locator('#count .eyebrow')).toHaveText('Campaign 1 of 4')
})

for (const policy of ['personality', 'mirror', 'manual', 'random'] as const) {
  test(`Exhibition starts with the ${policy} CPU kit`, async ({ page }) => {
    await setupPage(page)
    await press(page, '#solo')
    await press(page, '#mode')
    await press(page, '#exhibition')
    await press(page, '#edit-items')
    await press(page, '#panel [data-item="potion"]')
    await press(page, '#panel #save')
    if (policy !== 'personality') {
      await press(page, '#mode')
      await press(page, '#cpu-items')
      await press(page, `#${policy}`)
    }
    if (policy === 'manual') {
      const selected = await page.locator('#panel [data-item][aria-pressed="true"]')
        .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('data-item')))
      for (const item of selected) await press(page, `#panel [data-item="${item}"]`)
      await press(page, '#panel [data-item="feather"]')
      await press(page, '#panel #save')
    }
    await press(page, '#begin')
    const game = await save(page)
    expect(game.campaign).toBeUndefined()
    expect(game.state.inventory[0]).toEqual(['potion'])
    const cpu = {
      personality: ['void', 'feather'],
      mirror: ['potion'],
      manual: ['feather'],
      random: ['void', 'charm'],
    }[policy]
    expect(game.state.inventory[1]).toEqual(cpu)
    if (policy === 'personality') {
      expect(game.state.trays[1]).toEqual(['water', 'electric', 'generic', 'water', 'fire', 'grass', 'ground', 'electric'])
    }
    if (policy === 'random') expect(new Set(game.state.inventory[1]).size).toBe(2)
  })
}

test('Exhibition lets all four duelists mirror and resumes the chosen pair after a save', async ({ page }) => {
  await setupPage(page)
  await press(page, '#solo')
  await press(page, '#mode')
  await press(page, '#exhibition')
  const cards = page.locator('.casting .animal')
  await expect(cards).toHaveCount(4)
  for (const card of await cards.all()) {
    const name = await card.locator('strong').innerText()
    await press(page, '#animal')
    await card.press('Enter')
    await press(page, '#opponent')
    await card.press('Enter')
    await card.press('Enter')
    await expect(page.locator('#animal')).toContainText(name)
    await expect(page.locator('#opponent')).toContainText(name)
    await expect(card).toHaveAttribute('aria-pressed', 'true')
  }
  await press(page, '#begin')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await page.keyboard.press('1')
  await press(page, '#table-menu')
  await press(page, '#save-exit')
  await expect(page.locator('#solo')).toBeVisible()
  const exhibition = await save(page)
  expect(exhibition.cast).toEqual([3, 3])
  expect(exhibition.campaign).toBeUndefined()
  expect(exhibition.state.spent[0]).toEqual([0])
  await page.reload()
  await resume(page)
  const reloaded = await save(page)
  expect(reloaded.cast).toEqual(exhibition.cast)
  expect(reloaded.state.spent).toEqual(exhibition.state.spent)
})

test('a Campaign defeat restarts the campaign instead of advancing the challenger', async ({ page }) => {
  const run = stage(2)
  await setupPage(page, snapshot(run, nextDamage(1)))
  await resume(page)
  await finishAtNextGem(page)
  await expect(dialog(page).locator('#heading')).toHaveText('Defeat')
  await expect(dialog(page)).toContainText('Score · 160')
  await expect(page.locator('#name-entry')).toHaveCount(0)
  await expect(page.locator('#again')).toHaveText('Restart campaign')
  await press(page, '#again')
  await expect(page.locator('#mode')).toHaveAccessibleName('Game mode · Campaign')
  await press(page, '#begin')
  const fresh = await save(page)
  expect(fresh.campaign?.stage).toBe(0)
  expect(fresh.campaign?.score).toBe(0)
  expect(fresh.state.hp).toEqual([100, 100])
  expect(fresh.state.inventory).toEqual([['charm'], []])
})

test('the next Campaign round keeps both fighters’ HP and does not restore a spent Charm', async ({ page }) => {
  const state = createGame([defaultTray, defaultTray], six, [['charm'], []])
  act(state, 0, { type: 'use', slot: 0 })
  for (let slot = 0; slot < 3; slot++) act(state, 0, { type: 'throw', slot })
  advance(state, 59_800, six)
  expect(state.inventory[0]).toEqual([])
  expect(state.round).toBe(1)
  await setupPage(page, snapshot(stage(0), state))
  await resume(page)
  await page.clock.fastForward(300)
  await expect(dialog(page).locator('#heading')).toHaveText('End of round 1')
  const next = await save(page)
  expect(next.state.round).toBe(2)
  expect(next.state.hp).toEqual(state.hp)
  expect(next.state.inventory).toEqual([[], []])
  expect(next.state.charmSlot).toEqual([null, null])
  await press(page, '#keep-dice')
  await expect(page.locator('#items [data-item="charm"]')).toHaveCount(0)
})

test('the mirror win unlocks Endless and a loss can save an escaped leaderboard name', async ({ page }) => {
  const run = stage(3)
  const mirror = nextDamage(0, [['void'], ['charm']])
  mirror.hp[0] = 41
  await setupPage(page, snapshot(run, mirror))
  await resume(page)
  await finishAtNextGem(page)
  await expect(dialog(page)).toContainText('Score · 281')
  await expect(page.locator('#again')).toHaveText('Begin Endless')
  await press(page, '#again')
  await expect(dialog(page).locator('#heading')).toHaveText('Endless items')
  // Only the player's owned Void can be selected on the next challenger.
  const oldVoid = page.locator('#items [data-item="void"]')
  const newVoid = dialog(page).locator('.item-list [data-item="void"]')
  await expect(oldVoid).toHaveCount(1)
  await expect(page.locator('.carry [data-item="charm"]')).toHaveCount(1)
  await expect(newVoid).toHaveAttribute('aria-pressed', 'true')
  await newVoid.press('Enter')
  await expect(newVoid).toHaveAttribute('aria-pressed', 'false')
  await expect(dialog(page).locator('[data-item="charm"], [data-item="potion"], #random-items')).toHaveCount(0)
  await expect(oldVoid).not.toHaveAttribute('aria-pressed')
  await press(page, '#panel #save')
  const endless = await save(page)
  expect(endless.campaign).toMatchObject({ mode: 'endless', stage: 4, score: 281, endlessWins: 0 })
  expect(endless.cast[0]).not.toBe(endless.cast[1])
  expect(endless.state.hp).toEqual([100, 100])
  expect(endless.state.inventory[0]).toEqual([])
  expect(endless.campaign?.reserve).toEqual([{ item: 'void' }])
  expect(endless.state.inventory[1]).toHaveLength(2)
  expect(new Set(endless.state.inventory[1]).size).toBe(2)

  // Restore a real, validated combat state just before the CPU's lethal gem
  // rather than playing a long, timing-dependent fight in this controller test.
  const losing = { ...endless, state: nextDamage(1, endless.state.inventory) }
  const serialized = JSON.stringify(losing)
  expect(parseSoloSnapshot(serialized, 4)).toBeTruthy()
  await page.addInitScript(
    ({ key, serialized }) => {
      if (sessionStorage.getItem('campaign-endless-fixture-ready')) return
      // Install after the old page saves its live match on pagehide.
      localStorage.setItem(key, serialized)
      sessionStorage.setItem('campaign-endless-fixture-ready', 'yes')
    },
    { key: soloSaveKey, serialized },
  )
  await page.reload()
  await resume(page)
  await finishAtNextGem(page)
  await expect(dialog(page)).toContainText('Score · 281')
  await expect(dialog(page)).toContainText('Endless wins · 0')
  await page.locator('#score-name').fill('   ')
  await press(page, '#enter-score')
  await expect(page.locator('#score-error')).toHaveText('Enter a name.')
  const name = '<img src=x>'
  await page.locator('#score-name').fill(name)
  await press(page, '#enter-score')
  await expect(dialog(page).locator('#heading')).toHaveText('Leaderboard')
  await expect(page.locator('.scores li span')).toHaveText(name)
  await expect(page.locator('.scores li img')).toHaveCount(0)
  await expect(page.locator('.scores li strong')).toHaveText('281')
  expect(await scores(page)).toEqual([expect.objectContaining({ name, score: 281 })])

  await press(page, '#panel #done')
  await press(page, '#solo')
  await press(page, '#mode')
  await press(page, '#leaderboard')
  await expect(page.locator('.scores li span')).toHaveText(name)
  await expect(page.locator('.scores li')).toHaveCount(1)
})

test('Endless shows both Charm reserves and keeps the remaining copy after removal', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const run: CampaignRun = {...stage(3), mode:'endless', stage:4, opponent:1,
    playerItems:['charm','charm'], cpuItems:['potion','void'], endlessWins:1}
  const state = nextDamage(0, [['charm','charm'], []])
  state.charmReserve = [[1,2], []]
  await setupPage(page, snapshot(run,state))
  await resume(page)
  await finishAtNextGem(page)
  await press(page,'#again')
  const first = dialog(page).locator('[data-item="charm"]').filter({hasText:'1 charge left'})
  const second = dialog(page).locator('[data-item="charm"]').filter({hasText:'2 charges left'})
  await expect(first).toBeInViewport({ratio:.98})
  await expect(second).toBeInViewport({ratio:.98})
  if (process.env.CHARM_CAPTURE) await page.screenshot({path:'.cache/charm-'+test.info().project.name+'.png'})
  await expect(dialog(page).locator('#save')).toBeInViewport({ratio:.98})
  await first.press('Enter')
  await expect(first).toHaveAttribute('aria-pressed','false')
  await expect(second).toHaveAttribute('aria-pressed','true')
  await press(page,'#panel #save')
  expect((await save(page)).state.charmReserve?.[0]).toEqual([2])
  expect((await save(page)).campaign?.reserve).toEqual([{ item: 'charm', charges: 1 }])
  await page.clock.fastForward(3100)
  await page.clock.runFor(100)
  const carried = page.locator('#items [data-item="charm"]')
  await expect(carried).toContainText('Arm · 2 left')
  if (process.env.CHARM_CAPTURE) await page.screenshot({path:'.cache/arm-'+test.info().project.name+'.png'})
  await carried.press('Enter')
  await expect(carried).toContainText('2 left')
  await expect(carried).toBeDisabled()
})
