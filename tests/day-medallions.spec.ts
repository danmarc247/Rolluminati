import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const controls = ['eclipse', 'art', 'sound', 'settings'] as const
test.describe.configure({ timeout: 45_000 })

async function wellColors(page: Page) {
  const toolbar = page.locator('.cover .tools')
  const bounds = await toolbar.evaluate((toolbar, controls) => {
    const band = toolbar.getBoundingClientRect()
    const origin = { x: Math.floor(band.left), y: Math.floor(band.top) }
    const clip = {
      ...origin,
      width: Math.ceil(band.right) - origin.x,
      height: Math.ceil(band.bottom) - origin.y,
    }
    const wells = controls.map((id) => {
      const box = toolbar.querySelector('#' + id)!.getBoundingClientRect()
      return {
        id,
        centerX: box.left + box.width / 2 - origin.x,
        centerY: box.top + box.height * .52 - origin.y,
        radius: Math.min(box.width, box.height) * .34,
      }
    })
    return { clip, wells }
  }, controls)
  const screenshot = await page.screenshot({ clip: bounds.clip, scale: 'css' })
  return page.evaluate(async ({ wells, source }) => {
    const image = new Image()
    image.src = source
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data, width } = context.getImageData(0, 0, canvas.width, canvas.height)
    return wells.map(({ id, centerX, centerY, radius }) => {
      let total = 0
      let ivory = 0
      let dark = 0
      let brass = 0
      for (let y = Math.floor(centerY - radius); y <= centerY + radius; y++) {
        for (let x = Math.floor(centerX - radius); x <= centerX + radius; x++) {
          if (Math.hypot(x + .5 - centerX, y + .5 - centerY) > radius) continue
          const offset = (y * width + x) * 4
          const [red, green, blue] = data.subarray(offset, offset + 3)
          total++
          if (red > 180 && green > 155 && blue > 110 && red > blue + 15) ivory++
          if (Math.max(red, green, blue) < 70) dark++
          if (red > 105 && green > 50 && red > green + 25 && green > blue + 12) brass++
        }
      }
      return { id, ivory: ivory / total, dark: dark / total, brass: brass / total }
    })
  }, { wells: bounds.wells, source: 'data:image/png;base64,' + screenshot.toString('base64') })
}

test('daylight controls paint ivory wells above the original lacquer and retain gear and mute motion', async ({ page }) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      return play.call(this)
    }
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value: function (this: AudioNode, destination: AudioNode | AudioParam, ...args: number[]) {
        if (destination === this.context.destination) {
          const silence = this.context.createGain()
          silence.gain.value = 0
          Reflect.apply(connect, silence, [destination])
          return Reflect.apply(connect, this, [silence, ...args])
        }
        return Reflect.apply(connect, this, [destination, ...args])
      },
    })
  })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const control = page.locator('#eclipse')
  const toolbar = page.locator('.cover .tools')
  const gear = toolbar.locator('.gear')
  await expect(control).toBeVisible()
  await expect.poll(() => toolbar.evaluate((node) => getComputedStyle(node).opacity)).toBe('1')
  const night = await wellColors(page)
  for (const { id, dark } of night) expect(dark, id).toBeGreaterThan(.05)

  await control.click()
  await expect(control).toHaveAttribute('aria-label', 'Switch to night')
  await expect(control).toBeEnabled({ timeout: 8000 })
  const day = await wellColors(page)
  for (const [index, { id, ivory, dark, brass }] of day.entries()) {
    expect(ivory, id).toBeGreaterThan(.16)
    expect(dark, id).toBeLessThan(.10)
    expect(night[index].dark - dark, id).toBeGreaterThan(.13)
    expect(brass, id).toBeGreaterThan(.07)
  }

  const gearTime = () => gear.evaluate((node) => Number(node.getAnimations().find(
    (animation) => 'animationName' in animation && animation.animationName === 'gear',
  )?.currentTime))
  const before = await gearTime()
  expect(Number.isFinite(before)).toBe(true)
  await expect.poll(gearTime).toBeGreaterThan(before + 32)
  const music = toolbar.locator('#sound')
  const stroke = music.locator('.stroke')
  const unmuted = await stroke.evaluate((node) => getComputedStyle(node).clipPath)
  await music.click()
  await expect(music).toHaveAttribute('aria-label', 'Play music')
  await expect(stroke).toHaveCSS('clip-path', /179%/)
  await music.click()
  await expect(music).toHaveAttribute('aria-label', 'Mute music')
  await expect(stroke).toHaveCSS('clip-path', unmuted)

  await control.click()
  await expect(control).toHaveAttribute('aria-label', 'Switch to day')
  await expect(control).toBeEnabled({ timeout: 8000 })
  const restored = await wellColors(page)
  for (const [index, { dark }] of restored.entries()) {
    expect(dark - day[index].dark, controls[index]).toBeGreaterThan(.13)
  }
})
