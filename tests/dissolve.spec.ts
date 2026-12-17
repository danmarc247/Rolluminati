import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { dissolveDuration } from '../src/flight'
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

async function start(page: Page, state: State, reduce = false, webgl = false) {
  const serialized = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  expect(parseSoloSnapshot(serialized, 4)).toBeTruthy()
  await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' })
  await page.addInitScript(
    ({ serialized, reduce, key, tray, webgl }) => {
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
        return type === 'webgl2' && !webgl ? null : Reflect.apply(getContext, this, [type, ...args])
      } as typeof getContext
    },
    { serialized, reduce, key: soloSaveKey, tray: defaultTray, webgl },
  )
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
  // Keep the visual frame inspectable under heavily loaded test runs.
  // Advancing the animation below still exercises its actual removal event.
  await page.addStyleTag({
    content: '.dice-dissolve, .dice-dissolve *, .dice-dissolve::before, .dice-dissolve *::before, .dice-dissolve *::after { animation-play-state: paused !important; }',
  })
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
  await expect(ghost).toHaveCSS('animation-duration', `${dissolveDuration / 1000}s`)
  await expect(ghost).toHaveText('6')
  const pose = await ghost.evaluate((node, at) => {
    for (const animation of node.getAnimations({ subtree: true })) animation.currentTime = at
    const face = getComputedStyle(node.querySelector('span')!)
    const flecks = getComputedStyle(node.querySelector('.dice-flecks')!)
    return {
      lift: new DOMMatrix(face.transform).m42,
      opacity: Number(getComputedStyle(node).opacity),
      flecks: Number(flecks.opacity),
    }
  }, dissolveDuration * 0.42)
  expect(pose.lift).toBeLessThan(-2)
  expect(pose.opacity).toBeGreaterThan(0.2)
  expect(pose.opacity).toBeLessThan(0.8)
  expect(pose.flecks).toBeGreaterThan(0)
  expect(pose.flecks).toBeLessThan(0.5)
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

test('pause holds expiry until play resumes and does not restore a retiring die', async ({ page }) => {
  await start(page, settled(10_500))
  const die = page.getByRole('img', { name: 'water 6' })
  const pause = page.locator('#pause')
  await expect(die).toBeVisible()
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward(1000)
  await expect(die).toBeVisible()
  await expect(page.locator('.dice-dissolve')).toHaveCount(0)

  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'false')
  await page.clock.fastForward(250)
  const ghost = page.locator('.dice-dissolve.water')
  await expect(ghost).toBeVisible()
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await ghost.evaluate((node) => node.getAnimations()[0].finish())
  await expect(ghost).toHaveCount(0)
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(page.locator('.lane.mine .landing')).toHaveCount(0)
})

test('WebGL shows the gold flecks without duplicating the face', async ({ page }) => {
  await page.goto('/')
  const supported = await page.evaluate(() => {
    const probe = document.createElement('canvas').getContext('webgl2')
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!probe
  })
  test.skip(!supported, 'Browser does not provide WebGL2.')
  await start(page, settled(10_500), false, true)
  await expect(page.locator('.board canvas.dice-surface')).toBeVisible()
  await page.clock.runFor(64)
  const surface = page.locator('.board .zone.webgl')
  await expect(surface.locator('canvas')).toBeVisible()
  await page.clock.fastForward(250)
  const ghost = surface.locator('.dice-dissolve.water')
  await expect(ghost).toBeVisible()
  await expect(ghost.locator('span')).toHaveCSS('visibility', 'hidden')
  await expect(ghost.locator('.dice-flecks')).toHaveCSS('visibility', 'visible')
  await expect(ghost.locator('.dice-flecks')).toHaveCSS('animation-name', 'dice-fleck')
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(page.getByRole('img', { name: 'water 6' })).toHaveCount(0)
  await ghost.evaluate((node) => node.getAnimations()[0].finish())
  await expect(ghost).toHaveCount(0)
})
