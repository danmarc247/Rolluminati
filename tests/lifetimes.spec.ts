import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

const six = () => 0.99

async function openSaved(page: Page, state: State) {
  const snapshot = JSON.stringify({ state, cast: [0, 3], level: 'easy' })
  expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()
  await page.addInitScript(
    ({ key, snapshot, tray }) => {
      localStorage.setItem(key, snapshot)
      localStorage.setItem(
        'rolluminati.1',
        JSON.stringify({
          tray,
          difficulty: 'easy',
          animal: 0,
          opponent: 3,
          music: false,
          ambience: false,
          effects: false,
          reduce: true,
          cover: 'nocturne',
          field: 'eclipse',
          wins: 0,
          losses: 0,
          inventory: [],
        }),
      )
      Math.random = () => 0.99
    },
    { key: soloSaveKey, snapshot, tray: defaultTray },
  )
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  await expect(page.locator('#continue')).toBeVisible()
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
}

test('opponent lifetime reads in both palettes, freezes on pause, and disappears at expiry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  expect(act(state, 1, { type: 'throw', slot: 2 }, six)).toBe(true)
  advance(state, 8400, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state)

  const enemy = page.locator('.lane.theirs .spot')
  const face = enemy.getByRole('img', { name: 'grass 6' })
  const remaining = enemy.locator('.life-seconds')
  await expect(face).toHaveAccessibleDescription('3 seconds remaining')
  await expect(remaining).toHaveText('3s')
  await expect(remaining).toBeVisible()
  await expect(remaining).toHaveCSS('pointer-events', 'none')
  await page.locator('#light').press('Enter')
  await expect(page.locator('.board')).toHaveAttribute('data-light', 'day')
  await expect(remaining).toBeVisible()
  expect(
    await remaining.evaluate((node) => {
      const badge = node.getBoundingClientRect()
      const arena = node.closest('.zone')!.getBoundingClientRect()
      return (
        badge.left >= arena.left &&
        badge.right <= arena.right &&
        badge.top >= arena.top &&
        badge.bottom <= arena.bottom
      )
    }),
  ).toBe(true)

  await page.clock.fastForward(400)
  await expect(remaining).toHaveText('2s')
  await expect(remaining).toHaveClass(/\bending\b/)
  const pause = page.locator('#pause')
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward(2500)
  await expect(face).toHaveAccessibleDescription('2 seconds remaining')
  await expect(remaining).toHaveText('2s')
  await pause.press('Enter')
  await page.clock.fastForward(1900)
  await expect(face).toHaveCount(0)
  await expect(page.locator('.lane.theirs .life-seconds')).toHaveCount(0)
})

test('the solo CPU reserve shows its count and keeps an explicit zero after commitment', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  // The CPU now budgets the last die for a later gem. Test the final
  // commitment on the sixth gem, when there is no future reserve to hold.
  advance(state, 50_000, six)
  state.spent[1] = [0, 1, 2, 3, 4, 5, 6]
  await openSaved(page, state)
  const reserve = page.locator('.cpu-supply')
  await expect(reserve).toHaveAccessibleName('CPU reserve, 1 die: grass')
  await expect(reserve.locator('.reserve-label')).toHaveText('CPU 1 left')
  await expect(reserve.locator('.tile')).toHaveCount(1)
  await expect(reserve.locator('button')).toHaveCount(0)
  await page.clock.fastForward(1050)
  await expect(reserve).toBeHidden()
  const empty = page.getByRole('img', { name: 'CPU reserve, 0 dice' })
  await expect(empty).toBeVisible()
  await expect(empty).toHaveText('CPU 0 left')
  await expect(empty.locator('.tile')).toHaveCount(0)
  await expect(page.locator('.queued.theirs .tile.grass')).toBeVisible()
})
