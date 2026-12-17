import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

type Atlas = 'gauge' | 'inlay' | 'enamel'

async function verifyAtlases(root: Locator, expected: Atlas[]) {
  await expect(root).toBeVisible()
  await root.evaluate(async (scope) => {
    await document.fonts.ready
    // Finite entrance and layout animations can still be active after a
    // locator is visible. Ambient loops must keep running.
    const entrances = scope
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          animation.playState === 'running' && animation.effect?.getComputedTiming().endTime !== Infinity,
      )
    await Promise.allSettled(entrances.map((animation) => animation.finished))
  })

  const inspect = () =>
    root.evaluate((scope) => {
      const tiles = []
      for (const element of [scope, ...scope.querySelectorAll('*')]) {
        const box = element.getBoundingClientRect()
        if (
          !box.width ||
          !box.height ||
          box.bottom <= 0 ||
          box.top >= innerHeight ||
          box.right <= 0 ||
          box.left >= innerWidth
        )
          continue
        for (const part of [null, '::before', '::after']) {
          const style = getComputedStyle(element, part)
          if (
            style.display === 'none' ||
            style.visibility !== 'visible' ||
            Number(style.opacity) === 0 ||
            (part && ['none', 'normal'].includes(style.content))
          )
            continue
          const match = style.backgroundImage.match(
            /url\(["']?([^)"']*\/art\/(gauge|inlay|enamel)\.webp)["']?\)/,
          )
          if (!match) continue
          const [, url, atlas] = match
          const label = element.id
            ? '#' + element.id
            : element.localName + '.' + [...element.classList].join('.')
          // A tile can have a separate gradient layer, whose size may be auto.
          // Count only layer separators outside color functions and URLs.
          let depth = 0
          let layer = 0
          for (const token of style.backgroundImage.slice(0, match.index)) {
            if (token === '(') depth++
            if (token === ')') depth--
            if (token === ',' && depth === 0) layer++
          }
          const sizesByLayer = style.backgroundSize.split(',')
          const size = sizesByLayer[layer % sizesByLayer.length].trim()
          const repeatByLayer = style.backgroundRepeat.split(',')
          const repeat = repeatByLayer[layer % repeatByLayer.length].trim()
          const sizes = size
            .split(/\s+/)
            .map((value) => (/^\d+(?:\.\d+)?%$/.test(value) ? parseFloat(value) : null))
          const width = parseFloat(style.width)
          const height = parseFloat(style.height)
          tiles.push({
            atlas,
            url,
            label: label + (part ?? ''),
            size,
            repeat,
            position: style.backgroundPosition,
            width,
            height,
            cropped:
              sizes.length === 2 &&
              sizes.every((value) => value !== null && value >= 100) &&
              sizes.some((value) => value !== null && value > 100),
            contained:
              width > 0 && height > 0 && width <= box.width * 1.5 + 2 && height <= box.height * 1.5 + 2,
          })
        }
      }
      return tiles
    })
  let tiles: Awaited<ReturnType<typeof inspect>> = []
  await expect
    .poll(
      async () => {
        tiles = await inspect()
        return {
          missing: expected.filter((atlas) => !tiles.some((tile) => tile.atlas === atlas)),
          invalid: tiles.filter(
            (tile) =>
              !tile.cropped ||
              !tile.contained ||
              /\bauto\b/.test(tile.size) ||
              !['no-repeat', 'no-repeat no-repeat'].includes(tile.repeat),
          ),
        }
      },
      { message: 'Visible atlas layers use bounded, non-repeating crops', timeout: 8000 },
    )
    .toEqual({ missing: [], invalid: [] })

  await root.evaluate(
    async (_scope, urls) => {
      await Promise.all(
        urls.map(async (url) => {
          const image = new Image()
          image.src = url
          await image.decode()
          if (image.naturalWidth !== 1024 || image.naturalHeight !== 1536) {
            throw new Error(`Unexpected atlas dimensions at ${url}`)
          }
        }),
      )
    },
    [...new Set(tiles.map((tile) => tile.url))],
  )
}

