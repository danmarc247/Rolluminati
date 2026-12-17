import { expect, test } from '@playwright/test'

test('shore visitors arrive only by day and respect reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const visitors = cover.locator('.lake-visitors')
  const wax = cover.locator('.portrait-motion .wax-run')
  await expect(cover).toHaveAttribute('data-resting-plate', 'night')

  await expect(wax).toBeVisible()
  await page.clock.runFor(10_000)
  await expect(visitors).not.toHaveAttribute('data-visitor', /.+/)

  await cover.locator('#eclipse').click()
  await expect(cover).toHaveAttribute('data-resting-plate', 'day', { timeout: 8_000 })
  await expect(wax).toBeHidden()
  await page.clock.runFor(10_000)
  await expect(visitors).toHaveAttribute('data-visitor', 'heron')
  await expect(visitors).toHaveCSS('opacity', '1')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(visitors).toBeHidden()
})
