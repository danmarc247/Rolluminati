import { portraitPath } from '../scripts/portraits'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

const six = () => 0.99
const click = (page: Page, id: string) => page.locator('#' + id).click({ force: true })
const snapshot = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state as State, soloSaveKey)

async function enter(page: Page, state?: State) {
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  const save = state ? JSON.stringify({ state, cast: [0, 1], level: 'easy' }) : ''
  if (save) expect(parseSoloSnapshot(save, 4)).toBeTruthy()
  await page.addInitScript(
    ({ key, save }) => {
      if (save) localStorage.setItem(key, save)
      Math.random = () => 0.99
    },
    { key: soloSaveKey, save },
  )
  await page.goto('/')
  await click(page, 'solo')
  // Isolate queue capacity from Normal's immediate reservation after reveal.
  if (!state) await page.locator('[data-level=easy]').click({ force: true })
  await click(page, state ? 'continue' : 'begin')
  await expect(page.locator('.board')).toBeVisible()
}

test('countdown queues three dice without revealing a face or advancing control', async ({ page }) => {
  await enter(page)
  for (const key of ['1', '2', '3', '4']) await page.keyboard.press(key)
  await page.clock.fastForward(2500)
  const before = await snapshot(page)
  expect(before.elapsed).toBe(0)
  expect(before.spent[0]).toEqual([0, 1, 2])
  expect(before.rolling?.rolled).toBeNull()
  expect(before.gems[0].control).toEqual([0, 0])
  await expect(page.locator('.queued')).toHaveCount(3)
  await expect(page.locator('.tray button:enabled')).toHaveCount(0)
  await page.clock.fastForward(600)
  await page.clock.fastForward(180)
  await expect(page.locator('.tray button:enabled')).toHaveCount(5)
  await expect(page.locator('.spot.in-air')).toHaveCount(1)
  await page.clock.fastForward(500)
  await expect(page.locator('.total.mine b')).toHaveText('6')
})

for (const draft of [true, false]) {
  test(
    'round end freezes for a recap and ' + (draft ? 'a new hand' : 'the original hand'),
    async ({ page }) => {
      const game = createGame([defaultTray, defaultTray], six, [['potion'], ['feather']])
      advance(game, 59800, six)
      game.hp = [52, 85]
      await enter(page, game)
      await page.clock.fastForward(3100)
      await page.clock.fastForward(250)
      await expect(page.locator('#heading')).toHaveText('End of round 1')
      await page.clock.fastForward(5000)
      const saved = await snapshot(page)
      expect(saved.elapsed).toBe(0)
      expect(saved.round).toBe(2)
      expect(saved.hp).toEqual([52, 85])
      expect(saved.inventory).toEqual([['potion'], ['feather']])
      expect(saved.trays[1]).toEqual(Array(8).fill('generic'))
      if (draft) {
        await click(page, 'new-dice')
        await click(page, 'shuffle')
        await click(page, 'close')
        await expect(page.locator('#heading')).toHaveText('End of round 1')
        await click(page, 'new-dice')
        await page.locator('[data-pick="generic"]').click({ force: true })
        await click(page, 'save')
      } else await click(page, 'keep-dice')
      await expect(page.locator('#round')).toHaveText('Round 2')
      await expect(page.locator('.gem-count:visible')).toHaveCount(0)
      await expect(page.locator('#curtain')).toBeVisible()
      await page.clock.fastForward(3100)
      expect((await snapshot(page)).trays[0][0]).toBe(draft ? 'generic' : 'water')
      await expect(page.locator('.fighter.mine > b')).toHaveText('52 HP')
      await expect(page.locator('.carry.theirs [data-item=feather]')).toHaveCount(1)
      await expect(page.locator('#items [data-item=potion]')).toHaveCount(1)
    },
  )
}

test('a sixth-gem wager and palette switch wait for the owner before the recap', async ({ page }) => {
  const game = createGame([defaultTray, defaultTray], six)
  advance(game, 50000, six)
  expect(game.gems[5].reward).toBe('wager')
  act(game, 0, { type: 'throw', slot: 0 }, six)
  advance(game, 10000, six)
  const damage = game.wager!.damage
  await enter(page, game)
  await page.clock.fastForward(3100)
  await expect(page.locator('#accept')).toBeVisible()
  await click(page, 'light')
  await expect(page.locator('.board')).toHaveAttribute('data-light', 'day')
  await page.clock.fastForward(35000)
  expect((await snapshot(page)).phase).toBe('wager')
  await click(page, 'cash')
  await expect(page.locator('#heading')).toHaveText('Safe Strike')
  await expect(page.locator('#panel')).toContainText(`You dealt ${damage} HP damage. No prize.`)
  await expect(page.locator('#round')).toHaveText('Round 1')
  await expect(page.locator('#clock')).toHaveText('0:00')
  await page.clock.fastForward(3000)
  await expect(page.locator('#heading')).toHaveText('Safe Strike')
  await expect(page.locator('#keep-dice')).toHaveCount(0)
  await click(page, 'wager-continue')
  await expect(page.locator('#keep-dice')).toBeVisible()
  await expect(page.locator('#panel .round-record li b')).toHaveText(['–','–','–','–','–','You'])
  await click(page, 'round-save')
  await expect(page.locator('#solo')).toHaveText('Resume duel')
  await click(page, 'solo')
  await click(page, 'continue')
  await expect(page.locator('#round')).toHaveText('Round 2')
  await expect(page.locator('#wager')).toBeHidden()
})

