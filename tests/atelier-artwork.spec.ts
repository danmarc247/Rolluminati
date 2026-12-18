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

test('portrait folio controls fit above the fold in both palettes', async ({page}) => {
  await page.goto('/#atelier')
  await expect(page.locator('#folio-sky')).toBeEnabled()
  await page.evaluate(() => document.fonts.ready)
  for (const [width, height] of [[320,568],[375,667],[375,720],[375,812],[390,844],[430,932]]) {
    await page.setViewportSize({width, height})
    for (let i = 0; i < 2; i++) {
      const caption = page.locator('.atelier-caption')
      await expect.poll(async () => {
        const rect = (await caption.boundingBox())!
        return rect.y + rect.height
      }).toBeLessThanOrEqual(height - 6)
      expect(await page.locator('.atelier').evaluate(node => node.scrollTop)).toBe(0)
      await page.locator('#folio-sky').press('Enter')
      await expect(page.locator('#folio-sky')).toBeEnabled()
    }
  }
})

test('the folio pauses offscreen and releases the previous print on a dissolve', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/#atelier')
  const proof = page.locator('.atelier-art .proof-light')
  await expect(proof).toBeVisible()
  const paints = await proof.evaluateHandle((canvas: HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!
    const clear = ctx.clearRect.bind(ctx)
    let count = 0
    ctx.clearRect = (...args) => { count++; clear(...args) }
    return () => count
  })
  const count = () => paints.evaluate(read => read())
  await expect.poll(count).toBeGreaterThan(2)
  // Assigning even the same canvas dimensions clears all lighting for
  // a frame. Watch for backing-store resets across a scroll round trip.
  const resets = await proof.evaluateHandle(canvas => {
    let count = 0
    const observer = new MutationObserver(records => {count += records.length})
    observer.observe(canvas, {attributeFilter:['width','height']})
    return () => { observer.disconnect(); return count }
  })
  const gallery = page.locator('.atelier')
  await gallery.evaluate(node => { node.scrollTop = node.scrollHeight })
  await expect(proof).not.toBeInViewport()
  const settle = () => page.evaluate(() => new Promise<void>(resolve => {
    let n = 0
    const tick = () => ++n === 9 ? resolve() : requestAnimationFrame(tick)
    requestAnimationFrame(tick)
  }))
  await settle()
  const parked = await count()
  await settle()
  expect(await count()).toBe(parked)
  await gallery.evaluate(node => { node.scrollTop = 0 })
  await expect.poll(count).toBeGreaterThan(parked)
  expect(await resets.evaluate(read => read())).toBe(0)
  await resets.dispose()
  await page.locator('.atelier-next').press('Enter')
  await expect(page.locator('.atelier-plate')).toHaveText('The Vitrail')
  await expect(proof).toHaveCount(1)
  const last = await count()
  await settle()
  expect(await count()).toBe(last)
  await paints.dispose()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(proof).toBeHidden()
})

test('the Atelier sky switch keeps keyboard focus and ignores repeats during decode', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/#atelier')
  const sky = page.locator('#folio-sky')
  await expect(sky).toBeEnabled()
  await page.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode
    const gate = new Promise<void>(resolve => {
      window.addEventListener('release-print', () => resolve(), {once:true})
    })
    HTMLImageElement.prototype.decode = async function () {
      if (this.closest('.atelier > picture[hidden]')) await gate
      return decode.call(this)
    }
  })
  try {
    await sky.focus()
    await page.keyboard.press('Enter')
    await expect(sky).toBeDisabled()
    await expect(sky).toBeFocused({timeout:1000})
    const print = page.locator('.atelier > picture[hidden]')
    await print.evaluate(node => node.setAttribute('data-first-request', ''))
    await page.keyboard.press('Enter')
    await expect(print).toHaveAttribute('data-first-request', '')
    await expect(page.locator('html')).not.toHaveClass(/daylight/)
  } finally {
    await page.evaluate(() => { window.dispatchEvent(new Event('release-print')) })
  }
  await expect(sky).toBeEnabled()
  await expect(sky).toBeFocused()
  await expect(sky).toHaveAccessibleName('Switch to night')
  await page.keyboard.press('Enter')
  await expect(sky).toHaveAccessibleName('Switch to day')
  await expect(sky).toBeFocused()
  expect(await page.locator('.atelier').evaluate(node => node.scrollTop)).toBe(0)
})
