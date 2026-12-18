import { expect, test } from '@playwright/test'

test('prelude advances on completed work and opens a keyboard-ready menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const canPlay = HTMLMediaElement.prototype.canPlayType
    HTMLMediaElement.prototype.canPlayType = function (mime) {
      if (mime === 'audio/ogg; codecs="opus"') {
        const root = document.documentElement
        root.dataset.codecChecks = String(Number(root.dataset.codecChecks ?? 0) + 1)
      }
      return canPlay.call(this, mime)
    }
  })
  const requests: string[] = []
  page.on('request', (request) => requests.push(new URL(request.url()).pathname))

  let release!: () => void
  const deferred = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/art/vitrail-mobile.webp', async (route) => {
    await deferred
    await route.continue()
  })

  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const progress = page.getByRole('progressbar', { name: 'Preparing the salon' })
    await expect(progress).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('data-codec-checks', '1')
    await expect(page.locator('#solo')).toHaveCount(0)
    await expect.poll(async () => Number(await progress.getAttribute('value'))).toBeGreaterThan(0)
    expect(Number(await progress.getAttribute('value'))).toBeLessThan(100)
  } finally {
    release()
  }

  await expect(page.locator('.prelude')).toHaveCount(0)
  await expect(page.locator('#solo')).toBeVisible()
  expect(requests).toContain('/art/opening-mobile.webp')
  expect(requests).toContain('/art/vitrail-mobile.webp')
  expect(requests).not.toContain('/art/opening.webp')
  expect(requests.some((path) => path.startsWith('/audio/'))).toBe(false)
  await page.keyboard.press('Tab')
  await expect(page.locator('#solo')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.casting')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-codec-checks', '1')
})

test('an image that stalls cannot keep the menu behind the prelude', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  let release!: () => void
  const deferred = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/art/vitrail-mobile.webp', async (route) => {
    await deferred
    await route.abort()
  })
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('progressbar', { name: 'Preparing the salon' })).toBeVisible()
    await expect(page.locator('#solo')).toBeVisible({ timeout: 6000 })
    await expect(page.locator('.prelude')).toHaveCount(0)
  } finally {
    release()
  }
  await expect(page.locator('#solo')).toHaveCount(1)
})