test('dialog lighting preserves the current settings page and the paused solo state', async ({ page }) => {
  await page.goto('/')
  await click(page, 'settings')
  await click(page, 'panel-sky')
  await expect(page.locator('html')).toHaveClass(/daylight/)
  await expect(page.locator('#heading')).toHaveText('Settings')
  await expect(page.locator('#panel-sky')).toHaveAccessibleName('Switch to night')
  await expect(page.locator('#track')).toHaveText('Vesper Waltz')
  await click(page, 'done')
  await click(page, 'solo')
  await click(page, 'begin')
  await click(page, 'table-menu')
  await click(page, 'options')
  const before = await snapshot(page)
  await click(page, 'settings-rules')
  await expect(page.locator('.rule-pages h3')).toHaveCount(8)
  await click(page, 'rule-back')
  await expect(page.locator('#settings-rules')).toBeFocused()
  expect(await snapshot(page)).toEqual(before)
  await click(page, 'panel-sky')
  await expect(page.locator('.board')).toHaveAttribute('data-light', 'night')
  await click(page, 'done')
  await expect(page.locator('#heading')).toHaveText('Duel paused')
  expect(await snapshot(page)).toEqual(before)
  await click(page, 'resume')
  await expect(page.locator('#panel')).toBeHidden()
})

test('the last gem and all previous control splits survive the new deal and editor', async ({page}) => {
  await page.setViewportSize(process.env.DOC_SHOTS ? {width:390,height:844} : {width:320,height:568})
  const game = createGame([defaultTray,defaultTray],six)
  for (const control of [[6,2],[4,4],[0,0],[1,8],[5,4]] as const) {
    game.gems[game.segment].control = [...control]
    advance(game, 10000, six)
  }
  advance(game,9800,six)
  game.gems[5].control = [3,3]
  await enter(page,game)
  await page.clock.fastForward(3100)
  await page.clock.fastForward(250)
  const record = page.locator('#panel .round-record')
  await expect(page.locator('#clock')).toHaveText('0:00')
  await expect(page.locator('.fighter.mine > b')).toHaveText('75 HP')
  await expect(page.locator('.fighter.theirs > b')).toHaveText('73 HP')
  await expect(page.locator('#timeline .claim')).toHaveText(['You','Tie','–','CPU','You','Tie'])
  await expect(record.locator('li b')).toHaveText(['You','Tie','–','CPU','You','Tie'])
  await expect(record.locator('li span:last-child')).toHaveText(['6–2','4–4','0–0','1–8','5–4','3–3'])
  await expect(record.locator('div b')).toHaveText(['You 2','CPU 1'])
  await expect(record.locator('.split-key span')).toHaveText(['Tie · 4 damage each', '0–0 · No damage'])
  await expect(record.locator('li').nth(1)).toHaveAccessibleName(/neutral 2s, 4 damage each/)
  await expect(record.locator('li').nth(2)).toHaveAccessibleName(/neutral 10s, no damage/)
  const fills = await record.locator('.split-rail').evaluateAll(rails => rails.map(rail =>
    ['::before', '::after'].map(pseudo => Math.round(
      10 * parseFloat(getComputedStyle(rail, pseudo).width) / rail.clientWidth))))
  expect(fills).toEqual([[6,2],[4,4],[0,0],[1,8],[5,4],[3,3]])
  await expect(page.locator('.gem-count')).toHaveText(['2 gems', '1 gem'])
  for (const palette of ['night','day']) {
    await expect(page.locator('#round-save')).toBeInViewport({ratio:.99})
    await expect(page.locator('.board')).toHaveAttribute('data-light', palette)
    if (palette === 'day') await expect.poll(() => page.locator('#panel article').evaluate(node =>
      getComputedStyle(node, '::before').opacity)).toBe('1')
    if (process.env.DOC_SHOTS) await page.screenshot({path:portraitPath('docs/screens/recap-'+palette+'.png')})
    if (process.env.RECAP_SHOTS) await page.screenshot({path:'.cache/recap-'+palette+'.png'})
    if (palette === 'night') await click(page,'panel-sky')
  }
  await click(page,'new-dice')
  await click(page,'close')
  await expect(record.locator('li b')).toHaveText(['You','Tie','–','CPU','You','Tie'])
})
