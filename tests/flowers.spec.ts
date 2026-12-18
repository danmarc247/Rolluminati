import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const preferences = {
  tray: ['water', 'fire', 'grass', 'ground', 'electric', 'fire', 'water', 'grass'],
  difficulty: 'normal',
  animal: 0,
  opponent: 1,
  music: false,
  ambience: false,
  effects: false,
  reduce: false,
  cover: 'nocturne',
  field: 'eclipse',
  wins: 0,
  losses: 0,
  inventory: [],
}

async function cover(page: Page) {
  await page.addInitScript((preferences) => {
    localStorage.setItem('rolluminati.1', JSON.stringify(preferences))
  }, preferences)
  await page.goto('/')
  await expect(page.locator('.cover.paired')).toBeVisible()
}

function flower(page: Page, day: boolean, wide: boolean, name = 'crown') {
  const panel = day ? '.day-print .players' : '.paper > .players'
  const plate = wide ? '.wide-motion' : '.portrait-motion'
  return page.locator(`${panel} ${plate} [data-poppy="${name}"]`)
}

async function center(petal: Locator) {
  const bounds = await petal.boundingBox()
  expect(bounds).not.toBeNull()
  return { x: bounds!.x + bounds!.width / 2, y: bounds!.y + bounds!.height / 2 }
}

function reactions(petal: Locator) {
  return petal
    .locator('i')
    .evaluate((head) => head.getAnimations().filter((animation) => animation.id === 'flower-touch').length)
}

async function daylight(page: Page) {
  const scene = page.locator('.cover')
  const switcher = page.locator('#eclipse')
  await expect(scene).toHaveClass(/\bday\b/)
  await expect(switcher).toBeEnabled({ timeout: 8000 })
  await expect(scene.locator('.sunrise')).toHaveCSS('opacity', '1')
  await expect(scene.locator('.lake')).toHaveCount(0)
  await expect(scene.locator('.day-print > picture img')).toBeVisible()
  await expect
    .poll(() =>
      scene.locator('.day-print > picture img').evaluate((node: HTMLImageElement) => node.currentSrc),
    )
    .toContain('/art/vitrail-mobile.webp')
}

