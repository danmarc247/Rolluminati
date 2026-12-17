import { expect, test } from '@playwright/test'

test('night candle and reflected light soften through the same continuous theme fade', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const candle = page.locator('.nightlight')
  await expect(candle).toHaveCSS('opacity', '1')
  const ranges = await candle.evaluate((layer) => {
    const flame = layer.querySelector('.flame')!
    const pulse = (element: Element, pseudo?: string) => {
      const css = getComputedStyle(element, pseudo)
      const animation = layer.getAnimations({ subtree: true }).find((motion) =>
        motion instanceof CSSAnimation && motion.animationName === css.animationName &&
        Math.abs(Number(motion.effect?.getTiming().duration) / 1000 - Number.parseFloat(css.animationDuration)) < 0.01,
      )
      if (!animation?.effect) throw new Error('Missing candle pulse')
      const points = animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : []
      return {
        opacity: points.map((point) => Number(point.opacity)),
        duration: Number(animation.effect.getTiming().duration),
      }
    }
    return { direct: pulse(flame), reflected: pulse(layer, '::after') }
  })
  for (const pulse of Object.values(ranges)) {
    expect(pulse.duration).toBeGreaterThan(10_000)
    expect(Math.max(...pulse.opacity) - Math.min(...pulse.opacity)).toBeGreaterThan(0.035)
    expect(Math.max(...pulse.opacity) - Math.min(...pulse.opacity)).toBeLessThan(0.07)
  }
  expect(ranges.direct.duration).not.toBe(ranges.reflected.duration)
  if (process.env.CANDLELIGHT_PROOF) await page.screenshot({ path: test.info().outputPath('night-glow.png') })

  const switcher = page.getByRole('button', { name: 'Switch to day' })
  await switcher.press('Enter')
  await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
  const midFade = await candle.evaluate((layer) => {
    const transition = layer.getAnimations().find((motion) =>
      motion instanceof CSSTransition && motion.transitionProperty === 'opacity',
    )
    if (!transition?.effect) throw new Error('The nightlight should crossfade')
    const { delay, duration } = transition.effect.getTiming()
    transition.pause()
    transition.currentTime = (delay ?? 0) + Number(duration) * 0.5
    const style = getComputedStyle(layer)
    return { opacity: Number(style.opacity), visibility: style.visibility }
  })
  expect(midFade.opacity).toBeGreaterThan(0)
  expect(midFade.opacity).toBeLessThan(1)
  expect(midFade.visibility).toBe('visible')

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(candle).toHaveCSS('opacity', '0')
  await expect(candle.locator('.flame')).toHaveCSS('animation-name', 'none')
  const night = page.getByRole('button', { name: 'Switch to night' })
  await expect(night).toBeEnabled()
  await night.press('Enter')
  await expect(candle).toHaveCSS('opacity', '1')
})
