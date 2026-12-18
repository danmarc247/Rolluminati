import { capturePath } from '../scripts/portraits'
import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

test('the Atelier plaque is clear of its controls and Back returns home on portrait phones', async ({ page }) => {
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('/')
  const gallery = page.getByRole('button', { name: 'Art gallery' })
  const atelier = page.locator('.atelier')
  const menu = atelier.getByRole('button', { name: 'Main menu', exact: true })
  const sky = atelier.locator('#folio-sky')
  const title = atelier.locator('.atelier-title')
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    for (const daylight of [false, true]) {
      await gallery.click()
      if (daylight) await sky.click()
      await expect(sky).toHaveAccessibleName(daylight ? 'Switch to night' : 'Switch to day')
      await expect(menu).toBeInViewport()
      await expect(title.getByRole('heading', { name: 'The Atelier' })).toBeVisible()
      const plaque = (await title.boundingBox())!
      for (const control of [menu, sky]) {
        const bounds = (await control.boundingBox())!
        expect(bounds.y + bounds.height).toBeLessThan(plaque.y)
      }
      await expect(menu).toHaveCSS('position', 'relative')
      await expect(atelier.getByRole('button', { name: 'Roll sample dice' })).toHaveCSS('position', 'relative')
      await expect(atelier.locator('.atelier-wall[data-cloth="glass"]')).toHaveCSS('opacity', daylight ? '1' : '0')
      await menu.click()
      await expect(gallery).toBeVisible()
      if (daylight) await page.locator('#eclipse').click()
    }
  }
})

async function fitted(image: Locator, asset: string) {
  await expect.poll(() => image.evaluate(async (node: HTMLImageElement) => {
    await node.decode()
    return node.currentSrc
  })).toContain(asset)
  await expect(image).toHaveCSS('object-fit', 'contain')
  expect(await image.evaluate((img) => {
    const frame = img.closest('.atelier-art')!.getBoundingClientRect()
    const { top, bottom } = img.getBoundingClientRect()
    return top >= frame.top + 1 && bottom <= frame.bottom - 1
  })).toBe(true)
}

