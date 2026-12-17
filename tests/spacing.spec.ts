import { expect, test } from '@playwright/test'

test('both casting nameplates keep every name inside the engraving at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.locator('#solo').click()
  await page.locator('#mode').click()
  await page.locator('#exhibition').click()
  await page.evaluate(() => document.fonts.ready)

  const names = ['Renard', 'Corbeau', 'Lièvre', 'Blaireau']
  const portraits = page.locator('.casting .animal')
  // Horizontal spans of bare felt through the middle of the two atlas crops.
  const plates = [
    { id: '#animal', role: 'You', felt: [0.29, 0.92], center: 0.605 },
    { id: '#opponent', role: 'CPU', felt: [0.08, 0.75], center: 0.415 },
  ]

  for (const { id, role, felt, center } of plates) {
    const button = page.locator(id)
    for (const [index, name] of names.entries()) {
      await button.press('Enter')
      await portraits.nth(index).press('Enter')
      await expect(button).toHaveText(`${role} ${name}`)
      const text = await button.evaluate((plate) => {
        const bounds = plate.getBoundingClientRect()
        const label = plate.querySelector('span')!.getBoundingClientRect()
        const name = plate.lastChild as Text
        const range = new Range()
        range.setStart(name, name.data.length - name.data.trimStart().length)
        range.setEnd(name, name.data.length)
        const glyphs = range.getBoundingClientRect()
        return {
          bounds: bounds.width,
          left: label.left - bounds.left,
          right: glyphs.right - bounds.left,
          lines: range.getClientRects().length,
          baselineOffset: Math.abs((label.top + label.bottom - glyphs.top - glyphs.bottom) / 2),
        }
      })

      expect(text.lines).toBe(1)
      expect(text.baselineOffset).toBeLessThan(3)
      expect(text.left - felt[0] * text.bounds).toBeGreaterThan(2)
      expect(felt[1] * text.bounds - text.right).toBeGreaterThan(2)
      expect(Math.abs((text.left + text.right) / 2 - center * text.bounds)).toBeLessThan(2)
    }
  }
})