async function enamel(page: Page, day: boolean) {
  const faces = [
    { button: '#solo', opacity: '0.91', channel: 0 },
    { button: '#duel', opacity: '0.91', channel: 2 },
    { button: '#learn', opacity: '1', channel: 0 },
  ]
  const paints: number[][] = []
  for (const { button, opacity, channel } of faces) {
    const face = page.locator(`${button} .day-face`)
    await expect(face).toHaveCSS('opacity', day ? opacity : '0')
    await expect(face).toHaveCSS('pointer-events', 'none')
    await expect(face).toHaveAttribute('aria-hidden', 'true')
    const swatch = await face.locator('stop').first().getAttribute('stop-color')
    expect(swatch).toMatch(/^#[0-9a-f]{6}$/i)
    const paint = swatch!
      .slice(1)
      .match(/../g)!
      .map((value) => Number.parseInt(value, 16))
    expect(paint[channel]).toBe(Math.max(...paint))
    paints.push(paint)
  }
  // The gold face has a brighter green channel than either red or teal.
  expect(paints[2][1]).toBeGreaterThan(Math.max(paints[0][1], paints[1][1]) + 55)
}

test.describe('flowers with motion', () => {
  test.use({ reducedMotion: 'no-preference', hasTouch: true })

  test('the original ivory pane stays clear while a second touch continues the poppy bend', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cover(page)
    await page.locator('#eclipse').tap()
    await daylight(page)
    const petal = flower(page, true, false, 'footnote')
    const result = await petal.evaluate((parent) => {
      const head = parent.querySelector('i')!
      const box = parent.getBoundingClientRect()
      const touch = () =>
        parent.closest('.cover')!.dispatchEvent(
          new PointerEvent('pointerdown', {
            clientX: box.left + box.width * 0.55,
            clientY: box.top + box.height * 0.5,
            pointerType: 'touch',
          }),
        )
      const bends = () => head.getAnimations().filter((a) => a.id === 'flower-touch')
      touch()
      const previous = bends()[0]!
      previous.pause()
      previous.currentTime = 370
      const start = getComputedStyle(head).rotate
      touch()
      const current = bends()[0]!
      return {
        start,
        next: (current.effect as KeyframeEffect).getKeyframes()[0].rotate,
        count: bends().length,
        cancelled: previous.playState === 'idle',
      }
    })
    expect(result.count).toBe(1)
    expect(result.cancelled).toBe(true)
    expect(Math.abs(parseFloat(result.start))).toBeGreaterThan(1)
    expect(parseFloat(String(result.next))).toBeCloseTo(parseFloat(result.start), 3)
  })

  for (const wide of [false, true]) {
    test(`poppies respond to touch under both themes on a ${wide ? 'wide' : 'portrait'} cover`, async ({
      page,
    }) => {
      await page.setViewportSize(wide ? { width: 1100, height: 720 } : { width: 390, height: 844 })
      await cover(page)
      const night = flower(page, false, wide)
      const day = flower(page, true, wide)
      await expect(night).toBeVisible()
      const a = await center(night)
      await page.touchscreen.tap(a.x, a.y)
      await expect.poll(() => reactions(night)).toBe(1)
      await expect(page.locator('.cover')).not.toHaveClass(/\bday\b/)

      await page.locator('#eclipse').tap()
      await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
      await expect(page.locator('#eclipse')).toBeEnabled({ timeout: 8000 })
      if (wide) expect(await page.locator('.cover').evaluate((node) => node.scrollTop)).toBe(0)
      await expect(day).toBeVisible()
      const b = await center(day)
      await page.touchscreen.tap(b.x, b.y)
      await expect.poll(() => reactions(day)).toBe(1)
      await expect(day).toHaveCSS('pointer-events', 'none')
      await page.locator('#solo').tap()
      await expect(page.locator('.casting')).toBeVisible()
      await expect(page.locator('[data-poppy]')).toHaveCount(0)
    })
  }

  test('the painted eclipse has a luminous ring, a clear center, and animated light', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cover(page)
    const canvas = page.locator('canvas[data-atmosphere]')
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveCSS('pointer-events', 'none')
    const sample = () =>
      canvas.evaluate((surface: HTMLCanvasElement) => {
        const ctx = surface.getContext('2d')!
        const x = Math.round((surface.width * 192) / 390)
        const y = Math.round((surface.height * 218.5) / 844)
        const width = Math.round((surface.width * 52) / 390)
        const pixels = ctx.getImageData(x - Math.floor(width / 2), y - 2, width, 5).data
        let alpha = 0
        for (let i = 3; i < pixels.length; i += 4) alpha += pixels[i]
        return { center: ctx.getImageData(x, y, 1, 1).data[3], alpha }
      })
    await expect.poll(async () => (await sample()).alpha).toBeGreaterThan(0)
    const first = await sample()
    expect(first.center).toBe(0)
    await expect.poll(async () => (await sample()).alpha).not.toBe(first.alpha)
  })

  test('the completed day transition reveals three enamel faces and the lower poppy responds without a click-through action', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cover(page)
    await expect(page.locator('.sunrise')).toHaveCSS('opacity', '0')
    await enamel(page, false)
    await page.locator('#eclipse').tap()
    await daylight(page)
    await enamel(page, true)

    await page.locator('.cover').evaluate((el) => {
      el.dataset.buttonClicks = '0'
      el.addEventListener(
        'click',
        (event) => {
          if (event.target instanceof Element && event.target.closest('button')) {
            el.dataset.buttonClicks = String(Number(el.dataset.buttonClicks) + 1)
          }
        },
        { capture: true },
      )
    })
    const pad = flower(page, true, false, 'footnote')
    const at = await center(pad)
    await page.touchscreen.tap(at.x, at.y)
    await expect.poll(() => reactions(pad)).toBe(1)
    await expect(page.locator('.cover.day')).toHaveAttribute('data-button-clicks', '0')
    await expect(page.locator('dialog[open], .casting, .board')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Play vs CPU' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'Private duel' })).toBeEnabled()
    await expect(page.getByRole('button', { name: 'How to play' })).toBeEnabled()
  })
})

