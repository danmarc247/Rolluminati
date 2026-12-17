import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import type { Snapshot } from '../src/snapshot'
import { defaultTray } from '../src/types'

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
}

async function setup(page: Page) {
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 1, { type: 'throw', slot: 1 })
  advance(state, 650, six)
  const snapshot = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()
  await page.addInitScript(
    ({ preferences, snapshot, key }) => {
      localStorage.setItem('rolluminati.1', JSON.stringify(preferences))
      localStorage.setItem(key, snapshot)
      Math.random = () => 0.99
    },
    { preferences, snapshot, key: soloSaveKey },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
}

async function start(page: Page) {
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#solo').press('Enter')
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
}

function fires(page: Page) {
  return page.locator('.board .lane.theirs .spot.fire:not(.in-air) .landing')
}
function waters(page: Page) {
  return page.locator('.board .lane.mine .spot.water:not(.in-air) .landing')
}

async function throwWater(page: Page) {
  await page.keyboard.press('1')
  await page.clock.fastForward(550)
  const flying = page.locator('.board .lane.mine .spot.in-air .landing')
  await expect(flying).toHaveAccessibleName('water 6')
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(fires(page)).toHaveAccessibleName('fire 6')
  await page.clock.fastForward(800)
  await expect(flying).toHaveCount(0)
  await expect(waters(page)).toHaveAccessibleName('water 6')
  await expect(fires(page)).toHaveAccessibleName('fire 5')
  await expect(page.locator('.total.mine b')).toHaveText('6')
}

async function saveAndExit(page: Page) {
  await page.keyboard.press('p')
  await expect(page.locator('#panel #heading')).toHaveText('Duel paused')
  const persisted = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!) as Snapshot,
    soloSaveKey,
  )
  expect(persisted.state.spent[0]).toEqual([0])
  expect(persisted.state.dice.find((die) => die.side === 0)).toMatchObject({
    element: 'water',
    rolled: 6,
    value: 6,
  })
  expect(persisted.state.dice.find((die) => die.element === 'fire')).toMatchObject({
    side: 1,
    rolled: 6,
    value: 5,
  })
  await page.locator('#save-exit').press('Enter')
  await expect(page.locator('#solo')).toBeVisible()
  await expect(page.locator('canvas.dice-surface')).toHaveCount(0)
}

test('without WebGL2, visible native dice update through flight, contact, and save', async ({ page }) => {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === 'webgl2') {
        document.documentElement.dataset.webglAttempted = 'yes'
        return null
      }
      return Reflect.apply(native, this, [type, ...args])
    } as typeof native
  })
  await setup(page)
  await start(page)
  await expect(page.locator('html')).toHaveAttribute('data-webgl-attempted', 'yes')
  await expect(page.locator('.board .webgl')).toHaveCount(0)
  await expect(page.locator('canvas.dice-surface')).toHaveCount(0)
  await expect(fires(page).locator('span')).toBeVisible()
  await expect(fires(page).locator('span')).toHaveText('6')
  await throwWater(page)
  await expect(waters(page).locator('span')).toBeVisible()
  await expect(waters(page).locator('span')).toHaveText('6')
  await expect(fires(page).locator('span')).toBeVisible()
  await expect(fires(page).locator('span')).toHaveText('5')
  await saveAndExit(page)
})

test('WebGL context loss restores native dice, recovery reuses the board, and exit releases the context', async ({
  page,
}) => {
  await setup(page)
  const canLoseContext = await page.evaluate(() => {
    const probe = document.createElement('canvas').getContext('webgl2')
    const extension = probe?.getExtension('WEBGL_lose_context')
    extension?.loseContext()
    return Boolean(extension)
  })
  test.skip(!canLoseContext, 'Browser does not provide WebGL2 with WEBGL_lose_context.')

  await start(page)
  const surface = page.locator('.board .webgl')
  const canvas = surface.locator('canvas.dice-surface')
  await expect(canvas).toBeVisible()
  await expect(canvas).toHaveAttribute('aria-hidden', 'true')
  await expect(fires(page)).toHaveAccessibleName('fire 6')
  await expect(fires(page).locator('span')).toBeHidden()

  const renderer = await canvas.evaluateHandle((node) => {
    const canvas = node as HTMLCanvasElement
    const context = canvas.getContext('webgl2')!
    return { canvas, context, extension: context.getExtension('WEBGL_lose_context')! }
  })
  await renderer.evaluate(({ extension }) => extension.loseContext())
  await expect(surface).toHaveCount(0)
  await expect(fires(page).locator('span')).toBeVisible()
  await throwWater(page)
  await expect(waters(page).locator('span')).toBeVisible()
  await expect(fires(page).locator('span')).toHaveText('5')

  await renderer.evaluate(({ extension }) => extension.restoreContext())
  await expect(canvas).toBeVisible()
  await expect(waters(page)).toHaveAccessibleName('water 6')
  await expect(waters(page).locator('span')).toBeHidden()
  await expect(fires(page)).toHaveAccessibleName('fire 5')
  await expect.poll(() => renderer.evaluate(({ context }) => context.isContextLost())).toBe(false)

  await saveAndExit(page)
  await expect
    .poll(() =>
      renderer.evaluate(({ canvas, context }) => ({
        connected: canvas.isConnected,
        lost: context.isContextLost(),
      })),
    )
    .toEqual({ connected: false, lost: true })
  await renderer.dispose()
})
