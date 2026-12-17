import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const layer = (page: Page) => page.locator('canvas.specular-relief')
const lit = (page: Page) => page.locator('canvas.specular-relief.lit')

async function open(page: Page) {
  await page.addInitScript(() => {
    const silent = new WeakMap<AudioContext, GainNode>()
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value(this: AudioNode, destination: AudioNode | AudioParam, ...ports: number[]) {
        if (this.context instanceof AudioContext && destination === this.context.destination) {
          let bus = silent.get(this.context)
          if (!bus) {
            bus = this.context.createGain()
            bus.gain.value = 0
            Reflect.apply(connect, bus, [destination])
            silent.set(this.context, bus)
          }
          return Reflect.apply(connect, this, [bus, ...ports])
        }
        return Reflect.apply(connect, this, [destination, ...ports])
      },
    })
  })
  await page.goto('/')
}

async function pixels(canvas: Locator) {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const data = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data
    let clear = 0
    let bright = 0
    let checksum = 0
    for (let at = 3; at < data.length; at += 4) {
      if (!data[at]) clear++
      if (data[at] >= 16) bright++
      checksum = (Math.imul(checksum, 31) + data[at]) >>> 0
    }
    return { clear, bright, checksum, samples: data.length / 4 }
  })
}

test.use({ reducedMotion: 'no-preference' })

test('a pointer changes the actual atlas relief without resizing controls or leaving a second layer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await open(page)
  const solo = page.locator('#solo')
  await expect(solo).toBeVisible({ timeout: 8000 })
  const size = () =>
    solo.evaluate((node: HTMLElement) => ({ width: node.offsetWidth, height: node.offsetHeight }))
  const initial = await size()

  await solo.hover({ position: { x: initial.width * 0.22, y: initial.height * 0.42 } })
  await expect(solo.locator('.specular-relief.lit')).toHaveCount(1)
  const first = await pixels(lit(page))
  expect(first.samples).toBeLessThanOrEqual(72 * 48)
  expect(first.bright).toBeGreaterThan(0)
  expect(first.clear).toBeGreaterThan(0)
  expect(await size()).toEqual(initial)
  await expect(lit(page)).toHaveCSS('pointer-events', 'none')

  await solo.hover({ position: { x: initial.width * 0.74, y: initial.height * 0.62 } })
  await expect.poll(async () => (await pixels(lit(page))).checksum).not.toBe(first.checksum)
  await page.locator('#settings').hover()
  await expect(page.locator('#settings .specular-relief.lit')).toHaveCount(1)
  await expect(layer(page)).toHaveCount(1)
  await page.mouse.move(2, 2)
  await expect(lit(page)).toHaveCount(0)
})

test('portrait keyboard focus lights cast role plates and elemental tiles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await page.locator('#solo').click()
  const opponent = page.locator('.roles #opponent')
  await expect(opponent).toBeVisible()
  for (
    let index = 0;
    index < 6 && !(await opponent.evaluate((node) => node === document.activeElement));
    index++
  ) {
    await page.keyboard.press('Tab')
  }
  await expect(opponent).toBeFocused()
  await expect(opponent.locator('.specular-relief.lit')).toHaveCount(1)
  expect((await pixels(lit(page))).bright).toBeGreaterThan(0)

  await page.locator('#edit-dice').click()
  const fire = page.locator('[data-pick="fire"]')
  await page.keyboard.press('Tab')
  await fire.focus()
  await expect(fire).toBeFocused()
  await expect(fire.locator('.tile .specular-relief.lit')).toHaveCount(1)
  // Modal movement can move the hit boundary beneath a stationary pointer.
  // Keyboard focus should keep its light even if the pointer was over Fire.
  for (const previous of [page.locator('#edit-dice'), fire]) {
    await previous.dispatchEvent('pointerout', {
      bubbles: true,
      pointerType: 'mouse',
      relatedTarget: null,
    })
    await expect(fire.locator('.tile .specular-relief.lit')).toHaveCount(1)
  }
  expect((await pixels(lit(page))).clear).toBeGreaterThan(0)
  await expect(layer(page)).toHaveCount(1)
})

test('touch reflects on the gauge track and then releases, while reduced motion keeps it off', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true })
  try {
    await open(page)
    await page.locator('#settings').tap()
    const music = page.getByRole('switch', { name: 'Music' })
    await expect(music).toBeVisible()
    await music.tap()
    await expect(music.locator('i .specular-relief.lit')).toHaveCount(1)
    await expect(lit(page)).toHaveCount(0, { timeout: 3500 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await music.tap()
    await expect(lit(page)).toHaveCount(0)
    await expect(layer(page)).toHaveCSS('display', 'none')
  } finally {
    await page.context().close()
  }
})
