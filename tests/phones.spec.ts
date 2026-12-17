import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { defaultTray } from '../src/types'

const phones = [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 414, height: 896 },
  { width: 430, height: 932 },
]

test.use({
  reducedMotion: 'no-preference',
  hasTouch: true,
  launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
})
test.skip(
  ({ browserName }) => browserName !== 'firefox',
  'This suite exercises the primary portrait Firefox layout.',
)

async function onEachPhone(page: Page, stage: string, verify: () => Promise<void>) {
  for (const viewport of phones) {
    await test.step(`${stage} at ${viewport.width}×${viewport.height}`, async () => {
      await page.setViewportSize(viewport)
      await verify()
      const { width, height, scrollWidth } = await page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
      }))
      expect({ width, height }).toEqual(viewport)
      expect(scrollWidth).toBeLessThanOrEqual(viewport.width)
    })
  }
}

// Test the actual hit target and horizontal scroll container, since document
// overflow alone can hide a clipped control inside the full-screen stage.
async function reachable(controls: Locator, count: number, allowVerticalScroll = false) {
  await expect(controls).toHaveCount(count)
  await expect(controls.and(controls.page().getByRole('button', { name: /\S/ }))).toHaveCount(count)
  await expect
    .poll(() =>
      controls.evaluateAll((nodes, scroll) =>
        nodes.flatMap((node) => {
          const label = node.id || node.getAttribute('aria-label') || node.textContent?.trim()
          if (!node.checkVisibility()) return [label + ' is hidden']
          if (node.matches(':disabled') || node.closest('[aria-disabled="true"]')) return [label + ' is disabled']
          if (scroll) node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
          const box = node.getBoundingClientRect()
          const x = box.left + box.width / 2
          const y = box.top + box.height / 2
          if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1) {
            return [label + ' is outside viewport']
          }
          for (let ancestor = node.parentElement; ancestor; ancestor = ancestor.parentElement) {
            const { overflowX } = getComputedStyle(ancestor)
            if (overflowX === 'visible') continue
            const clip = ancestor.getBoundingClientRect()
            if (box.left < clip.left - 1 || box.right > clip.right + 1) return [label + ' is clipped horizontally']
          }
          return node.contains(document.elementFromPoint(x, y)) ? [] : [label + ' is covered at center']
        }), allowVerticalScroll,
      ),
    )
    .toEqual([])
}

