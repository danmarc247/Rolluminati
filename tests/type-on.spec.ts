import { expect, test } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

for (const [label, reduced, effects] of [
  ['standard', false, true],
  ['muted', false, false],
  ['reduced motion', true, true],
] as const) {
  test(`wager lettering keeps the whole heading and ready controls with ${label}`, async ({ page }) => {
    const six = () => .99
    const state = createGame([defaultTray, defaultTray], six)
    const wager = state.gems.findIndex(({ reward }) => reward === 'wager')
    const firstReward = state.gems[0].reward
    state.gems[0].reward = 'wager'
    state.gems[wager].reward = firstReward
    act(state, 0, { type: 'throw', slot: 0 })
    advance(state, 10_000, six)
    const save = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
    expect(parseSoloSnapshot(save, 4)).toBeTruthy()
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await page.addInitScript(
      ({ key, save, tray, effects }) => {
        localStorage.setItem(key, save)
        localStorage.setItem('rolluminati.1', JSON.stringify({
          tray, difficulty: 'easy', animal: 0, opponent: 1, music: false, ambience: false,
          effects, reduce: false, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [],
        }))
        document.addEventListener('DOMContentLoaded', () => {
          document.documentElement.dataset.letterContacts = '0'
        }, { once: true })
        const connect = AudioNode.prototype.connect
        Object.defineProperty(AudioNode.prototype, 'connect', {
          value(this: AudioNode, destination: AudioNode | AudioParam, ...args: number[]) {
            if (destination === this.context.destination) return destination
            return Reflect.apply(connect, this, [destination, ...args])
          },
        })
        const start = AudioBufferSourceNode.prototype.start
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.playbackRate.value.toFixed(2) === '1.08' && args[1] === 0 &&
              Math.abs((args[2] ?? 0) - 0.067 * 1.08) < .001) {
            const counter = document.documentElement.dataset
            counter.letterContacts = String(Number(counter.letterContacts) + 1)
          }
          return start.apply(this, args)
        }
      },
      { key: soloSaveKey, save, tray: defaultTray, effects },
    )
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto('/')
    await page.locator('#solo').press('Enter')
    // Let the menu accent finish and warm the sampled bank before restoring the wager.
    await expect(page.locator('#continue')).toBeVisible()
    await page.waitForTimeout(300)
    await page.locator('#continue').press('Enter')
    const heading = page.getByRole('heading', { name: 'Take the wager?', exact: true })
    await expect(heading).toBeVisible({ timeout: 10_000 })
    expect(errors).toEqual([])
    await expect(page.getByRole('button', { name: 'Safe Strike', exact: true })).toBeEnabled()
    if (!reduced) {
      await expect(heading.locator('span')).toHaveText('Take the wager?')
      if (effects) {
        await expect.poll(() => page.locator('html').getAttribute('data-letter-contacts')).toMatch(/^[12]$/)
      } else {
        await expect.poll(() => heading.locator('span').evaluate((span) => span.getAnimations().length)).toBe(0)
        await expect(page.locator('html')).toHaveAttribute('data-letter-contacts', '0')
      }
    } else {
      await expect(heading.locator('span')).toHaveCount(0)
      await expect(page.locator('html')).toHaveAttribute('data-letter-contacts', '0')
    }
    await page.getByRole('button', { name: 'Safe Strike', exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: 'Safe Strike', exact: true })).toBeVisible()
    await expect(page.locator('#wager-continue')).toBeEnabled()
  })
}
