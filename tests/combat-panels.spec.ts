import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

type Trace = { panel: string; duration: number }
type MotionWindow = typeof window & { combatPanelTrace: Trace[] }

async function openWager(page: Page, reduce: boolean) {
  const six = () => 0.99
  const state = createGame([defaultTray, defaultTray], six)
  const wagerIndex = state.gems.findIndex((gem) => gem.reward === 'wager')
  const first = state.gems[0]
  state.gems[0] = state.gems[wagerIndex]
  state.gems[wagerIndex] = first
  expect(act(state, 0, { type: 'throw', slot: 0 }, six)).toBe(true)
  advance(state, 10_000, six)
  const snapshot = JSON.stringify({ state, cast: [0, 3], level: 'easy' })
  expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()

  await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
  await page.addInitScript(({ key, snapshot, tray, reduce }) => {
    localStorage.setItem(key, snapshot)
    localStorage.setItem('rolluminati.1', JSON.stringify({
      tray, difficulty: 'easy', animal: 0, opponent: 3, music: false, ambience: false, effects: false,
      reduce, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [],
    }))
    const trace: Trace[] = []
    ;(window as MotionWindow).combatPanelTrace = trace
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const motion = animate.call(this, frames, options)
      const combat = document.querySelector('#stage > .board')
      const name = this.matches('[data-wager-departure]') ? 'wager-out'
        : this.matches('[data-panel-curtain]') ? 'dialog-out'
          : this.matches('#panel') ? 'dialog-in' : this.matches('#wager') ? 'wager-in' : ''
      if (combat && name) {
        trace.push({ panel: name, duration: Number(motion.effect?.getTiming().duration) })
        if (name.endsWith('-out')) motion.pause()
      }
      return motion
    }
  }, { key: soloSaveKey, snapshot, tray: defaultTray, reduce })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.locator('#solo').press('Enter')
  await expect(page.locator('#continue')).toBeVisible()
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 10_000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.getByRole('region', { name: 'Wager' })).toBeVisible()
}

const trace = (page: Page) => page.evaluate(() => (window as MotionWindow).combatPanelTrace)
const wagerDeparture = '[data-wager-departure]'
const dialogDeparture = '[data-panel-curtain]'

async function finishDeparture(page: Page, selector: string) {
  const ghost = page.locator(selector)
  await expect(ghost).toHaveAttribute('aria-hidden', 'true')
  await expect(ghost).toHaveJSProperty('inert', true)
  await expect(ghost).toHaveCSS('pointer-events', 'none')
  await ghost.evaluate((node) => node.getAnimations()[0].finish())
  await expect(ghost).toHaveCount(0)
}

test('combat sheets fade briefly while wager resolution, Continue and Resume act at once', async ({ page }) => {
  test.setTimeout(45_000)
  await openWager(page, false)
  await expect.poll(() => trace(page)).toContainEqual({ panel: 'wager-in', duration: 140 })
  await page.locator('#cash').press('Enter')
  await expect(page.getByRole('region', { name: 'Wager' })).toHaveCount(0)
  await expect(page.locator('#wager-continue')).toBeFocused()
  expect(await trace(page)).toContainEqual({ panel: 'wager-out', duration: 120 })
  await finishDeparture(page, wagerDeparture)
  await page.locator('#wager-continue').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator('.hand')).toHaveJSProperty('inert', false)
  await page.keyboard.press('2')
  await expect(page.locator('.tray button.slot').nth(1)).toBeDisabled()
  await finishDeparture(page, dialogDeparture)

  await page.locator('#table-menu').press('Enter')
  await expect(page.locator('#resume')).toBeVisible()
  expect(await trace(page)).toContainEqual({ panel: 'dialog-in', duration: 140 })
  await page.locator('#resume').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  expect(await trace(page)).toContainEqual({ panel: 'dialog-out', duration: 120 })
  await finishDeparture(page, dialogDeparture)
})

test('reduced motion presents and removes combat sheets without visual copies', async ({ page }) => {
  await openWager(page, true)
  await page.locator('#cash').press('Enter')
  await expect(page.locator('#wager-continue')).toBeFocused()
  await page.locator('#wager-continue').press('Enter')
  await page.locator('#table-menu').press('Enter')
  await page.locator('#resume').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await expect(page.locator(wagerDeparture + ', ' + dialogDeparture)).toHaveCount(0)
  expect(await trace(page)).toEqual([])
})
