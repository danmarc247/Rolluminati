import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

const six = () => 0.99

function settled(elapsed: number, withVoid = false) {
  const state = createGame([defaultTray, defaultTray], six, [withVoid ? ['void'] : [], []])
  act(state, 0, { type: 'throw', slot: 0 })
  if (withVoid) act(state, 1, { type: 'throw', slot: 2 })
  advance(state, elapsed, six)
  return state
}

async function start(page: Page, state: State, reduce = false) {
  const serialized = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  expect(parseSoloSnapshot(serialized, 4)).toBeTruthy()
  await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
  await page.addInitScript(
    ({ serialized, reduce, key, tray }) => {
      localStorage.setItem(key, serialized)
      localStorage.setItem(
        'rolluminati.1',
        JSON.stringify({
          tray,
          difficulty: 'easy',
          animal: 0,
          opponent: 1,
          music: false,
          effects: false,
          ambience: false,
          reduce,
          cover: 'nocturne',
          field: 'eclipse',
          wins: 0,
          losses: 0,
          inventory: [],
        }),
      )
      Math.random = () => 0.99
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...args: unknown[]
      ) {
        return type === 'webgl2' ? null : Reflect.apply(getContext, this, [type, ...args])
      } as typeof getContext
    },
    { serialized, reduce, key: soloSaveKey, tray: defaultTray },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
  // Keep the 190ms visual frame inspectable under heavily loaded test runs.
  // Advancing the animation below still exercises its actual removal event.
  await page.addStyleTag({ content: '.dice-dissolve { animation-play-state: paused !important; }' })
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#solo').press('Enter')
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
}

test('expiry removes a die from scoring and accessibility while its native face dissolves', async ({
  page,
}) => {
  await start(page, settled(10_500))
  await expect(page.getByRole('img', { name: 'water 6' })).toBeVisible()
  await page.clock.fastForward(250)
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(page.getByRole('img', { name: 'water 6' })).toHaveCount(0)
  await expect(page.locator('.lane.mine .landing')).toHaveCount(0)

  const ghost = page.locator('.dice-dissolve.water')
  await expect(ghost).toBeVisible()
  await expect(ghost).toHaveAttribute('aria-hidden', 'true')
  await expect(ghost).toHaveCSS('pointer-events', 'none')
  await expect(ghost).toHaveCSS('animation-duration', '0.19s')
  await expect(ghost).toHaveText('6')
  await ghost.evaluate((node) => node.getAnimations()[0].finish())
  await expect(ghost).toHaveCount(0)
})

test('Void dissolves both lanes without leaving live dice selectors', async ({ page }) => {
  await start(page, settled(1950, true))
  await expect(page.locator('.lane .landing')).toHaveCount(2)
  const voidItem = page.locator('#items [data-item="void"]')
  await expect(voidItem).toBeEnabled()
  await voidItem.press('Enter')
  await page.clock.fastForward(1450)
  await expect(page.locator('.lane .landing')).toHaveCount(0)
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(page.locator('.total.theirs b')).toHaveText('0')
  await expect(page.locator('.dice-dissolve')).toHaveCount(2)
  await page
    .locator('.dice-dissolve')
    .evaluateAll((nodes) => nodes.forEach((node) => node.getAnimations()[0].finish()))
  await expect(page.locator('.dice-dissolve')).toHaveCount(0)
})

test('reduced motion removes expired dice immediately', async ({ page }) => {
  await start(page, settled(10_500), true)
  await expect(page.getByRole('img', { name: 'water 6' })).toBeVisible()
  await page.clock.fastForward(250)
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(page.locator('.lane.mine .landing, .dice-dissolve')).toHaveCount(0)
})
