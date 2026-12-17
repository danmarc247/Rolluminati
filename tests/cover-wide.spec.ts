import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

test.skip(
  ({ browserName }) => browserName !== 'firefox',
  'This checks the primary Firefox rendering of the wide plates.',
)
test.use({
  viewport: { width: 844, height: 390 },
  reducedMotion: 'no-preference',
  launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
})

async function registered(page: Page, theme: 'night' | 'day', layout: 'wide' | 'portrait') {
  const parent = theme === 'night' ? '.paper > .players' : '.day-print > .players'
  const layer = page.locator(`${parent} .${layout}-motion`)
  const picture = page.locator(theme === 'night' ? '.paper > picture img' : '.day-print > picture img')
  await expect(layer).toBeVisible()
  await expect(page.locator(`${parent} .${layout === 'wide' ? 'portrait' : 'wide'}-motion`)).toBeHidden()
  const file =
    (theme === 'night' ? 'opening' : 'vitrail') + (layout === 'portrait' ? '-mobile' : '') + '.webp'
  await expect.poll(() => picture.evaluate((img) => (img as HTMLImageElement).currentSrc)).toContain(file)
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const fitted = await picture.evaluate((img: HTMLImageElement, layout) => {
    const cover = img.closest('.cover')!.getBoundingClientRect()
    const rect = img.getBoundingClientRect()
    const canvas = img.closest('.cover')!.querySelector('canvas[data-atmosphere]')!.getBoundingClientRect()
    const title = layout === 'wide' ? [0.47, 0.98, 0.04, 0.35] : [0.095, 0.945, 0.038, 0.17]
    return {
      scaleError: Math.abs((rect.width * img.naturalHeight) / img.naturalWidth - rect.height),
      canvasError: Math.max(
        ...(['top', 'left', 'width', 'height'] as const).map((axis) => Math.abs(canvas[axis] - rect[axis])),
      ),
      left: rect.left + rect.width * title[0] - cover.left,
      right: cover.right - rect.left - rect.width * title[1],
      top: rect.top + rect.height * title[2] - cover.top,
      bottom: cover.bottom - rect.top - rect.height * title[3],
    }
  }, layout)
  expect(fitted.scaleError).toBeLessThan(0.5)
  expect(fitted.canvasError).toBeLessThan(0.5)
  expect(Math.min(fitted.left, fitted.right, fitted.top, fitted.bottom)).toBeGreaterThan(0)
  const metrics = await layer.evaluate((plate, asset) => {
    const image = plate.parentElement!.previousElementSibling!.querySelector('img')!
    const art = image.getBoundingClientRect()
    const frame = plate.getBoundingClientRect()
    const result = []
    for (const joint of plate.querySelectorAll<HTMLElement>('.joint')) {
      const css = getComputedStyle(joint)
      const width = Number.parseFloat(css.width)
      const height = Number.parseFloat(css.height)
      const [scaleX, scaleY] = css.backgroundSize.split(' ').map((value) => Number.parseFloat(value) / 100)
      const [offsetX, offsetY] = css.backgroundPosition
        .split(' ')
        .map((value) => Number.parseFloat(value) / 100)
      const paintedWidth = width * scaleX
      const paintedHeight = height * scaleY
      const deltaX = frame.left - art.left + Number.parseFloat(css.left) + (width - paintedWidth) * offsetX
      const deltaY = frame.top - art.top + Number.parseFloat(css.top) + (height - paintedHeight) * offsetY
      result.push({
        className: joint.className,
        correctImage: css.backgroundImage.includes(asset),
        error: Math.max(
          Math.abs(deltaX),
          Math.abs(deltaY),
          Math.abs(art.width - paintedWidth),
          Math.abs(art.height - paintedHeight),
        ),
      })
    }
    return result
  }, file)
  expect(metrics.length).toBeGreaterThanOrEqual(5)
  for (const joint of metrics) {
    expect(joint.correctImage, joint.className).toBe(true)
    expect(joint.error, joint.className).toBeLessThan(1.5)
  }

  if (layout === 'wide') {
    // The pupils are crops registered to different landmarks in the two wide
    // paintings. In particular the day fox's eye is lower and farther right.
    const expected =
      theme === 'night'
        ? [
            [272, 334],
            [522, 308],
          ]
        : [
            [323, 363],
            [500, 241],
          ]
    const points = await layer.locator('.living-eye').evaluateAll((eyes) =>
      eyes.map((eye) => {
        const joint = eye.parentElement as HTMLElement
        const byPercent = (style: string) => Number.parseFloat(style) / 100
        const offsetX =
          byPercent(joint.style.left) +
          byPercent((eye as HTMLElement).style.left) * byPercent(joint.style.width)
        const offsetY =
          byPercent(joint.style.top) +
          byPercent((eye as HTMLElement).style.top) * byPercent(joint.style.height)
        return [Math.round(offsetX * 1586), Math.round(offsetY * 992)]
      }),
    )
    expect(points).toEqual(expected)
  }
  return layer
}

