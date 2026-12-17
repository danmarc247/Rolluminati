import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import type { Snapshot } from '../src/snapshot'
import { defaultTray } from '../src/types'

const compact = { width: 375, height: 667 }
const tall = { width: 375, height: 812 }
const landscape = { width: 812, height: 375 }

async function checkViewport(page: Page, size: typeof tall) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const viewport = window.visualViewport!
        const documentBox = document.scrollingElement!
        return {
          width: Math.round(viewport.width),
          height: Math.round(viewport.height),
          scale: viewport.scale,
          pixelRatio: devicePixelRatio,
          offsetLeft: viewport.offsetLeft,
          offsetTop: viewport.offsetTop,
          scrollX,
          scrollY,
          overflowX: Math.max(0, documentBox.scrollWidth - documentBox.clientWidth),
          overflowY: Math.max(0, documentBox.scrollHeight - documentBox.clientHeight),
        }
      }),
    )
    .toEqual({
      ...size,
      scale: 1,
      pixelRatio: 3,
      offsetLeft: 0,
      offsetTop: 0,
      scrollX: 0,
      scrollY: 0,
      overflowX: 0,
      overflowY: 0,
    })
  // Headless WebKit can use native dice when WebGL2 is unavailable.
  const canvas = page.locator('.board canvas.dice-surface')
  if (await canvas.count()) {
    const pixels = await canvas.evaluate((node: HTMLCanvasElement) => node.width * node.height)
    expect(pixels).toBeGreaterThan(0)
    expect(pixels).toBeLessThanOrEqual(1_150_000)
  }
}

function savedState(page: Page) {
  return page.evaluate((key) => (JSON.parse(localStorage.getItem(key)!) as Snapshot).state, soloSaveKey)
}

// The WebKit project already supplies isMobile and hasTouch.
test.use({ viewport: tall, deviceScaleFactor: 3 })

test('mobile WebKit keeps the same duel through toolbar-sized resizes and rotation', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'webkit', 'iPhone-like WebKit touchscreen regression')
  const state = createGame([defaultTray, defaultTray], () => 0.99)
  const snapshot = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()
  await page.addInitScript(
    ({ key, snapshot, tray }) => {
      localStorage.setItem(
        'rolluminati.1',
        JSON.stringify({
          tray,
          music: false,
          ambience: false,
          effects: false,
          reduce: true,
          cover: 'nocturne',
          field: 'eclipse',
        }),
      )
      localStorage.setItem(key, snapshot)
      Math.random = () => 0.99
    },
    { key: soloSaveKey, snapshot, tray: defaultTray },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#solo').tap()
  await page.locator('#continue').tap()
  const board = page.locator('.board')
  await expect(board).toBeVisible()
  await page.clock.fastForward(3100)
  const originalBoard = await board.elementHandle()
  expect(originalBoard).not.toBeNull()
  await checkViewport(page, tall)

  const firstSlot = board.locator('.tray button.slot').first()
  await firstSlot.tap()
  await expect(firstSlot).toHaveClass(/\baway\b/)
  await page.clock.fastForward(780)
  const firstDie = board.locator('.lane.mine .spot.water:not(.in-air) .landing')
  await expect(firstDie).toHaveAccessibleName('water 6')

  // Playwright cannot show Safari chrome. A real viewport resize exercises
  // its layout effect without mocking the VisualViewport API or CSS units.
  await page.setViewportSize(compact)
  await page.clock.fastForward(60)
  await checkViewport(page, compact)
  await board.locator('#table-menu').tap()
  const panel = page.locator('#panel')
  await expect(panel.locator('#heading')).toHaveText('Duel paused')
  const paused = await savedState(page)
  expect(paused.spent[0]).toEqual([0])

  await page.setViewportSize(tall)
  await page.clock.fastForward(60)
  await checkViewport(page, tall)
  await panel.getByRole('button', { name: 'Switch to day' }).tap()
  await expect(board).toHaveAttribute('data-light', 'day')

  await page.setViewportSize(landscape)
  await page.clock.fastForward(60)
  await checkViewport(page, landscape)
  await expect(panel.locator('#heading')).toHaveText('Duel paused')
  expect(await savedState(page)).toEqual(paused)
  await panel.getByRole('button', { name: 'Resume', exact: true }).tap()
  await expect(panel).toBeHidden()
  await expect(firstSlot).toHaveClass(/\baway\b/)
  await expect(firstDie).toHaveAccessibleName('water 6')
  expect(await board.evaluate((node, original) => node === original, originalBoard)).toBe(true)

  const secondSlot = board.locator('.tray button.slot').nth(1)
  await secondSlot.tap()
  await expect(secondSlot).toHaveClass(/\baway\b/)
  const resumed = await savedState(page)
  expect(resumed.spent[0]).toEqual([0, 1])
  expect(resumed.dice).toEqual(paused.dice)
  await checkViewport(page, landscape)
  await originalBoard?.dispose()
})