async function verifyControls(page: Page, controls: Locator) {
  expect(await controls.count()).toBeGreaterThan(0)
  for (const control of await controls.all()) {
    await expect(control).toBeVisible()
    await control.scrollIntoViewIfNeeded()
    await expect.poll(async () => viewportIssue(await control.boundingBox(), page.viewportSize())).toBeNull()
    const hasGoodInk = await control.evaluate((node) => {
      const color =
        getComputedStyle(node)
          .color.match(/[\d.]+/g)
          ?.slice(0, 3)
          .map(Number) ?? []
      const luminance = color
        .map((value) => {
          const x = value / 255
          return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        })
        .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
      return luminance >= 0.32
    })
    expect(hasGoodInk, `readable light ink for ${await control.innerText()}`).toBe(true)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
}

function viewportIssue(
  box: Awaited<ReturnType<Locator['boundingBox']>>,
  viewport: ReturnType<Page['viewportSize']>,
) {
  if (!box || !viewport) return 'Expected measurable control and viewport'
  if (
    box.x < -1 ||
    box.y < -1 ||
    box.x + box.width > viewport.width + 1 ||
    box.y + box.height > viewport.height + 1
  ) {
    return { box, viewport }
  }
  return null
}

test('loaded brass and enamel sprites use bounded crops in the menu, cast, editors, and duel', async ({
  page,
}) => {
  test.setTimeout(45_000)
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const home = page.getByRole('navigation', { name: 'Main menu' })
  const panel = page.locator('#panel')
  await verifyAtlases(home, ['enamel'])
  await verifyControls(page, home.locator('.menu-links button'))

  await page.locator('#settings').click()
  await expect(panel).toBeVisible()
  await verifyAtlases(panel, ['gauge', 'inlay', 'enamel'])
  await verifyControls(page, panel.locator('.switch, #next-track, #done'))
  await panel.locator('#done').click()

  await page.locator('#solo').click()
  await page.locator('#mode').click()
  await page.locator('#exhibition').click()
  const cast = page.locator('.casting')
  await expect(cast.locator('.animal')).toHaveCount(4)
  await verifyAtlases(cast, ['inlay', 'enamel'])
  await verifyControls(page, cast.locator('.animal strong, #edit-dice, #edit-items, #begin'))

  await cast.locator('#edit-dice').click()
  await expect(panel.getByRole('heading', { name: 'Your dice' })).toBeVisible()
  await verifyAtlases(panel, ['inlay', 'enamel'])
  await verifyControls(page, panel.locator('.palette button, #reset, #save'))
  await panel.locator('#save').click()
  await cast.locator('#edit-items').click()
  await expect(panel.getByRole('heading', { name: 'Your items' })).toBeVisible()
  await verifyAtlases(panel, ['inlay', 'enamel'])
  await verifyControls(page, panel.locator('[data-item], #save'))
  await panel.locator('#save').click()

  await page.setViewportSize({ width: 390, height: 844 })
  const castSky = cast.locator('#cast-sky')
  await castSky.click()
  await expect(castSky).toHaveAccessibleName('Switch to night')
  await expect(castSky).toBeEnabled()
  await verifyAtlases(cast, ['inlay', 'enamel'])
  await verifyControls(page, cast.locator('.animal strong, #begin'))
  await cast.locator('#begin').click()
  const board = page.locator('.board')
  await expect(board.locator('button.slot').first()).toBeEnabled({ timeout: 8000 })
  await verifyAtlases(board, ['inlay', 'enamel', 'gauge'])
  await verifyControls(page, board.locator('button.slot'))
})

test.describe('real brass transitions', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('the settings switch glides between two positions within its track', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.locator('#settings').click()
    const effects = page.getByRole('switch', { name: 'Sound effects' })
    const position = () =>
      effects.locator('i').evaluate((track) => {
        const style = getComputedStyle(track, '::after')
        const shift = style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m41
        return {
          x: parseFloat(style.left) + shift,
          width: parseFloat(style.width),
          track: track.getBoundingClientRect().width,
        }
      })
    await expect(effects).toHaveAttribute('aria-checked', 'true')
    const on = await position()
    expect(on.x).toBeGreaterThan(on.track / 2)
    expect(on.x + on.width).toBeLessThanOrEqual(on.track + 1)

    await effects.click()
    await expect(effects).toHaveAttribute('aria-checked', 'false')
    await expect
      .poll(async () => {
        const { x } = await position()
        return x > 3 && x < on.x - 1
      })
      .toBe(true)
    await expect.poll(async () => (await position()).x).toBeLessThanOrEqual(3)
    const off = await position()
    expect(off.x).toBeGreaterThanOrEqual(0)
    expect(off.x + off.width).toBeLessThan(off.track / 2 + 1)

    await effects.click()
    await expect(effects).toHaveAttribute('aria-checked', 'true')
    await expect.poll(async () => (await position()).x).toBeCloseTo(on.x, 0)
  })

  test('each title theme settles with a single exposed cover and toggle face', async ({ page }) => {
    test.setTimeout(25_000)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const toggle = page.locator('#eclipse')
    const layers = page.locator('.cover.paired .paper picture')
    await expect(layers).toHaveCount(2)
    const night = layers.first()
    const day = layers.last()
    const veil = page.locator('.paper .sunrise')
    const nightActors = page.locator('.paper > .players')
    const dayActors = page.locator('.day-print > .players')
    await layers.locator('img').evaluateAll(async (images) => {
      await Promise.all(images.map((image) => (image as HTMLImageElement).decode()))
    })
    const nightBounds = await night.boundingBox()
    const dayBounds = await day.boundingBox()
    if (!nightBounds || !dayBounds) throw new Error('Expected both cover layers')
    for (const axis of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(nightBounds[axis] - dayBounds[axis])).toBeLessThan(2)
    }
    const dayImageIsOpaque = await day.locator('img').evaluate((image) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 9
      const context = canvas.getContext('2d')!
      context.drawImage(image as HTMLImageElement, 0, 0, 9, 9)
      const rgba = context.getImageData(0, 0, 9, 9).data
      return rgba.every((value, index) => index % 4 !== 3 || value === 255)
    })
    expect(dayImageIsOpaque).toBe(true)

    for (const [index, isDay] of [false, true, false].entries()) {
      await expect(toggle).toHaveAccessibleName(isDay ? 'Switch to night' : 'Switch to day')
      await expect(toggle).toBeEnabled({ timeout: 8000 })
      await expect(day).toHaveCSS('mix-blend-mode', 'normal')
      await expect(nightActors).toHaveCSS('visibility', isDay ? 'hidden' : 'visible')
      await expect(dayActors).toHaveCSS('visibility', isDay ? 'visible' : 'hidden')
      const clip = await veil.boundingBox()
      const exposed = await day.boundingBox()
      if (!clip || !exposed) throw new Error('Expected measurable title clip and cover')
      // The glass now stays registered throughout the dissolve. Opacity,
      // not a translated mask, determines which artwork reaches the screen.
      await expect(veil).toHaveCSS('opacity', isDay ? '1' : '0')
      await expect(veil).toHaveCSS('transform', 'none')
      expect(Math.abs(clip.y)).toBeLessThanOrEqual(1)
      expect(clip.y + clip.height).toBeGreaterThanOrEqual(843)
      expect(Math.abs(exposed.y)).toBeLessThanOrEqual(1)
      expect(exposed.y + exposed.height).toBeGreaterThanOrEqual(843)
      expect(exposed.x).toBeLessThanOrEqual(1)
      expect(exposed.x + exposed.width).toBeGreaterThanOrEqual(389)
      await expect
        .poll(() =>
          toggle.evaluate((node) =>
            ['::before', '::after'].map((pseudo) => Number(getComputedStyle(node, pseudo).opacity)),
          ),
        )
        .toEqual(isDay ? [0, 1] : [1, 0])
      if (index < 2) {
        await toggle.click()
        await expect
          .poll(() =>
            veil.evaluate((node) => {
              const opacity = Number(getComputedStyle(node).opacity)
              return opacity > 0.04 && opacity < 0.96 && Math.abs(node.getBoundingClientRect().top) < 1
            }),
          )
          .toBe(true)
      }
    }
  })
})
