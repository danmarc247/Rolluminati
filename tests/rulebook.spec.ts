import { expect, test } from '@playwright/test'

for (const [width, height] of [
  [320, 568],
  [390, 844],
]) {
  test(`rulebook stays readable and returns to settings at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await page.locator('#settings').click()
    for (const theme of ['night', 'day']) {
      await page.locator('#settings-rules').click()
      const book = page.getByRole('region', { name: 'Rules of play' })
      await expect(book.locator('h3')).toHaveCount(8)
      await expect(book.locator('.rule-strategy')).toContainText('rival’s die lifetimes')
      await expect(book.getByRole('table')).toHaveAccessibleName('Gem payouts')
      await expect(book.locator('tbody tr')).toHaveCount(11)
      await expect(book).toContainText('neither damage nor an item')
      await expect(book).toContainText('only 9 works')
      if (theme === 'day') await page.locator('#panel-sky').click()
      await page.evaluate(() => document.fonts.ready)
      expect(await book.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
      expect(
        await page.locator('#panel').evaluate((el) => el.scrollHeight - el.clientHeight),
      ).toBeLessThanOrEqual(1)
      if (process.env.RULE_PREVIEWS) await page.screenshot({ path: `.cache/rules-${theme}-${width}.png` })
      for (const name of ['Resolve the Gems', 'Wager an Item', 'Finish the Duel']) {
        await book.getByRole('button', { name: new RegExp(name) }).click()
        await expect(book.getByRole('heading', { name })).toBeInViewport()
        await page.locator('#rule-index').click()
        await expect(book.locator('nav')).toBeInViewport()
        await expect(book.locator('.rule-strategy')).toBeInViewport()
      }
      await page.locator(theme === 'night' ? '#rule-back' : '#close').click()
      await expect(page.locator('#heading')).toHaveText('Settings')
      await expect(page.locator('#settings-rules')).toBeFocused()
    }
  })
}
