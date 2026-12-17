import { expect, test } from '@playwright/test'

const dayAssets = /\/art\/vitrail(?:-mobile)?\.webp(?:\?|$)/

test('a late Atelier print cannot replace the most recent request', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>((resolve) => { release = resolve })
  const midnight = /\/art\/midnight(?:-mobile)?\.webp(?:\?|$)/
  await page.route(midnight, async (route) => {
    await held
    await route.continue().catch(() => {})
  })
  await page.goto('/#atelier', { waitUntil: 'domcontentloaded' })
  const folio = page.locator('.atelier-folio')
  const cover = folio.locator('picture:not(.atelier-old-cover) img')
  const caption = folio.locator('.atelier-plate')
  await expect(cover).toHaveAttribute('alt', /Raven’s Nocturne/)
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const requested = page.waitForRequest(midnight)
  try {
    await folio.getByRole('button', { name: 'Previous cover' }).press('Enter')
    await requested
    await expect(caption).toHaveText('The Raven’s Nocturne')
    await expect(cover).toHaveAttribute('alt', /Raven’s Nocturne/)
    await expect(folio.getByRole('button', { name: 'Current cover' })).toBeDisabled()
    await folio.getByRole('button', { name: 'Next cover' }).press('Enter')
    await expect(page.locator('#folio-sky')).toBeEnabled()
  } finally {
    release()
  }
  await expect(caption).toHaveText('The Raven’s Nocturne')
  await expect(cover).toHaveCount(1)
})

test('an unavailable daylight print leaves the Atelier cover and theme intact', async ({ page }) => {
  await page.route(dayAssets, (route) => route.abort())
  await page.goto('/#atelier', { waitUntil: 'domcontentloaded' })
  const sky = page.locator('#folio-sky')
  await expect(sky).toBeEnabled()
  await sky.press('Enter')
  await expect(page.locator('#notice')).toHaveText('This cover could not be loaded.')
  await expect(page.locator('.atelier-plate')).toHaveText('The Raven’s Nocturne')
  await expect(page.locator('html')).not.toHaveClass(/daylight/)
  await expect(sky).toHaveAccessibleName('Switch to day')
  await expect(sky).toBeEnabled()
  await expect(page.locator('.atelier-old-cover')).toHaveCount(0)
})

test('the title keeps its night print when the day image fails to decode', async ({ page }) => {
  await page.route(dayAssets, (route) => route.abort())
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const sky = page.locator('#eclipse')
  await sky.press('Enter')
  await expect(page.locator('#notice')).toHaveText('This light could not be loaded.')
  await expect(page.locator('.cover')).not.toHaveClass(/\bday\b/)
  await expect(page.locator('.paper > picture img')).toBeVisible()
  await expect(sky).toHaveAccessibleName('Switch to day')
  await expect(sky).toBeEnabled()
})

test('switching sky restores the chosen night cover in the Atelier and at home', async ({page}) => {
  await page.goto('/#atelier', {waitUntil:'domcontentloaded'})
  const sky = page.locator('#folio-sky')
  const plate = page.locator('.atelier-plate')
  await page.locator('.atelier-prev').press('Enter')
  await expect(plate).toHaveText('Court of Midnight')
  await page.locator('.atelier-select-cover').press('Enter')
  await expect(page.locator('.atelier-select-cover')).toBeDisabled()
  await sky.press('Enter')
  await expect(plate).toHaveText('The Vitrail')
  await expect(sky).toBeEnabled()
  await sky.press('Enter')
  await expect(plate).toHaveText('Court of Midnight')
  await expect(page.locator('.atelier-select-cover')).toBeDisabled()
  await page.locator('.atelier-back').press('Enter')
  await expect(page.locator('.cover.custom-ready img[src$="/midnight.webp"]')).toBeVisible()
})
