import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

test.describe.configure({ timeout: 60_000 })

async function selectMidnight(page: Page) {
  await page.locator('#art').click()
  await page.getByRole('button', { name: 'Previous cover' }).click()
  await expect(page.locator('.atelier-plate')).toHaveText('Court of Midnight')
  await page.getByRole('button', { name: 'Set as cover' }).click()
  await page.getByRole('button', { name: 'Main menu', exact: true }).click()
  await expect(page.locator('.cover')).toHaveClass(/custom-ready/)
  await expect(page.locator('.custom-cover img')).toHaveAttribute('src', '/art/midnight.webp')
}

async function holdDecode(page: Page, file: string) {
  await page.evaluate((file) => {
    const decode = HTMLImageElement.prototype.decode
    let finish: (success: boolean) => void
    const gate = new Promise<boolean>((resolve) => { finish = resolve })
    window.addEventListener('cover-test-decode', (event) => {
      HTMLImageElement.prototype.decode = decode
      finish((event as CustomEvent<boolean>).detail)
    }, { once: true })
    HTMLImageElement.prototype.decode = async function () {
      await decode.call(this)
      if (this.src.endsWith(file) && !await gate) throw new DOMException('Decode interrupted', 'EncodingError')
    }
  }, file)
}

async function settleDecode(page: Page, success: boolean) {
  await page.evaluate((success) => {
    window.dispatchEvent(new CustomEvent('cover-test-decode', { detail: success }))
  }, success)
}

test('the stained-glass and selected Atelier covers dissolve in both directions after decoding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await selectMidnight(page)

  const cover = page.locator('.cover')
  const print = page.locator('.custom-cover')
  const glass = page.locator('.cover .sunrise')
  const switcher = page.locator('#eclipse')
  const opacity = () => glass.evaluate((layer) => Number(getComputedStyle(layer).opacity))
  const isBlending = async () => {
    const alpha = await opacity()
    return alpha > 0.02 && alpha < 0.98
  }

  await holdDecode(page, '/art/vitrail.webp')
  await switcher.click()
  await expect(switcher).toBeDisabled()
  await expect(cover).not.toHaveClass(/\bday\b/)
  await expect(print).toBeVisible()
  expect(await opacity()).toBe(0)
  await settleDecode(page, true)

  await expect(cover).toHaveClass(/\bday\b/)
  await expect.poll(isBlending).toBe(true)
  await expect(print).toBeVisible()
  await expect(switcher).toBeEnabled({ timeout: 6000 })
  expect(await opacity()).toBe(1)
  await expect(print).toBeHidden()

  await holdDecode(page, '/art/midnight.webp')
  await switcher.click()
  await expect(switcher).toBeDisabled()
  await expect(cover).toHaveClass(/\bday\b/)
  expect(await opacity()).toBe(1)
  await settleDecode(page, true)

  await expect(cover).not.toHaveClass(/\bday\b/)
  await expect(print).toBeVisible()
  await expect.poll(isBlending).toBe(true)
  await expect(switcher).toBeEnabled({ timeout: 6000 })
  expect(await opacity()).toBe(0)
  await expect(print.locator('img')).toHaveAttribute('src', '/art/midnight.webp')
})

test('a failed decode leaves the selected cover whole and retry honors reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await selectMidnight(page)

  const cover = page.locator('.cover')
  const switcher = page.locator('#eclipse')
  const glass = page.locator('.cover .sunrise')
  await holdDecode(page, '/art/vitrail.webp')
  await switcher.click()
  await settleDecode(page, false)
  await expect(page.getByText('This light could not be loaded.')).toBeVisible()
  await expect(cover).not.toHaveClass(/\bday\b/)
  await expect(page.locator('.custom-cover')).toBeVisible()
  await expect(switcher).toBeEnabled()

  await switcher.click()
  await expect(cover).toHaveClass(/\bday\b/)
  await expect(glass).toHaveCSS('opacity', '1')
  await switcher.click()
  await expect(page.locator('.custom-cover')).toBeVisible()
  await expect(glass).toHaveCSS('opacity', '0')
  await page.locator('#art').click()
  await page.getByRole('button', { name: 'Next cover' }).click()
  await expect(page.locator('.atelier-plate')).toHaveText('The Raven’s Nocturne')
  await page.getByRole('button', { name: 'Set as cover' }).click()
  await page.getByRole('button', { name: 'Main menu', exact: true }).click()
  await expect(page.locator('.custom-cover')).toHaveCount(0)
  await selectMidnight(page)
  await page.reload()
  await expect(cover).toHaveClass(/\bpaired\b/)
  await expect(cover).not.toHaveClass(/\bday\b/)
  await expect(page.locator('.custom-cover')).toHaveCount(0)
})

