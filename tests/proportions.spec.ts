import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { defaultTray } from '../src/types'

const phones = [
  [320, 568],
  [360, 800],
  [375, 667],
  [390, 844],
  [412, 915],
  [430, 932],
  [320, 760],
]
const sizes = [...phones, [768, 1024], [820, 820], [844, 390], [932, 430], [1024, 768], [1440, 900]]
async function resize(page: Page, width: number, height: number) {
  await page.setViewportSize({ width, height })
  await expect
    .poll(() => page.locator('#stage').evaluate((el) => [el.clientWidth, el.clientHeight]))
    .toEqual([width, height])
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
}

async function open(page: Page) {
  await page.addInitScript((tray) => {
    localStorage.setItem(
      'rolluminati.1',
      JSON.stringify({
        animal: 0,
        opponent: 1,
        wins: 0,
        losses: 0,
        inventory: [],
        difficulty: 'easy',
        tray,
        cover: 'nocturne',
        field: 'eclipse',
        reduce: true,
        effects: false,
        music: false,
        ambience: false,
      }),
    )
  }, defaultTray)
  await page.goto('/')
  await expect(page.locator('.cover')).toBeVisible()
}

test('the two printed covers keep their native ratios through focus, lighting changes and rotation', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await open(page)
  for (const [width, height] of sizes) {
    await test.step(`${width}×${height}`, async () => {
      await resize(page, width, height)
      const plate = page.locator('.paper')
      const mode = page.locator('#eclipse')
      const measure = async () =>
        plate.evaluate(async (node) => {
          const cover = node.closest('.cover')!
          const frame = cover.getBoundingClientRect()
          const images = [...node.querySelectorAll('picture img')] as HTMLImageElement[]
          await Promise.all(images.map((image) => image.decode()))
          return images.map((image) => {
            const box = image.getBoundingClientRect()
            const print = image.closest('picture')!.nextElementSibling!.getBoundingClientRect()
            return {
              url: image.currentSrc.split('/').pop(),
              delta: Math.abs((box.width * image.naturalHeight) / image.naturalWidth - box.height),
              y: box.y - frame.y,
              center: box.x + (box.width - innerWidth) / 2,
              registration: Math.max(
                ...(['top', 'left', 'width', 'height'] as const).map((key) =>
                  Math.abs(box[key] - print[key]),
                ),
              ),
              width: box.width,
              height: box.height,
            }
          })
        })
      // Give <picture> a rendering turn to pick the new orientation.
      await expect
        .poll(() =>
          plate
            .locator('img')
            .first()
            .evaluate((el: HTMLImageElement) => el.currentSrc),
        )
        .toContain(width > height ? 'opening.webp' : 'opening-mobile.webp')
      const before = await measure()
      await mode.click()
      await expect(mode).toBeEnabled()
      const after = await measure()
      for (const [i, info] of after.entries()) {
        expect(info.delta, info.url).toBeLessThan(0.5)
        expect(info.registration).toBeLessThan(0.5)
        expect(Math.abs(info.y)).toBeLessThan(0.5)
        expect(Math.abs(info.center)).toBeLessThan(0.5)
        expect(Math.abs(info.width - before[i].width)).toBeLessThan(0.5)
        expect(Math.abs(info.height - before[i].height)).toBeLessThan(0.5)
      }
      const error = await page.locator('.lake-paint').evaluate((el) => {
        const { width, height } = el.getBoundingClientRect()
        return Math.abs((width * 820) / 1024 - height)
      })
      expect(error).toBeLessThan(0.5)
    })
  }
})

test('the cast and combat share undistorted corners and round portraits', async ({ page }) => {
  test.setTimeout(60_000)
  await open(page)
  await page.locator('#solo').click()
  await expect(page.locator('.casting')).toBeVisible()
  for (const screen of ['.casting', '.board']) {
    if (screen === '.board') {
      await page.locator('#begin').click()
      await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
    }
    for (const [width, height] of sizes) {
      await resize(page, width, height)
      await test.step(`${screen} ${width}×${height}`, async () => {
        const surface = page.locator(screen)
        await expect
          .poll(() =>
            surface.evaluate((node) => {
              const issues: string[] = []
              for (const layer of node.querySelectorAll<HTMLElement>('.felt')) {
                const paint = getComputedStyle(layer)
                const cloth = layer.dataset.cloth!
                const file = cloth + (innerWidth <= innerHeight ? '-mobile' : '') + '.webp'
                if (!paint.borderImageSource.includes(file)) issues.push(paint.borderImageSource)
                if (paint.borderImageSlice !== '180 fill') issues.push(paint.borderImageSlice)
                const sides = paint.borderImageWidth.split(' ')
                if (new Set(sides).size !== 1 || !sides[0].endsWith('px') || parseFloat(sides[0]) < 35)
                  issues.push(paint.borderImageWidth)
              }
              for (const button of node.querySelectorAll('.portrait, #cast-sky, #light, #music, #pause')) {
                // The Menu button extends the hit target across its label.
                const { width, height } = getComputedStyle(button, button.id === 'pause' ? '::before' : null)
                if (Math.abs(parseFloat(width) - parseFloat(height)) > 1)
                  issues.push((button.id || button.className) + ' ' + width + '×' + height)
              }
              return issues
            }),
          )
          .toEqual([])
        await expect(surface.locator('.felt')).toHaveCount(screen === '.casting' ? 2 : 1)
      })
    }
  }
})
