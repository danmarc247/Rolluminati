import { expect, test } from '@playwright/test'
import type { Locator } from '@playwright/test'

async function expectIdleMotion(layer: Locator) {
  await expect(layer).toBeVisible()
  const tracks = await layer.evaluate((plate) => {
    return ['.muzzle', '.beak', '.ear', '.knuckle .digit', '.knuckle .follow', '.foot .follow', '.living-eye b', '.poppy-head i'].map((selector) => {
      const part = plate.querySelector(selector)!
      const motion = part.getAnimations().find((animation) => animation.effect?.getTiming().iterations === Infinity)
      if (!motion?.effect) return { selector, running: false, poses: 0, cycle: 0 }
      const running = motion.playState === 'running'
      const { duration, delay = 0 } = motion.effect.getTiming()
      const cycle = Number(duration)
      const previousTime = motion.currentTime
      motion.pause()
      const positions = [0.08, 0.25, 0.38, 0.53, 0.7].map((phase) => {
        motion.currentTime = cycle * phase - delay
        return getComputedStyle(part).transform
      })
      motion.currentTime = previousTime
      if (running) motion.play()
      return { selector, running, poses: new Set(positions).size, cycle }
    })
  })
  for (const track of tracks) {
    expect(track.running, track.selector).toBe(true)
    expect(track.poses, track.selector).toBeGreaterThan(1)
  }
  expect(new Set(tracks.map((track) => track.cycle)).size).toBeGreaterThanOrEqual(4)
  await expect(layer.locator('.living-eye')).toHaveCount(2)
  await expect(layer.locator('.living-eye > b')).toHaveCount(2)
}

test('night and day performers move on their own and pause when the document is hidden', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const night = cover.locator('.paper > .players')
  const daylight = cover.locator('.day-print > .players')
  await expectIdleMotion(night.locator('.portrait-motion'))
  await expect(daylight.locator('.portrait-motion .living-eye b').first()).toHaveCSS('animation-play-state', 'paused')

  await cover.locator('#eclipse').press('Enter')
  await expect(cover).toHaveAttribute('data-resting-plate', 'day', { timeout: 8000 })
  await expectIdleMotion(daylight.locator('.portrait-motion'))

  await page.setViewportSize({ width: 932, height: 430 })
  await expectIdleMotion(daylight.locator('.wide-motion'))
  const eye = daylight.locator('.wide-motion .living-eye b').first()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(eye).toHaveCSS('animation-play-state', 'paused')
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(eye).toHaveCSS('animation-play-state', 'running')

  await cover.locator('#eclipse').press('Enter')
  await expect(cover).toHaveAttribute('data-resting-plate', 'night', { timeout: 8000 })
  await expectIdleMotion(night.locator('.wide-motion'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(night.locator('.wide-motion')).toBeHidden()
  await expect(cover.locator('#solo')).toBeInViewport()
})

test('minute reflections run only on the visible plate and rest behind a dialog', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  const bubbles = page.locator('.flask-wine i').first()
  const ripples = page.locator('.lake-reflection i').first()
  await expect(bubbles).toHaveCSS('animation-play-state','running')
  await expect(ripples).toHaveCSS('animation-play-state','paused')
  await page.locator('#settings').click()
  await expect(bubbles).toHaveCSS('animation-play-state','paused')
  await page.locator('#done').click()
  await page.locator('#eclipse').click()
  await expect(bubbles).toHaveCSS('animation-play-state','paused',{timeout:8000})
  await expect(ripples).toHaveCSS('animation-play-state','running')
})

