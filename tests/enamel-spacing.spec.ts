import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

const targets = ['#solo', '#duel', '#learn', '#animal', '#opponent', '#begin', '#edit-dice']
const caption = targets.join(', ')
const shadowSelectors = [...targets, ...targets.map((target) => target + ' span')].join(', ')
const viewports = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1366, height: 850 },
]
const duelists = ['Renard', 'Corbeau', 'Lièvre', 'Blaireau']

test.skip(({ browserName }) => browserName !== 'firefox', 'This checks the primary Firefox rendering.')
test.use({
  reducedMotion: 'reduce',
  launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
})

async function inkSpacing(page: Page, button: Locator) {
  await button.scrollIntoViewIfNeeded()
  await expect(button).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))

  const plate = await button.evaluate((node) => {
    const rect = node.getBoundingClientRect()
    const art = getComputedStyle(node, '::before')
    const atlas = art.backgroundImage.match(/url\("(.*)"\)/)?.[1]
    if (!atlas) throw new Error('The control has no painted border.')
    const x = Math.floor(rect.left)
    const y = Math.floor(rect.top)
    const clip = { x, y, width: Math.ceil(rect.right) - x, height: Math.ceil(rect.bottom) - y }
    const scale = Number.parseFloat(art.scale) || 1
    const width = Number.parseFloat(art.width)
    const height = Number.parseFloat(art.height)
    return {
      clip,
      atlas,
      width: width * scale,
      height: height * scale,
      left: rect.left + Number.parseFloat(art.left) + (width * (1 - scale)) / 2,
      top: rect.top + Number.parseFloat(art.top) + (height * (1 - scale)) / 2,
      sx: Number.parseFloat(art.getPropertyValue('--x') || art.getPropertyValue('--ix')),
      sy: Number.parseFloat(art.getPropertyValue('--y') || art.getPropertyValue('--iy')),
      sw: Number.parseFloat(art.getPropertyValue('--w') || art.getPropertyValue('--iw')),
      sh: Number.parseFloat(art.getPropertyValue('--h') || art.getPropertyValue('--ih')),
    }
  })
  // Render exactly the same control twice, removing only the caption fill on
  // the second pass. This measures a descender or acute accent just as painted,
  // regardless of the font box, line height or generated border artwork.
  const options = { clip: plate.clip, animations: 'disabled', scale: 'css' } as const
  const bareShadow = ` :is(${shadowSelectors}) { text-shadow:none !important }`
  const letters = await page.screenshot({ ...options, style: bareShadow })
  const background = await page.screenshot({
    ...options,
    style: bareShadow + ` :is(${caption}) { -webkit-text-fill-color:transparent !important }`,
  })
  return page.evaluate(
    async ({ plate: p, letters, background }) => {
      async function pixels(src: string) {
        const image = new Image()
        image.src = src
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(image, 0, 0)
        return ctx.getImageData(0, 0, canvas.width, canvas.height)
      }
      const surface = window as Window & { enamelSpacingAtlases?: Map<string, Promise<ImageData>> }
      const atlases = (surface.enamelSpacingAtlases ??= new Map())
      let source = atlases.get(p.atlas)
      if (!source) {
        source = pixels(p.atlas)
        atlases.set(p.atlas, source)
      }
      const [ink, blank, atlas] = await Promise.all([pixels(letters), pixels(background), source])
      const topGaps: number[] = []
      const bottomGaps: number[] = []
      const offsets: number[] = []
      let inkPixels = 0
      let inkColumns = 0

      // Sample inward-facing brass at each column containing ink. Starting in
      // the enamel avoids mistaking the atlas surround for the actual border.
      function brass(x: number, y: number) {
        let count = 0
        for (let dx = -1; dx <= 1; dx++) {
          const offset = (y * atlas.width + x + dx) * 4
          const [red, green, blue, alpha] = atlas.data.subarray(offset, offset + 4)
          if (alpha >= 180 && red > 115 && green > 80 && red - green > 10 && green - blue > 13) count++
        }
        return count >= 2
      }

      for (let x = 0; x < ink.width; x++) {
        let first = -1
        let last = -1
        for (let y = 0; y < ink.height; y++) {
          const offset = (y * ink.width + x) * 4
          const change = Math.max(
            ...[0, 1, 2].map((channel) =>
              Math.abs(ink.data[offset + channel] - blank.data[offset + channel]),
            ),
          )
          if (change < 55) continue
          if (first < 0) first = y
          last = y
          inkPixels++
        }
        if (first === -1) continue
        inkColumns++
        const sourceX = Math.floor(p.sx + ((p.clip.x + x + 0.5 - p.left) / p.width) * p.sw)
        const mid = Math.floor(p.sy + p.sh / 2)
        let top = mid
        let bottom = mid
        while (top > p.sy && !(brass(sourceX, top) && brass(sourceX, top - 1))) top--
        while (bottom < p.sy + p.sh - 1 && !(brass(sourceX, bottom) && brass(sourceX, bottom + 1))) bottom++
        if (top === p.sy || bottom === p.sy + p.sh - 1) continue
        const innerTop = p.top + ((top + 1 - p.sy) * p.height) / p.sh
        const innerBottom = p.top + ((bottom - p.sy) * p.height) / p.sh
        topGaps.push(p.clip.y + first - innerTop)
        bottomGaps.push(innerBottom - (p.clip.y + last + 1))
        offsets.push(p.clip.y + (first + last + 1) / 2 - (innerTop + innerBottom) / 2)
      }
      const rounded = (value: number) => Math.round(value * 10) / 10
      offsets.sort((a, b) => a - b)
      return {
        inkPixels,
        inkColumns,
        columns: offsets.length,
        top: rounded(Math.min(...topGaps)),
        bottom: rounded(Math.min(...bottomGaps)),
        center: rounded(offsets[Math.floor(offsets.length / 2)]),
      }
    },
    {
      plate,
      letters: 'data:image/png;base64,' + letters.toString('base64'),
      background: 'data:image/png;base64,' + background.toString('base64'),
    },
  )
}