for (const atelier of [false, true]) {
  test((atelier ? 'Atelier' : 'Home') + ' rechecks the print after a rotation interrupts decoding', async ({page}) => {
    await page.setViewportSize({width:390,height:844})
    await page.goto(atelier ? '/#atelier' : '/')
    const sky = page.locator(atelier ? '#folio-sky' : '#eclipse')
    await expect(sky).toBeEnabled()
    await holdDecode(page, '/art/vitrail.webp')
    await sky.press('Enter')
    await expect(sky).toBeDisabled()
    const print = page.locator(atelier ? '.atelier picture img[src$="/vitrail.webp"]' : '.day-print picture img')
    const file = () => print.evaluate((img: HTMLImageElement) => img.currentSrc.split('/').pop())
    await expect.poll(file).toBe('vitrail-mobile.webp')
    await page.setViewportSize({width:844,height:390})
    await expect.poll(file).toBe('vitrail.webp')
    await settleDecode(page, false)
    await expect(sky).toHaveAccessibleName('Switch to night')
    await expect(sky).toBeEnabled()
    await page.setViewportSize({width:390,height:844})
    await expect.poll(file).toBe('vitrail-mobile.webp')
    await expect(print).toBeVisible()
  })
}

test('daylight performers still exchange gestures after a custom night selection', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  await selectMidnight(page)
  const cover = page.locator('.cover.custom-ready')
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now()+1000))
  await page.evaluate(() => { Math.random = () => 0 })
  await page.locator('#eclipse').press('Enter')
  await expect(cover).toHaveAttribute('data-resting-plate','day',{timeout:8000})
  await page.clock.fastForward(7700)
  await expect(cover).toHaveAttribute('data-attend','fox')
  await page.clock.fastForward(1000)
  await page.evaluate(() => {
    Object.defineProperty(document,'hidden',{value:true, configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(30000)
  await expect(cover).toHaveAttribute('data-attend','fox',{timeout:1000})
  await page.evaluate(() => {
    Reflect.deleteProperty(document,'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(1700)
  await expect(cover).toHaveAttribute('data-attend','fox')
  await page.clock.fastForward(300)
  await expect(cover).not.toHaveAttribute('data-attend')
  await page.clock.fastForward(600)
  await expect(cover).toHaveAttribute('data-attend','raven')
  await page.clock.fastForward(4000)
  await expect(cover).not.toHaveAttribute('data-attend')
})

for (const [plate, steps] of [['midnight', 1], ['affiche', 2], ['vespers', 3]] as const) {
  test(`${plate} places light only on the chosen portrait's painted sources`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.route('**/audio/**', route => route.abort())
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.locator('#art').click()
    for (let i = 0; i < steps; i++) await page.getByRole('button', { name: 'Previous cover' }).click()
    await page.getByRole('button', { name: 'Set as cover' }).click()
    await page.getByRole('button', { name: 'Main menu', exact: true }).click()
    await expect(page.locator('.custom-ready .custom-cover img')).toHaveAttribute('src', '/art/' + plate + '.webp')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const sky = page.locator('canvas[data-atmosphere]')
    await expect(sky).toBeVisible()
    await expect.poll(() => sky.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      const lit = (x: number, y: number, size: number) => {
        const sx = canvas.width / 390, sy = canvas.height / 844
        const data = ctx.getImageData(x * sx, y * sy, size * sx, size * sy).data
        for (let i = 3; i < data.length; i += 4) if (data[i] > 4) return true
        return false
      }
      return {
        original: lit(165, 211, 13),
        castleSky: lit(190, 161, 9),
        taper: lit(151, 392, 6),
        paper: lit(73, 162, 6),
      }
    })).toEqual({
      original: plate === 'midnight',
      castleSky: plate === 'vespers',
      taper: plate === 'vespers',
      paper: plate === 'affiche',
    })
  })
}