test('phone controls fit through home, casting, and a live duel in both themes', async ({ page }) => {
  test.setTimeout(60_000)
  // Measure steady-state layout, while the separate test below runs real motion.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript((tray) => {
    Math.random = () => 0.99
    localStorage.setItem('rolluminati.1', JSON.stringify({
      tray, difficulty: 'easy', animal: 0, opponent: 1, music: false, ambience: false, effects: false,
      reduce: true, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [], loadouts: {},
    }))
  }, defaultTray)
  await page.setViewportSize(phones[0])
  await page.goto('/')

  const home = page.getByRole('navigation', { name: 'Main menu' })
  const titleSwitch = page.locator('#eclipse')
  await expect(titleSwitch).toHaveAccessibleName('Switch to day')
  await onEachPhone(page, 'Night home', () => reachable(home.getByRole('button'), 7))
  await titleSwitch.click()
  await expect(titleSwitch).toHaveAccessibleName('Switch to night')
  await expect(titleSwitch).toBeEnabled({ timeout: 8000 })
  await onEachPhone(page, 'Day home', () => reachable(home.getByRole('button'), 7))

  await home.locator('#solo').click()
  await page.locator('#mode').click()
  await page.locator('#exhibition').click()
  const cast = page.locator('.casting')
  const animals = cast.locator('button.animal')
  const castSwitch = cast.locator('#cast-sky')
  await expect(cast).toBeVisible()
  await expect(page.locator('#panel')).toBeHidden()
  const checkCast = async () => {
    await reachable(animals, 4, true)
    await reachable(cast.locator('#edit-dice, #edit-items, #begin'), 3, true)
  }
  await expect(castSwitch).toHaveAccessibleName(/^Switch to (day|night)$/)
  const castStartsAtNight = (await castSwitch.getAttribute('aria-label')) === 'Switch to day'
  await onEachPhone(page, castStartsAtNight ? 'Night casting' : 'Day casting', checkCast)
  await castSwitch.click()
  await expect(castSwitch).toHaveAccessibleName(castStartsAtNight ? 'Switch to night' : 'Switch to day')
  await expect(castSwitch).toBeEnabled({ timeout: 8000 })
  await onEachPhone(page, castStartsAtNight ? 'Day casting' : 'Night casting', checkCast)
  if (castStartsAtNight) {
    await castSwitch.click()
    await expect(castSwitch).toHaveAccessibleName('Switch to day')
  }

  await page.setViewportSize(phones[0])
  await cast.locator('#edit-dice').click()
  const dialog = page.locator('#panel')
  await expect(dialog.getByRole('heading', { name: 'Your dice' })).toBeVisible()
  await reachable(dialog.locator('.edit-grid button'), 8, true)
  await dialog.getByRole('button', { name: 'Save dice' }).click()
  await cast.locator('#edit-items').click()
  await expect(dialog.getByRole('heading', { name: 'Your items' })).toBeVisible()
  await reachable(dialog.locator('button[data-item]'), 4, true)
  await dialog.locator('[data-item="potion"]').click()
  await dialog.locator('[data-item="feather"]').click()
  await dialog.getByRole('button', { name: 'Save items' }).click()

  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await cast.locator('#begin').click()
  const board = page.locator('.board')
  await expect(board).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(board).toHaveClass(/\blive\b/)
  const tray = board.locator('button.slot')
  const light = board.locator('#light')
  await expect(tray.first()).toBeEnabled({ timeout: 8000 })
  await expect(light).toHaveAccessibleName('Switch to day')
  await onEachPhone(page, 'Night duel', () => reachable(tray, 8))
  await light.click()
  await expect(light).toHaveAccessibleName('Switch to night')
  await expect(light).toBeEnabled({ timeout: 8000 })
  await onEachPhone(page, 'Day duel', () => reachable(tray, 8))

  await tray.last().tap()
  await expect(tray.last()).toBeDisabled()
  await expect(board.locator('button.slot:enabled')).toHaveCount(7)
  await page.clock.fastForward(800)
  await expect(board.locator('.lane.mine .landing')).toHaveCount(1)
})

test('real title motion advances and the reduced-motion setting suppresses it', async ({ page }) => {
  await page.setViewportSize(phones[2])
  await page.goto('/')
  const cover = page.locator('.cover')
  const ongoing = () =>
    cover.evaluate(
      (node) =>
        node
          .getAnimations({ subtree: true })
          .filter(
            (animation) =>
              animation.playState === 'running' && animation.effect?.getComputedTiming().endTime === Infinity,
          ).length,
    )
  const advances = () =>
    cover.evaluate(async (node) => {
      const animation = node
        .getAnimations({ subtree: true })
        .find(
          (candidate) =>
            candidate.playState === 'running' && candidate.effect?.getComputedTiming().endTime === Infinity,
        )
      if (!animation) return false
      const initial = Number(animation.currentTime)
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
      return Number(animation.currentTime) > initial
    })

  await expect.poll(advances).toBe(true)
  await page.locator('#settings').click()
  const motion = page.getByRole('switch', { name: 'Reduced motion' })
  await expect(motion).toHaveAttribute('aria-checked', 'false')
  await motion.click()
  await expect(motion).toHaveAttribute('aria-checked', 'true')
  await page.locator('#done').click()
  await expect.poll(ongoing).toBe(0)

  await page.locator('#settings').click()
  await expect(motion).toHaveAttribute('aria-checked', 'true')
  await motion.click()
  await page.locator('#done').click()
  await expect.poll(advances).toBe(true)
})