test('a dialog parks the painted backdrop but permits a full sky dissolve and wake', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:375,height:635})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const sky = cover.locator('canvas[data-atmosphere]')
  const paints = await sky.evaluateHandle((canvas:HTMLCanvasElement) => {
    const ctx = canvas.getContext('2d')!
    const clear = ctx.clearRect.bind(ctx)
    let count = 0
    ctx.clearRect = (...args) => { count++; clear(...args) }
    return () => count
  })
  const count = () => paints.evaluate(read => read())
  const loops = (selector: string) => cover.locator(selector).evaluate(node =>
    node.getAnimations({subtree:true}).filter(animation =>
      animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity
    ).length)
  const menuLoops = await loops('.invitation')
  expect(menuLoops).toBeGreaterThan(0)
  await expect.poll(count).toBeGreaterThan(1)
  await page.locator('#settings').press('Enter')
  await expect(cover).toHaveAttribute('data-motion-asleep','')
  const title = cover.locator('.paper > picture .calligraphy i')
  await expect(title).toHaveCSS('animation-play-state','paused')
  await expect.poll(() => loops('.invitation')).toBe(0)
  const stopped = await count()
  await page.evaluate(() => new Promise<void>(resolve => {
    let frames = 0
    const next = () => ++frames < 10 ? requestAnimationFrame(next) : resolve()
    requestAnimationFrame(next)
  }))
  expect(await count()).toBe(stopped)
  await page.locator('#panel-sky').press('Enter')
  await expect.poll(count).toBeGreaterThan(stopped + 2)
  await expect(cover).toHaveAttribute('data-resting-plate','day',{timeout:8000})
  await expect(cover).toHaveAttribute('data-motion-asleep','')
  await expect.poll(() => loops('.invitation')).toBe(0)
  await page.locator('#done').press('Enter')
  await expect.poll(() => loops('.invitation')).toBe(menuLoops)
  const resumed = await count()
  await expect.poll(count).toBeGreaterThan(resumed + 2)
  await expect(cover.locator('.day-print .calligraphy i')).toHaveCSS('animation-play-state','running')
  await paints.dispose()
})

test('day figures rest during the eclipse delay and wake as the glass appears', async ({page}) => {
  await page.setViewportSize({width:390, height:844})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const eye = cover.locator('.day-print .portrait-motion .living-eye b').first()
  await cover.locator('#eclipse').press('Enter')
  await expect(cover).toHaveAttribute('data-dawn-delay','')
  await expect(eye).toHaveCSS('animation-play-state','paused')
  await expect(cover.locator('.sunrise')).toHaveCSS('opacity','0')
  await expect(eye).toHaveCSS('animation-play-state','running')
  await expect(cover).not.toHaveAttribute('data-dawn-delay','')
  await expect(cover).toHaveAttribute('data-resting-plate','day',{timeout:8000})
})

test('masked figures rest at the faint ends of the dissolve and share the middle', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const night = cover.locator('.paper > .players .portrait-motion .joint').first()
  const day = cover.locator('.day-print .portrait-motion .joint').first()
  await expect(cover).toHaveAttribute('data-faint-plate','day')
  await cover.locator('#eclipse').press('Enter')
  // Isolate the glass timeline from the independently eased eclipse.
  const shadow = await page.addStyleTag({content:
    '.cover.paired .paper::after {transition:none!important;opacity:0!important}'})
  const veil = cover.locator('.sunrise')
  const fade = await veil.evaluateHandle(node => {
    const animation = node.getAnimations().find(a => (a as CSSTransition).transitionProperty === 'opacity')!
    animation.pause()
    return animation
  })
  const seek = async (position:number) => fade.evaluate((animation, progress) => {
    const { delay = 0, duration } = animation.effect!.getTiming()
    animation.currentTime = delay + Number(duration) * progress
  }, position)
  await seek(.08)
  await expect(cover).not.toHaveAttribute('data-dawn-delay','')
  await expect(day).toHaveCSS('animation-play-state','paused')
  await expect(night).toHaveCSS('animation-play-state','running')
  await seek(.5)
  await expect(day).toHaveCSS('animation-play-state','running')
  await expect(night).toHaveCSS('animation-play-state','running')
  await shadow.evaluate(node => {
    node.textContent = '.cover.paired .paper::after {transition:none!important;opacity:.89!important}'
  })
  await expect(night).toHaveCSS('animation-play-state','paused')
  await expect(day).toHaveCSS('animation-play-state','running')
  await shadow.evaluate(node => {
    node.textContent = '.cover.paired .paper::after {transition:none!important;opacity:0!important}'
  })
  await expect(night).toHaveCSS('animation-play-state','running')
  await seek(.92)
  await expect(night).toHaveCSS('animation-play-state','paused')
  await expect(day).toHaveCSS('animation-play-state','running')
  await fade.evaluate(animation => animation.finish())
  await expect(cover).toHaveAttribute('data-resting-plate','day')
})