async function advancing(layer: Locator) {
  return layer.locator('.joint.muzzle').evaluate(async (joint) => {
    const animation = joint
      .getAnimations()
      .find((candidate) => candidate.effect?.getComputedTiming().iterations === Infinity)
    if (!animation) return false
    const time = Number(animation.currentTime)
    const transform = getComputedStyle(joint).transform
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    return Number(animation.currentTime) > time && getComputedStyle(joint).transform !== transform
  })
}

test('wide night and day plates are registered, articulate, and adapt across a casting return', async ({
  page,
}) => {
  await page.goto('/')
  const night = await registered(page, 'night', 'wide')
  await expect.poll(() => advancing(night)).toBe(true)
  await page.keyboard.press('Tab')
  await expect(page.locator('#solo')).toBeFocused()
  await expect(page.locator('.cover')).toHaveAttribute('data-attend', 'fox')
  await page.keyboard.press('Tab')
  await expect(page.locator('#duel')).toBeFocused()
  await expect(page.locator('.cover')).toHaveAttribute('data-attend', 'raven')

  await page.setViewportSize({ width: 1366, height: 850 })
  await registered(page, 'night', 'wide')
  const themeSwitch = page.locator('#eclipse')
  await themeSwitch.press('Enter')
  await expect(themeSwitch).toHaveAccessibleName('Switch to night')
  await expect(themeSwitch).toBeEnabled({ timeout: 8000 })
  const day = await registered(page, 'day', 'wide')
  await expect.poll(() => advancing(day)).toBe(true)
  await expect(page.locator('.paper > .players')).toBeHidden()

  await page.setViewportSize({ width: 940, height: 850 })
  await registered(page, 'day', 'wide')
  await expect(page.locator('#solo')).toBeInViewport()
  await page.setViewportSize({ width: 680, height: 850 })
  await registered(page, 'day', 'portrait')
  await expect(page.locator('#eclipse')).toBeInViewport()

  await page.locator('#solo').click()
  await expect(page.locator('.casting')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#back-home').click()
  await registered(page, 'day', 'portrait')
  await themeSwitch.press('Enter')
  await expect(themeSwitch).toHaveAccessibleName('Switch to day')
  await expect(themeSwitch).toBeEnabled({ timeout: 8000 })
  await registered(page, 'night', 'portrait')
  await page.setViewportSize({ width: 320, height: 568 })
  await registered(page, 'night', 'portrait')
  await expect(page.locator('#eclipse')).toBeInViewport()

  await page.locator('#solo').click()
  await page.locator('#begin').click()
  await expect(page.locator('.board')).toBeVisible()
  await expect(page.locator('#clock')).not.toHaveText('1:00', { timeout: 8000 })
  await page.setViewportSize({ width: 844, height: 390 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Duel paused' })).toBeVisible()
  await page.locator('#save-exit').click()
  await expect(page.locator('#solo')).toHaveText('Resume duel')
  await registered(page, 'night', 'wide')
})

test('reduced motion presents the wide painting with no moving cutouts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('.paper > .players .wide-motion')).toBeHidden()
  await expect(page.locator('.paper > picture img')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.locator('#solo')).toBeFocused()
  await expect(page.locator('.cover')).not.toHaveAttribute('data-attend')
})

test('desktop matte below the glass plate stays black through day and night', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1080})
  await page.goto('/')
  const cover = page.locator('.cover')
  const paper = page.locator('.cover > .paper')
  for (const [step, theme] of ['night','day','night'].entries()) {
    await expect(cover).toHaveAttribute('data-resting-plate',theme,{timeout:8500})
    const frame = await cover.boundingBox()
    const plate = await paper.boundingBox()
    expect(plate!.y + plate!.height).toBeLessThan(frame!.y + frame!.height - 50)
    await expect(cover).toHaveCSS('background-color', 'rgb(0, 0, 0)')
    if (step < 2) await page.locator('#eclipse').click()
  }
})