async function verifyInk(page: Page, button: Locator, label: string) {
  const spacing = await inkSpacing(page, button)
  const message = `${label} | ${JSON.stringify(spacing)}`
  expect(spacing.inkPixels, message).toBeGreaterThan(45)
  expect(spacing.columns, message).toBeGreaterThan(14)
  expect(spacing.columns / spacing.inkColumns, message).toBeGreaterThanOrEqual(0.9)
  expect.soft(spacing.top, message).toBeGreaterThanOrEqual(2)
  expect.soft(spacing.bottom, message).toBeGreaterThanOrEqual(2)
  expect.soft(spacing.center, message).toBeGreaterThanOrEqual(-1.5)
  expect.soft(spacing.center, message).toBeLessThanOrEqual(4)
  return { label, ...spacing }
}

for (const viewport of viewports)
  for (const phase of ['night', 'day'] as const) {
    test(`caption ink clears the ${phase} enamel at ${viewport.width}×${viewport.height}`, async ({
      page,
    }) => {
      test.setTimeout(60_000)
      const readings: Awaited<ReturnType<typeof verifyInk>>[] = []
      const measure = async (control: Locator, label: string) => {
        readings.push(await verifyInk(page, control, label))
      }
      await page.setViewportSize(viewport)
      await page.goto('/')
      if (phase === 'day') {
        await page.locator('#eclipse').click()
        await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
      }
      await page.mouse.move(0, 0)
      for (const selector of targets.slice(0, 3)) {
        const button = page.locator(selector)
        await measure(button, (await button.innerText()).trim())
      }

      await page.locator('#solo').click()
      await page.locator('#mode').click()
      await page.locator('#exhibition').click()
      await expect(page.locator('.casting')).toBeVisible()
      const roles = page.locator('.roles')
      const you = roles.locator('#animal')
      const cpu = roles.locator('#opponent')
      const card = (name: string) =>
        page.locator('.cast .animal').filter({ has: page.locator('strong', { hasText: name }) })
      for (const [index, player] of duelists.entries()) {
        const rival = duelists[(index + 1) % duelists.length]
        await cpu.click()
        await card(rival).click()
        await you.click()
        await card(player).click()
        await expect(you).toHaveText('You ' + player)
        await expect(cpu).toHaveText('CPU ' + rival)
        await page.mouse.move(0, 0)
        await measure(you, 'You ' + player + ' selected')
        await measure(cpu, 'CPU ' + rival)
        await cpu.click()
        await page.mouse.move(0, 0)
        await measure(you, 'You ' + player)
        await measure(cpu, 'CPU ' + rival + ' selected')
      }
      await measure(page.locator('#begin'), 'Begin duel')
      await measure(page.locator('#edit-dice'), 'Dice')
      await test
        .info()
        .attach('caption-ink', { body: JSON.stringify(readings), contentType: 'application/json' })
    })
  }