for (const [width,height] of [[320,568],[390,844]]) {
  test(`atmosphere restores full resolution after a motion change at ${width}px`, async ({page}) => {
    await page.setViewportSize({width,height})
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.route('**/audio/**', route => route.abort())
    await page.goto('/')
    const cover = page.locator('.cover.paired')
    const sky = cover.locator('canvas[data-atmosphere]')
    const size = () => sky.evaluate((canvas:HTMLCanvasElement) => [canvas.width,canvas.height])
    await expect.poll(async () => (await size())[0]).toBeGreaterThan(250)
    const fullSize = () => sky.evaluate((canvas:HTMLCanvasElement) => {
      const box = canvas.getBoundingClientRect()
      const ratio = Math.min(devicePixelRatio, 1.32, 1100 / Math.max(box.width, 1))
      return canvas.width > 250 && Math.abs(canvas.width - box.width * ratio) <= 1 &&
        Math.abs(canvas.height - box.height * ratio) <= 1
    })
    await page.locator('#settings').press('Enter')
    const motion = page.getByRole('switch', {name:'Reduced motion'})
    for (const theme of ['day','night']) {
      await motion.press('Enter')
      await expect.poll(size).toEqual([1,1])
      await page.locator('#panel-sky').press('Enter')
      await expect(cover).toHaveAttribute('data-resting-plate',theme)
      await motion.press('Enter')
      await page.locator('#done').press('Enter')
      await expect.poll(fullSize).toBe(true)
      await expect(cover).toHaveAttribute('data-faint-plate',theme === 'day' ? 'night' : 'day')
      await page.locator('#settings').press('Enter')
    }
    // A brief preference change can be delivered before the browser
    // performs layout. ResizeObserver then sees no box-size change.
    await motion.evaluate(async (button: HTMLButtonElement) => {
      button.click()
      await Promise.resolve()
      button.click()
    })
    await page.locator('#done').press('Enter')
    await expect.poll(fullSize).toBe(true)
  })
}

test('flask beads widen at the liquid line without crossing the painted edge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const wine = page.locator('.flask-wine')
  for (const [width, height] of [[320, 568], [390, 844], [430, 932]]) {
    await page.setViewportSize({ width, height })
    const samples = await wine.evaluate(node => {
      const vessel = node.getBoundingClientRect()
      return Array.from(node.children, bead => {
        const motion = bead.getAnimations().find(a => (a as CSSAnimation).animationName === 'decant')!
        motion.pause()
        const timing = motion.effect!.getTiming()
        return [.11, .36, .42, .49].map(phase => {
          motion.currentTime = timing.delay! + Number(timing.duration) * (1 + phase)
          const b = bead.getBoundingClientRect()
          return {
            centre: (b.top + b.height / 2 - vessel.top) / vessel.height,
            inside: b.top >= vessel.top && b.bottom <= vessel.bottom && b.left >= vessel.left && b.right <= vessel.right,
            aspect: b.width / b.height,
            opacity: Number(getComputedStyle(bead).opacity),
          }
        })
      })
    })
    for (const path of samples) {
      expect(path.every(pose => pose.inside)).toBe(true)
      expect(path[0].centre).toBeGreaterThan(.6)
      expect(path[1].centre).toBeGreaterThan(path[2].centre)
      expect(path[2].centre).toBeLessThan(.08)
      expect(path[2].aspect).toBeGreaterThan(5)
      expect(path[2].opacity).toBeGreaterThan(.2)
      expect(path[3].opacity).toBeLessThan(.01)
    }
  }
})
