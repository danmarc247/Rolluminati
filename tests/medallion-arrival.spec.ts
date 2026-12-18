import { expect, test } from '@playwright/test'

test('duel medallions enter from opposite sides while the countdown runs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.locator('#solo').click()
  await page.evaluate(() => {
    document.addEventListener('animationstart', event => {
      if (event.animationName !== 'seat-medallion' || !(event.target instanceof HTMLElement)) return
      const fighter = event.target
      const animation = fighter.getAnimations().find(candidate =>
        candidate instanceof CSSAnimation && candidate.animationName === event.animationName)
      const effect = animation?.effect
      if (!(effect instanceof KeyframeEffect)) return
      fighter.dataset.arrival = effect.getKeyframes()[0].opacity + ':' +
        getComputedStyle(fighter).getPropertyValue('--arrival').trim()
    })
  })
  await page.locator('#begin').click()
  const mine = page.locator('.rivals .fighter.mine')
  const theirs = page.locator('.rivals .fighter.theirs')
  await expect(mine).toHaveAttribute('data-arrival', '0:-50vw')
  await expect(theirs).toHaveAttribute('data-arrival', '0:50vw')
  await expect(mine).toHaveCSS('opacity', '1')
  await expect(theirs).toHaveCSS('translate', 'none')
  await expect(page.locator('.board')).not.toHaveClass(/\blive\b/)
})
