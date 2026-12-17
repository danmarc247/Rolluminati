import { test, expect } from '@playwright/test'

test('Safari toolbar height changes keep both covers edge to edge and buttons distinct', async ({page}) => {
  await page.goto('/')
  for (const [width, height] of [[393,657],[393,745],[390,844],[375,635],[320,568],[430,736]]) {
    await page.setViewportSize({width,height})
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    for (const day of [false,true]) {
      const current = page.locator(day ? '.day-print picture' : '.paper > picture')
      await expect(current.locator('.ivory-dice')).toBeVisible()
      await expect.poll(() => current.locator('img').evaluate((img:HTMLImageElement) => img.naturalHeight > img.naturalWidth)).toBe(true)
      const metrics = await page.locator('.cover').evaluate(el => {
        const rect = el.getBoundingClientRect()
        const boxes = Array.from(el.querySelectorAll('nav button'), b=>b.getBoundingClientRect())
        return {
          edges:[Math.round(rect.left), Math.round(rect.right)],
          count:boxes.length,
          fits: boxes.every((r,i) => r.width >= 43.9 && r.height >= 43.9 && r.left >= 0 &&
            r.right <= innerWidth && r.bottom <= innerHeight && boxes.slice(i+1).every(b =>
              b.left >= r.right-.1 || b.right <= r.left+.1 || b.top >= r.bottom-.1 || b.bottom <= r.top+.1))
        }
      })
      expect(metrics, width+'×'+height).toEqual({edges:[0,width], count:7, fits:true})
      await page.locator('#eclipse').click()
      await expect(page.locator('.cover')).toHaveAttribute('data-resting-plate',day ? 'night' : 'day')
    }
  }
})