test.describe('still daylight', () => {
  test.use({ reducedMotion: 'reduce', hasTouch: true })

  test('reduced motion keeps the ivory and enamel visible and suppresses flower touch effects', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await cover(page)
    await page.locator('#eclipse').tap()
    await daylight(page)
    await enamel(page, true)
    const pad = flower(page, true, false, 'footnote')
    await page.touchscreen.tap(22, 805)
    await expect(page.locator('.cover.day')).toBeVisible()
    await expect(page.locator('dialog[open], .casting, .board')).toHaveCount(0)
    await expect(pad).toBeHidden()
    expect(
      await pad.evaluate((el) => el.getAnimations().filter((animation) => animation.playState === 'running')),
    ).toHaveLength(0)
    await expect(page.locator('canvas[data-atmosphere]')).toBeHidden()
  })
})

test('reduced motion presents the printed flowers and keeps the menu interactive', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await cover(page)
  const night = flower(page, false, false)
  await expect(night).toBeHidden()
  await expect(page.locator('canvas[data-atmosphere]')).toBeHidden()
  await page.mouse.click(38, 21)
  expect(await reactions(night)).toBe(0)
  await page.locator('#eclipse').click()
  await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
  await expect(flower(page, true, false)).toBeHidden()
  await page.locator('#solo').click()
  await expect(page.locator('.casting')).toBeVisible()
})

test('wrist, fingertip, gaze and gilt each have an independent motion track', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await cover(page)
  await expect(page.locator('.calligraphy.engraved')).toHaveCount(2)
  for (const panel of ['.paper > .players', '.day-print .players']) {
    if (panel.startsWith('.day')) await page.locator('#eclipse').click()
    const motion = page.locator(panel + ' .portrait-motion')
    await expect(motion).toBeVisible()
    const names = await motion.evaluate((root) =>
      ['.knuckle', '.knuckle .digit', '.foot .digit', '.living-eye b'].map(
        (s) => getComputedStyle(root.querySelector(s)!).animationName,
      ),
    )
    const day = panel.startsWith('.day')
    expect(names).toEqual(['rest-fingers', day ? 'gather-fingers' : 'flex-index', 'flex-index', 'watch'])
    const fingers = motion.locator('.knuckle .digit')
    await expect(fingers.first()).toHaveCSS('animation-play-state', 'running')
    if (day) {
      const delays = await fingers.evaluateAll(nodes => nodes.map(n => getComputedStyle(n).animationDelay))
      expect(delays).toEqual(['-1.2s', '-0.89s'])
    }
    await page.mouse.move(110, 220)
    await expect
      .poll(() =>
        motion
          .locator('.living-eye b')
          .first()
          .evaluate((n) => n.style.getPropertyValue('--gx')),
      )
      .toMatch(/^-0\./)
    await page.mouse.move(315, 300)
  }
})

