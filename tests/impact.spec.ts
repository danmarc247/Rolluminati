import { expect, test } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const six = () => .99
test.describe.configure({ timeout: 45_000 })

for (const { day, reduced, attacker } of [
  { day: false, reduced: false, attacker: 0 },
  { day: true, reduced: false, attacker: 1 },
  { day: false, reduced: true, attacker: 0 },
] as const) {
  test(reduced ? 'reduced motion suppresses the gem hit pulse' : `a gem hit pulses only the struck portrait in ${day ? 'daylight' : 'night'}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    const state = createGame([defaultTray, defaultTray], six)
    expect(act(state, attacker, { type: 'throw', slot: 0 }, six)).toBe(true)
    advance(state, 9800, six)
    state.spent[1] = defaultTray.map((_, slot) => slot)
    const snapshot = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
    expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()
    await page.addInitScript(({ key, snapshot, tray, reduced }) => {
      localStorage.setItem(key, snapshot)
      localStorage.setItem('rolluminati.1', JSON.stringify({
        tray, reduce: reduced, difficulty: 'easy', animal: 0, opponent: 1,
        music: false, ambience: false, effects: false, cover: 'nocturne',
        field: 'eclipse', wins: 0, losses: 0, inventory: [],
      }))
      // Hold the real WAAPI pulse at its peak for observation. The engine
      // still has to resolve the hit and route it to the correct portrait.
      const animate = Element.prototype.animate
      Element.prototype.animate = function (frames, options) {
        const motion = animate.call(this, frames, options)
        if (this.matches('.portrait-impact')) {
          motion.pause()
          motion.currentTime = 130
        }
        return motion
      }
    }, { key: soloSaveKey, snapshot, tray: defaultTray, reduced })

    await page.goto('/')
    await page.locator('#solo').press('Enter')
    const clockStart = new Date('2026-01-03T00:00:00Z')
    await page.clock.install({ time: clockStart })
    await page.clock.pauseAt(new Date(clockStart.getTime() + 1000))
    await page.locator('#continue').press('Enter')
    const board = page.locator('.board')
    await expect(board).toBeVisible()
    await page.clock.fastForward(3100)
    await expect(board).toHaveClass(/\blive\b/)
    if (day) {
      await page.locator('#light').press('Enter')
      await expect(board).toHaveAttribute('data-light', 'day')
    }

    const victim = board.locator(attacker === 0 ? '.fighter.theirs' : '.fighter.mine')
    const striker = board.locator(attacker === 0 ? '.fighter.mine' : '.fighter.theirs')
    await expect(board.locator('.portrait-impact')).toHaveCount(0)
    await page.clock.fastForward(260)
    await expect(victim.locator('b')).toHaveText('77 HP')
    await expect(striker.locator('.portrait-impact')).toHaveCount(0)
    const ring = victim.locator('.faces > .portrait-impact')
    if (reduced) {
      await expect(ring).toHaveCount(0)
      return
    }

    await expect(ring).toHaveAttribute('aria-hidden', 'true')
    await expect(ring).toHaveCSS('pointer-events', 'none')
    const peak = await ring.evaluate((node) => {
      const css = getComputedStyle(node)
      const motion = node.getAnimations().find((animation) => animation.id === 'portrait-impact')!
      return { opacity: Number(css.opacity), duration: motion.effect!.getTiming().duration }
    })
    expect(peak.opacity).toBeGreaterThan(.85)
    expect(peak.duration).toBe(540)
    await ring.evaluate((node) => node.getAnimations()[0].finish())
    await expect(ring).toHaveCount(0)
  })
}
