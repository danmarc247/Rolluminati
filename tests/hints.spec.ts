import { test, expect } from '@playwright/test'
import { createGame, act, advance } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

test('the opening arrow and usable items share one local Hints switch', async ({ page }) => {
  test.setTimeout(50000)
  await page.setViewportSize({ width: 390, height: 844 })
  const six = () => 0.99
  const state = createGame([defaultTray, defaultTray], six, [['potion', 'feather'], []])
  state.hp[0] = 32
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2100, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  const saved = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  await page.addInitScript(
    ({ key, saved }) => {
      localStorage.setItem(key, saved)
    },
    { key: soloSaveKey, saved },
  )
  await page.goto('/')
  const press = async (selector: string) => page.locator(selector).press('Enter')
  const hints = page.getByRole('switch', { name: 'Hints', exact: true })
  await press('#settings')
  await expect(hints).toBeChecked()
  await hints.press('Enter')
  await page.reload()
  await press('#settings')
  await expect(hints).not.toBeChecked()
  await press('#done')
  await press('#solo')
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await press('#continue')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  // Countdown and combat run in separate frame callbacks. Wait for combat time before measuring.
  await page.clock.runFor(550)
  const potion = page.locator('#items [data-item=potion]')
  const arrow = page.locator('.suggestion')
  await expect(potion).not.toHaveClass(/recommended/)
  await expect(arrow).toHaveCount(0)
  await press('#table-menu')
  await press('#options')
  await hints.press('Enter')
  await press('#done')
  await press('#resume')
  await page.clock.fastForward(120)
  await expect(potion).toHaveClass(/recommended/)
  await expect(page.locator('#items [data-item=feather] small')).toHaveText('Automatic')
  await expect(page.locator('.fire .suggestion')).toBeVisible()
  await expect(arrow).toHaveCSS('pointer-events', 'none')
  await expect(page.locator('.opening-note')).toHaveText('Maybe play Fire…?')
  if (process.env.HINT_CAPTURE)
    await page.screenshot({ path: '.cache/hints-' + test.info().project.name + '.png' })
  await potion.press('Enter')
  await expect(page.locator('.fighter.mine > b')).toHaveText('52 HP')
  await press('.slot[data-slot="1"]')
  await page.clock.fastForward(160)
  await expect(arrow).toHaveCount(0)
  await expect(page.locator('.opening-note')).toBeEmpty()
})