for (const viewport of [{ width: 320, height: 568 }, { width: 1366, height: 850 }]) {
  test(`Atelier art and studies work at ${viewport.width}×${viewport.height} in both palettes`, async ({ page }) => {
    test.setTimeout(45_000)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(viewport)
    await page.route('**/audio/**', (route) => route.abort())
    await page.goto('/')
    await page.getByRole('button', { name: 'Art gallery' }).press('Enter')
    const atelier = page.locator('.atelier')
    const image = atelier.locator('.atelier-art picture > img:not(.atelier-old-cover)')
    const sky = atelier.locator('#folio-sky')
    const next = atelier.getByRole('button', { name: 'Next cover' })
    const previous = atelier.getByRole('button', { name: 'Previous cover' })
    const suffix = viewport.width < viewport.height ? '-mobile.webp' : '.webp'
    await expect(atelier.getByRole('heading', { name: 'The Atelier' })).toBeFocused()
    await fitted(image, 'opening' + suffix)
    await expect(next).toBeInViewport()
    expect(await atelier.evaluate((node) => node.scrollWidth)).toBe(viewport.width)

    await next.press('ArrowRight')
    await fitted(image, 'vitrail' + suffix)
    await previous.press('Enter')
    await fitted(image, 'opening' + suffix)

    await sky.press('Enter')
    await expect(sky).toHaveAccessibleName('Switch to night')
    await fitted(image, 'vitrail' + suffix)
    await expect(sky).toBeEnabled({ timeout: 8000 })
    await expect(atelier.locator('.atelier-old-cover')).toHaveCount(0)
    await expect(atelier.getByRole('button', { name: 'Vitrail', exact: true })).toHaveAttribute('aria-pressed', 'true')

    const fox = atelier.locator('.atelier-portrait').first()
    await expect(fox).toHaveAccessibleName('Renard, idle. Change expression')
    await fox.press('Enter')
    await expect(fox).toHaveAccessibleName('Renard, thoughtful. Change expression')
    await fox.press('Enter')
    await expect(fox).toHaveAccessibleName('Renard, smug. Change expression')
    await fox.press('Enter')
    await expect(fox).toHaveAccessibleName('Renard, maniacal. Change expression')
    await expect.poll(() => fox.evaluate((node) =>
      node.getAnimations({ subtree: true }).some((animation) => animation.id === 'expression-change'),
    )).toBe(true)
    await fox.press('Enter')
    await fox.press('Enter')
    await fox.press('Enter')
    await fox.press('Enter')
    await expect(fox.locator('.portrait[aria-hidden="false"]')).toHaveAttribute('data-face', '3')
    await expect(fox).toHaveAccessibleName('Renard, desperate. Change expression')

    const roll = atelier.getByRole('button', { name: 'Roll sample dice' })
    await expect(atelier.locator('.atelier-die')).toHaveCount(5)
    const previousDice = await atelier.locator('.atelier-die').first().getAttribute('data-id')
    await roll.press('Enter')
    await expect(atelier.locator('.atelier-die').first()).not.toHaveAttribute('data-id', previousDice!)
    await expect(atelier.getByRole('status')).toHaveText(/water [1-6], fire [1-6], grass [1-6], ground [1-6], electric [1-6]/)
    await atelier.getByRole('button', { name: 'Herbal', exact: true }).press('Enter')
    await expect(atelier.getByRole('button', { name: 'Herbal', exact: true })).toHaveAttribute('aria-pressed', 'true')

    await sky.press('Enter')
    await fitted(image, 'opening' + suffix)
    await expect(sky).toBeEnabled({ timeout: 8000 })
    await expect(fox.locator('.portrait[aria-hidden="false"]')).toHaveAttribute('data-face', '3')

    await next.press('Enter')
    await atelier.getByRole('button', { name: 'Set as cover' }).press('Enter')
    await expect(atelier.getByRole('button', { name: 'Current cover' })).toBeDisabled()
    await atelier.getByRole('button', { name: 'Main menu' }).press('Enter')
    await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
  })
}

test('all four studies cycle through combat poses without moving the portrait grid',async ({page})=>{
  await page.setViewportSize(process.env.DOC_SHOTS ? {width:390,height:844} : {width:320,height:568})
  await page.goto('/#atelier')
  const cards = page.locator('.atelier-portrait')
  await expect(cards).toHaveCount(4)
  for (const day of [false,true]) {
    if (day) await page.locator('#folio-sky').press('Enter')
    const grid = page.locator('.atelier-portrait-grid')
    await grid.evaluate(el=>el.scrollIntoView({block:'center'}))
    const offset = () => grid.evaluate(el=>(el as HTMLElement).offsetTop)
    const start = await offset()
    for (let i=0; i<4; i++) {
      const card = cards.nth(i)
      for (const mood of ['thoughtful','smug','frenzy','startled','frustrated','composed','desperate','revived','composed']) {
        await card.press('Enter')
        await expect(card).toHaveAttribute('data-temper',mood)
        expect(await offset()).toBe(start)
        expect(await card.locator('small').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
      }
    }
    await expect(cards.locator('small')).toHaveText(['Idle','Idle','Idle','Idle'])
    if (process.env.DOC_SHOTS && test.info().project.name === 'firefox') {
      for (const [i, steps] of [2,3,1,7].entries()) {
        for (let n=0;n<steps;n++) await cards.nth(i).press('Enter')
      }
      await page.locator('.atelier-portraits').evaluate(el=>el.scrollIntoView({block:'center'}))
      await page.screenshot({path:capturePath('docs/screens/study-'+(day?'day':'night')+'.png'),animations:'disabled'})
      for (const [i, steps] of [7,6,8,2].entries()) {
        for (let n=0;n<steps;n++) await cards.nth(i).press('Enter')
      }
    }
    if (process.env.STUDY_PROOF) await page.screenshot({path:'.cache/study-'+day+'-'+test.info().project.name+'.png'})
  }
})