test('the daylight pair breathe, move their ears or lace and catch the light independently', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await cover(page)
  await page.locator('#eclipse').click()
  await daylight(page)
  const tracks = await page.locator('.day-print .portrait-motion').evaluate((node) => {
    return ['.ear', '.muzzle', '.cravat', '.knuckle', '.beak', '.ruff', '.foot'].map((selector) => {
      const joint = node.querySelector<HTMLElement>(selector)!
      const animation = joint.getAnimations().find((a) => a.effect?.getTiming().iterations === Infinity)!
      const playing = animation.playState
      const cycle = Number(animation.effect!.getTiming().duration)
      animation.pause()
      const origin = joint.getBoundingClientRect()
      const samples = Array.from({ length: 16 }, (_, i) => {
        animation.currentTime = (cycle * i) / 16
        const rect = joint.getBoundingClientRect()
        return [rect.x + rect.width / 2, rect.y + rect.height / 2]
      })
      const span = (axis: number) =>
        Math.max(...samples.map((v) => v[axis])) - Math.min(...samples.map((v) => v[axis]))
      return { selector, playing, cycle, extent: Math.max(span(0), span(1)), width: origin.width }
    })
  })
  for (const track of tracks) {
    expect(track.playing, track.selector).toBe('running')
    expect(track.extent, track.selector).toBeGreaterThan(0.06)
    expect(track.extent, track.selector).toBeLessThan(track.width * 0.035)
  }
  expect(new Set(tracks.map((track) => track.cycle)).size).toBeGreaterThanOrEqual(5)
  const glints = await page
    .locator('.day-print .portrait-motion .living-eye')
    .evaluateAll((eyes) => eyes.map((eye) => getComputedStyle(eye, '::after').animationName))
  expect(glints).toEqual(['window-light', 'window-light'])
})

test('the eclipse brightens once and recedes without lighting the lunar disc', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  const start = new Date('2026-03-01T10:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
  await cover(page)
  const canvas = page.locator('canvas[data-atmosphere]')
  const brightness = () =>
    canvas.evaluate((surface: HTMLCanvasElement) => {
      const ctx = surface.getContext('2d')!
      const x = Math.round((surface.width * 191.6) / 390)
      const y = Math.round((surface.height * 218.3) / 844)
      const radius = (surface.width * 20.8) / 390
      const r = Math.ceil(1.43 * radius)
      const pixels = ctx.getImageData(x - r, y - r, 2 * r, 2 * r).data
      let ring = 0,
        center = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const distance = Math.hypot(((i / 4) % (2 * r)) - r, Math.floor(i / (8 * r)) - r) / radius
        if (distance < 0.86) center += pixels[i + 3]
        if (distance >= 1.04 && distance < 1.38) ring += pixels[i + 3]
      }
      return { ring, center }
    })
  await page.clock.runFor(64)
  const low = await brightness()
  await page.clock.runFor(3200)
  const high = await brightness()
  await page.clock.runFor(3500)
  const rest = await brightness()
  expect(low.center + high.center + rest.center).toBe(0)
  expect(low.ring).toBeGreaterThan(0)
  expect(high.ring).toBeGreaterThan(1.5 * Math.max(low.ring, rest.ring))
})

test('night crown bends independently of the adjacent moth wing', async ({page}) => {
  await page.setViewportSize({width:1100,height:720})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await cover(page)
  const crown = flower(page, false, true)
  const moth = page.locator('.paper > .players .wide-motion .joint.moth')
  await expect(moth).toBeVisible()
  expect(await moth.evaluate(node => getComputedStyle(node).clipPath)).toMatch(/^polygon/)
  const bounds = (await crown.boundingBox())!
  // The left wing lies inside the old ellipse, just beyond the petals.
  const x = bounds.x + bounds.width * (197-61)/166
  const y = bounds.y + bounds.height * 58/162
  await page.mouse.click(x,y)
  expect(await reactions(crown)).toBe(0)
  const bloom = await center(crown)
  await page.mouse.click(bloom.x,bloom.y)
  expect(await reactions(crown)).toBe(1)
  const isolated = await crown.evaluate((node, point) => {
    const paint = node.querySelector('i')!
    paint.style.pointerEvents = 'auto'
    const bend = paint.getAnimations().find(a => a.id === 'flower-touch')!
    bend.pause()
    return [0, 370, 960, 1500].every(time => {
      bend.currentTime = time
      return document.elementFromPoint(point.x,point.y) !== paint &&
        document.elementFromPoint(point.bloom.x,point.bloom.y) === paint
    })
  }, {x,y,bloom})
  expect(isolated).toBe(true)
})
