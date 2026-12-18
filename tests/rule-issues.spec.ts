import { portraitPath } from '../scripts/portraits'
import { test, expect, type Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { campaignMatch, createCampaign } from '../src/campaign'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray, type State } from '../src/types'

const six = () => .99

async function picture(page: Page, name: string) {
  if (!process.env.DOC_SHOTS || test.info().project.name !== 'firefox') return
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({path: portraitPath('docs/issues/'+name+'.png'), animations:'disabled'})
}

async function resume(page: Page, state: State, campaign?: ReturnType<typeof createCampaign>) {
  const save = JSON.stringify({ state, campaign, cast: [0, campaign?.opponent ?? 1], level: 'easy' })
  expect(parseSoloSnapshot(save, 4)).toBeTruthy()
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(({key, save})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key, save)
    Math.random = () => .99
  }, {key: soloSaveKey, save})
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(epoch.getTime()+1000))
  await page.locator('#continue').press('Enter')
  await page.clock.fastForward(3100)
  await page.clock.runFor(90)
}

test('RI-002 Campaign refreshes the stage kit before the prize receipt is dismissed', async ({page})=>{
  const run = createCampaign(0, six)
  const s = createGame([defaultTray,defaultTray],six,campaignMatch(run).inventory)
  advance(s,50000,six)
  act(s,0,{type:'throw',slot:0},six)
  advance(s,1300,six)
  advance(s,8700,()=>0)
  expect(s.wager).toMatchObject({target:6,prize:'potion'})
  await resume(page,s,run)
  await page.locator('#accept').press('Enter')
  await page.locator('#roll').press('Enter')
  await expect(page.locator('#panel')).toContainText('Prize won · Healing Potion')
  const saved = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).state as State,soloSaveKey)
  expect(saved.round).toBe(2)
  expect(saved.inventory[0]).toEqual(['charm'])
  await picture(page,'campaign-prize')
  await page.locator('#wager-continue').press('Enter')
  await page.locator('#keep-dice').press('Enter')
  await page.clock.fastForward(3100)
  await page.clock.runFor(120)
  await expect(page.locator('#round')).toHaveText('Round 2')
  await expect(page.locator('#items [data-item=charm]')).toBeVisible()
  await expect(page.locator('#items [data-item=potion]')).toHaveCount(0)
  await picture(page,'campaign-kit')
})

test('RI-001 and RI-009 last gem grants and late Void do not carry over',async ({page})=>{
  const s = createGame([defaultTray,defaultTray],six,[['void'],[]])
  ;[s.gems[2].reward,s.gems[5].reward] = [s.gems[5].reward,s.gems[2].reward]
  advance(s,50000,six)
  act(s,0,{type:'throw',slot:0},six)
  advance(s,9000,six)
  s.spent[1]=defaultTray.map((_,slot)=>slot)
  await resume(page,s)
  const item = page.locator('#items [data-item=void]')
  await expect(item).toBeEnabled()
  await expect(item.locator('small')).toHaveText('Too late')
  await expect(item).toHaveAccessibleDescription(/without clearing the table/)
  await expect(item).not.toHaveClass(/recommended/)
  await item.press('Enter')
  await page.clock.runFor(120)
  await expect(page.locator('.queued[title*="void"]')).toBeVisible()
  await picture(page,'late-void')
  await page.clock.runFor(1100)
  await expect(page.locator('#keep-dice')).toBeVisible()
  const saved = await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).state as State,soloSaveKey)
  expect(saved.round).toBe(2)
  expect(saved.events.some(event=>event.kind==='grant')).toBe(true)
  expect(saved.trays[0]).toHaveLength(8)
  expect(saved.inventory[0]).toEqual([])
  expect(saved.events.some(event=>event.item==='void')).toBe(false)
  await page.locator('#keep-dice').press('Enter')
  await page.clock.fastForward(3100)
  await page.clock.runFor(120)
  await expect(page.locator('#round')).toHaveText('Round 2')
  await picture(page,'fresh-tray')
})

test('RI-012 reloading a sixth-gem receipt resumes the settled duel without the recap', async ({page}) => {
  const state = createGame([defaultTray, defaultTray], six)
  advance(state, 50000, six)
  act(state, 0, {type: 'throw', slot: 0}, six)
  advance(state, 10000, six)
  const damage = state.wager!.damage
  await resume(page, state)
  await page.locator('#cash').press('Enter')
  await expect(page.locator('#wager-continue')).toBeVisible()
  await expect(page.locator('#panel')).toContainText(`You dealt ${damage} HP damage.`)
  await picture(page, 'unread-receipt')
  await page.reload()
  await page.locator('#solo').press('Enter')
  await page.locator('#continue').press('Enter')
  await page.clock.fastForward(3100)
  await page.clock.runFor(90)
  await expect(page.locator('.board.live')).toBeVisible()
  await expect(page.locator('#round')).toHaveText('Round 2')
  await expect(page.locator('#wager-continue, #keep-dice')).toHaveCount(0)
  const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state as State, soloSaveKey)
  expect(saved.hp[1]).toBe(100 - damage)
  await picture(page, 'receipt-resumed')
})

test('RI-013 holding five and busting both require an exact six to steal', async ({page}) => {
  const s = createGame([defaultTray, defaultTray], six, [[], []])
  advance(s, 50000, six)
  expect(act(s, 0, {type:'throw', slot:0}, six)).toBe(true)
  advance(s, 1300, six)
  advance(s, 8700, () => 0)
  expect(s.wager).toMatchObject({target:6, prize:'potion'})
  for (const action of ['wager', 'roll', 'roll'] as const) {
    expect(act(s, 0, {type:action}, () => s.wager!.rolls.length ? .4 : .2)).toBe(true)
  }
  expect(s.wager?.rolls).toEqual([2,3])
  await resume(page, s)
  await expect(page.locator('#hold')).toBeEnabled()
  await expect(page.locator('#roll')).toBeEnabled()
  await expect(page.getByRole('region', {name:'Wager'})).toContainText('Roll a 1 to win')
  await page.locator('#roll').evaluate(el => el.blur())
  await picture(page, 'hold-five')
  await page.locator('#hold').press('Enter')
  await expect(page.getByRole('region', {name:'Wager'})).toContainText('must beat 5 without going over 6')
})
