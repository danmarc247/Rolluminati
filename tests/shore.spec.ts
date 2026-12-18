import { expect, test } from '@playwright/test'

test('shore visitors arrive only by day and respect reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'drawImage', {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        if (this.canvas.classList.contains('lake-visitors')) {
          const key = args.length === 5 ? 'birds' : 'strips'
          const counts = this.canvas.dataset
          counts[key] = String(Number(counts[key] ?? 0) + 1)
        }
        return Reflect.apply(draw, this, args)
      },
    })
  })
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const visitors = cover.locator('.lake-visitors')
  const wax = cover.locator('.portrait-motion .wax-run')
  await expect(cover).toHaveAttribute('data-resting-plate', 'night')

  const motion = () => cover.evaluate(node => {
    const read = (part: string, pseudo?: string) =>
      getComputedStyle(node.querySelector('.portrait-motion ' + part)!, pseudo).animationPlayState
    return [read('.wax-run', '::before'), read('.wax-run', '::after'), read('.flask-wine i'),
      read('.lake-reflection i'), read('.lake-reflection', '::before'), read('.lake-reflection', '::after'),
      read('.mantle', '::after')]
  })
  const still = Array(7).fill('paused')
  await expect(wax).toBeVisible()
  expect(await motion()).toEqual(['running','running','running', ...still.slice(3)])
  await cover.evaluate(node => node.setAttribute('data-faint-plate','night'))
  expect(await motion()).toEqual(still)
  await cover.evaluate(node => node.setAttribute('data-faint-plate','day'))
  await page.clock.runFor(10_000)
  await expect(visitors).not.toHaveAttribute('data-visitor', /.+/)

  await cover.locator('#eclipse').click()
  await expect(cover).toHaveAttribute('data-resting-plate', 'day', { timeout: 8_000 })
  await expect(wax).toBeHidden()
  await page.clock.runFor(10_000)
  await expect(visitors).toHaveAttribute('data-visitor', 'heron')
  await expect(visitors).toHaveCSS('opacity', '1')

  const paints = async () => Number(await visitors.getAttribute('data-birds'))
  await cover.evaluate(node => node.setAttribute('data-faint-plate','day'))
  expect(await motion()).toEqual(still)
  const eclipsed = await paints()
  await page.clock.runFor(500)
  expect(await paints()).toBe(eclipsed)
  await cover.evaluate(node => node.setAttribute('data-faint-plate','night'))
  expect(await motion()).toEqual([...still.slice(0,3),'running','running','running','running'])
  const before = await paints()
  await page.clock.runFor(1000)
  const frames = await paints() - before
  expect(frames).toBeGreaterThanOrEqual(29)
  expect(frames).toBeLessThanOrEqual(31)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const parked = await paints()
  await page.clock.runFor(12000)
  expect(await paints()).toBe(parked)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(100)
  expect(await paints()).toBeGreaterThan(parked)
  await expect(visitors).toHaveAttribute('data-visitor', 'heron')
  await page.clock.runFor(3800)
  const strips = Number(await visitors.getAttribute("data-strips"))
  expect(strips).toBeGreaterThan(0)
  expect(strips).toBeLessThan((await paints()) * 18)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(visitors).toBeHidden()
})

test('the heron stays in view until it passes behind the raven', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install()
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage
    Object.defineProperty(CanvasRenderingContext2D.prototype, 'drawImage', {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        const result = Reflect.apply(draw, this, args)
        if (this.canvas.classList.contains('lake-visitors') && args.length === 5) {
          const data = this.canvas.dataset
          data.flightFrames = String(Number(data.flightFrames ?? 0) + 1)
          const sky = this.getImageData(0, 0, this.canvas.width, 114).data
          if (sky.some((channel, index) => index % 4 === 3 && channel >= 32)) {
            data.lastSeenFrame = data.flightFrames
          }
        }
        return result
      },
    })
  })
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const visitors = cover.locator('.lake-visitors')
  await cover.locator('#eclipse').click()
  await expect(cover).toHaveAttribute('data-resting-plate', 'day', { timeout: 8_000 })
  await page.clock.runFor(10_000)
  await expect(visitors).toHaveAttribute('data-visitor', 'heron')
  await page.clock.runFor(10_000)
  await expect(visitors).not.toHaveAttribute('data-visitor', /.+/)
  const frames = Number(await visitors.getAttribute('data-flight-frames'))
  const lastSeen = Number(await visitors.getAttribute('data-last-seen-frame'))
  expect(frames).toBeGreaterThan(200)
  expect(frames - lastSeen).toBeLessThan(12)
})
