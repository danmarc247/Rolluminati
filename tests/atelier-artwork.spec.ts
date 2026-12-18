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

test('a missing cloth keeps the current finish and the sample dice', async ({page}) => {
  await page.route('**/art/herbal.webp', route => route.abort())
  await page.goto('/#atelier', {waitUntil:'domcontentloaded'})
  const selected = page.locator('.atelier-finishes [aria-pressed=true]')
  await expect(selected).toHaveText('Eclipse')
  const die = page.locator('.atelier-die').first()
  const id = await die.getAttribute('data-id')
  await page.locator('[data-field=herbal]').press('Enter')
  await expect(page.locator('#notice')).toHaveText('This table could not be loaded.')
  await expect(selected).toHaveText('Eclipse')
  await expect(page.locator('.atelier-cloth')).toHaveAttribute('data-finish','eclipse')
  await expect(die).toHaveAttribute('data-id', id!)
})

test('rapid changes reverse the cloth blend without moving the dice', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/#atelier', {waitUntil:'domcontentloaded'})
  const selected = page.locator('.atelier-finishes [aria-pressed=true]')
  await expect(selected).toHaveText('Eclipse')
  const dice = page.locator('.atelier-dice')
  const initial = await dice.boundingBox()
  await page.locator('[data-field=glass]').press('Enter')
  await expect(selected).toHaveText('Vitrail')
  const glass = page.locator('.atelier-cloth[data-finish=glass]')
  await expect.poll(() => glass.evaluate(el => el.getAnimations().some(a => a.id === 'cloth-blend'))).toBe(true)
  await page.locator('[data-field=eclipse]').press('Enter')
  await expect(selected).toHaveText('Eclipse')
  await expect(glass).toHaveCSS('opacity','0')
  await expect(page.locator('[data-finish=eclipse]')).toHaveCSS('opacity','1')
  await expect(page.locator('.atelier-cloth')).toHaveCount(2)
  expect((await dice.boundingBox())?.height).toBe(initial?.height)
})

test('a late Herbal finish cannot overwrite a newer Vitrail choice', async ({page}) => {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/art/herbal.webp', async route => {
    await held
    await route.continue().catch(() => {})
  })
  await page.goto('/#atelier', {waitUntil:'domcontentloaded'})
  const selected = page.locator('.atelier-finishes [aria-pressed=true]')
  try {
    await expect(selected).toHaveText('Eclipse')
    await page.locator('[data-field=herbal]').press('Enter')
    await page.locator('[data-field=glass]').press('Enter')
    await expect(selected).toHaveText('Vitrail')
  } finally {
    release()
  }
  await page.locator('[data-field=herbal] img').evaluate((img: HTMLImageElement) => img.decode())
  await expect(page.locator('[data-finish=herbal]')).toHaveCount(0)
  await expect(selected).toHaveText('Vitrail')
  await expect(page.locator('[data-finish=glass]')).toHaveCSS('opacity','1')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('rolluminati.1')!).field)).toBe('glass')
})

test('a failed portrait stays on the prior print and retries at the correct aspect', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  const url = '**/art/vitrail-mobile.webp'
  await page.route(url, route => route.abort())
  await page.goto('/#atelier', {waitUntil:'domcontentloaded'})
  const sky = page.locator('#folio-sky')
  await expect(sky).toBeEnabled()
  await sky.press('Enter')
  await expect(page.locator('#notice')).toHaveText('This cover could not be loaded.')
  await expect(page.locator('.atelier-plate')).toHaveText('The Raven’s Nocturne')
  await page.unroute(url)
  await sky.press('Enter')
  await expect(page.locator('.atelier-plate')).toHaveText('The Vitrail')
  const print = page.locator('.atelier-art picture:not(.atelier-old-cover) img')
  await expect.poll(() => print.evaluate((image:HTMLImageElement) =>
    image.naturalWidth > 0 && image.naturalHeight > image.naturalWidth)).toBe(true)
})
