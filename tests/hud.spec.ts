import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const six = () => 0.99

function crowdedHud(slotCount: 9 | 10 | 11) {
  const state = createGame([defaultTray, defaultTray], six, [
    ['charm', 'potion'],
    ['void', 'feather'],
  ])
  const grants = (['grant-generic', 'grant-random', 'grant-counter'] as const).slice(
    0,
    slotCount - defaultTray.length,
  )
  for (const [segment, reward] of grants.entries()) {
    const index = state.gems.findIndex((gem) => gem.reward === reward)
    ;[state.gems[segment], state.gems[index]] = [state.gems[index], state.gems[segment]]
    act(state, 0, { type: 'throw', slot: segment }, six)
    advance(state, 10_000, six)
  }
  advance(state, 2400, six)
  // Seed the fullest representable tray to exercise every physical recess.
  state.spent[0] = []
  state.hp = [86, 34]
  act(state, 0, { type: 'use', slot: 0 }, six)
  for (const slot of [0, 1, 2]) act(state, 1, { type: 'throw', slot }, six)
  advance(state, 500, six)
  act(state, 1, { type: 'throw', slot: 3 }, six)
  return JSON.stringify({ state, cast: [0, 3], level: 'easy' })
}

async function startHud(page: Page, slotCount: 9 | 10 | 11) {
  const saved = crowdedHud(slotCount)
  expect(parseSoloSnapshot(saved, 4)).toBeTruthy()
  await page.addInitScript(({ key, saved }) => localStorage.setItem(key, saved), { key: soloSaveKey, saved })
  await page.goto('/')
  await page.locator('#solo').click()
  // Let the real clock finish the font prelude and open the resume dialog.
  // Freeze only the duel so all browsers measure the same crowded layout.
  const resume = page.locator('#continue')
  await expect(resume).toBeVisible()
  const epoch = new Date('2026-01-01T00:00:00Z')
  const paint = await page.evaluateHandle(() => {
    const raf = window.requestAnimationFrame.bind(window)
    return () => new Promise<void>(resolve => raf(() => raf(() => resolve())))
  })
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await resume.press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(120)
  let countdownRemaining = 2980
  if (page.viewportSize()?.width === 390) {
    // Board markup can arrive before the first countdown RAF on Firefox.
    await expect.poll(async () => {
      await page.clock.fastForward(25)
      return page.locator('.chronometer > b').textContent()
    }).toBe('3')
    await page.evaluate(async () => { await document.fonts.ready })
    for (const digit of [3, 2, 1]) {
      // Advancing the simulated clock changes text before the compositor paints it.
      await paint.evaluate(frame => frame())
      await expectCountdownInk(page, digit)
      if (digit > 1) {
        await page.clock.fastForward(1000)
        countdownRemaining -= 1000
      }
    }
  }
  await page.clock.fastForward(countdownRemaining)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
  return paint
}

async function expectTimerLift(timer: Locator) {
  const numeral = timer.locator('b')
  await expect(numeral).toBeVisible()
  const lift = await timer.evaluate((node) => {
    const dial = node.querySelector('svg')!.getBoundingClientRect()
    const number = node.querySelector('b')!.getBoundingClientRect()
    return dial.top + dial.height / 2 - (number.top + number.height / 2)
  })
  expect(lift).toBeGreaterThanOrEqual(1)
  expect(lift).toBeLessThanOrEqual(3.2)
}

async function inside(nodes: Locator, boundary: string) {
  await expect
    .poll(() =>
      nodes.evaluateAll(
        (elements, boundary) =>
          elements.flatMap((element) => {
            const label = element.id || element.getAttribute('aria-label') || element.textContent?.trim()
            const problem = (detail: string) => [`${label}: ${detail}`]
            const outer = element.parentElement?.closest(boundary)?.getBoundingClientRect()
            const rect = element.getBoundingClientRect()
            if (!rect.width || !rect.height) return problem('hidden')
            if (
              !outer ||
              rect.left < outer.left - 1 ||
              rect.top < outer.top - 1 ||
              rect.right > outer.right + 1 ||
              rect.bottom > outer.bottom + 1
            )
              return problem('outside its area')
            const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
            const range = document.createRange()
            while (walker.nextNode()) {
              if (!walker.currentNode.textContent?.trim()) continue
              // Clipped tray labels are measured within their own swipeable buttons.
              if (element.matches('.hand') && walker.currentNode.parentElement?.closest('.tray')) continue
              range.selectNodeContents(walker.currentNode)
              if (
                [...range.getClientRects()].some(
                  (text) => text.left < rect.left - 2 || text.right > rect.right + 2,
                )
              ) {
                return problem('caption overflows')
              }
            }
            return []
          }),
        boundary,
      ),
    )
    .toEqual([])
}

async function scorePlateInk(panels: Locator) {
  const readings = await panels.evaluateAll(async (plates) => {
    await document.fonts.ready
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    function ink(node: HTMLElement) {
      const css = getComputedStyle(node)
      ctx.font = `${css.fontStyle} ${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
      const metrics = ctx.measureText(node.textContent ?? '')
      // An empty inline block with zero height ends at the actual CSS baseline.
      const probe = document.createElement('i')
      probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline;padding:0;margin:0'
      node.append(probe)
      const baseline = probe.getBoundingClientRect().bottom
      probe.remove()
      return {
        top: baseline - metrics.actualBoundingBoxAscent,
        bottom: baseline + metrics.actualBoundingBoxDescent,
      }
    }

    return plates.map((panel) => {
      const metal = getComputedStyle(panel, '::before')
      const box = panel.getBoundingClientRect()
      const origin = box.top + Number.parseFloat(metal.top)
      const height = Number.parseFloat(metal.height)
      const start = Number.parseFloat(metal.getPropertyValue('--gy1'))
      const crop = Number.parseFloat(metal.getPropertyValue('--gh'))
      // Atlas rows along the straight, center section of both score panels.
      // Keep ink clear of the lower edge of the top lip and the upper edge below.
      const upper = origin + ((594 - start) * height) / crop
      const lower = origin + ((706 - start) * height) / crop
      const name = panel.querySelector<HTMLElement>('small')!
      const time = panel.querySelector<HTMLElement>('span')!
      const title = ink(name)
      const seconds = ink(time)
      return {
        label: name.textContent,
        upperGap: title.top - upper,
        lowerGap: lower - seconds.bottom,
        lineGap: seconds.top - title.bottom,
        nameTop: title.top - upper,
        secondsBottom: lower - seconds.bottom,
      }
    })
  })

  expect(readings).toHaveLength(2)
  for (const result of readings) {
    const message = JSON.stringify(result)
    expect.soft(result.upperGap, message).toBeGreaterThanOrEqual(2.5)
    expect.soft(result.lowerGap, message).toBeGreaterThanOrEqual(2.5)
    expect.soft(result.lineGap, message).toBeGreaterThanOrEqual(1)
  }
}

async function expectScoreNumeralInk(page: Page, palette: string) {
  const numerals = page.locator('.total > b')
  const openings = await numerals.evaluateAll((nodes) => nodes.map((node) => {
    const text = node.getBoundingClientRect()
    const panel = node.parentElement!
    const box = panel.getBoundingClientRect()
    const metal = getComputedStyle(panel, '::before')
    const height = Number.parseFloat(metal.height)
    const origin = box.top + Number.parseFloat(metal.top)
    const crop = Number.parseFloat(metal.getPropertyValue('--gh'))
    const first = Number.parseFloat(metal.getPropertyValue('--gy1'))
    return {
      label: node.textContent,
      left: Math.floor(text.left),
      right: Math.ceil(text.right),
      top: origin + ((594 - first) * height) / crop,
      bottom: origin + ((706 - first) * height) / crop,
    }
  }))
  const ink = await subtractInk(page, '.board .total > b', openings, `score-${palette}`)
  for (const digit of ink) {
    const message = JSON.stringify(digit)
    expect(digit.rows, message).toBeGreaterThan(10)
    expect(Math.abs(digit.above - digit.below), message).toBeLessThan(3.5)
  }
}

async function expectCountdownInk(page: Page, digit: number) {
  const numeral = '.chronometer > b'
  await expect(page.locator(numeral)).toHaveText(String(digit))
  const opening = await page.locator('.chronometer svg').evaluate((node, digit) => {
    const { left, right, top, bottom } = node.getBoundingClientRect()
    return { label: String(digit), left: Math.ceil(left), right: Math.floor(right), top, bottom }
  }, digit)
  const [ink] = await subtractInk(page, numeral, [opening], `count-${digit}`)
  const center = (ink.above - ink.below) / 2
  if (process.env.HUD_INK) console.log(test.info().project.name, 'countdown numeral', digit, 'offset', center)
  expect(ink.rows, JSON.stringify(ink)).toBeGreaterThan(15)
  expect.soft(Math.abs(center), JSON.stringify(ink)).toBeLessThan(3.75)
}

async function subtractInk(
  page: Page,
  selector: string,
  openings: { label: string | null; left: number; right: number; top: number; bottom: number }[],
  capture: string,
) {
  const picture = await page.screenshot({
    scale: 'css',
    path: process.env.HUD_INK ? test.info().outputPath(capture + '.png') : undefined,
  })
  // Subtract the brass and the dial from an otherwise identical capture.
  // Canvas measureText cannot reproduce CSS's Cormorant lining figures.
  const hidden = await page.evaluateHandle((selector) => {
    const sheet = document.createElement('style')
    sheet.textContent = selector + ' { visibility: hidden !important }'
    document.head.append(sheet)
    return sheet
  }, selector)
  const countdown = capture.startsWith('count-')
  let withoutInk = picture
  try {
    await expect(page.locator(selector).first()).toHaveCSS('visibility', 'hidden')
    if (countdown) await page.clock.fastForward(45)
    await expect.poll(async () => {
      withoutInk = await page.screenshot({
        scale: 'css',
        timeout: 3000,
        path: process.env.HUD_INK && countdown ? test.info().outputPath(capture + '-bare.png') : undefined,
      })
      return !withoutInk.equals(picture)
    }).toBe(true)
  } finally {
    await hidden.evaluate((node) => node.remove())
    await hidden.dispose()
  }
  return page.evaluate(async ({ picture, withoutInk, openings }) => {
    async function pixels(encoded: string) {
      const picture = new Image()
      picture.src = 'data:image/png;base64,' + encoded
      await picture.decode()
      const canvas = document.createElement('canvas')
      canvas.width = picture.width
      canvas.height = picture.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(picture, 0, 0)
      return ctx.getImageData(0, 0, canvas.width, canvas.height)
    }
    const [painted, brass] = await Promise.all([pixels(picture), pixels(withoutInk)])
    return openings.map(({ label, left, right, top, bottom }) => {
      const rows = []
      for (let y = Math.floor(top) - 2; y < Math.ceil(bottom) + 2; y++) {
        for (let x = left; x < right; x++) {
          const pixel = (y * painted.width + x) * 4
          if (painted.data[pixel + 1] > 150 && painted.data[pixel + 1] - brass.data[pixel + 1] > 55) {
            rows.push(y)
            break
          }
        }
      }
      return { label, rows: rows.length, above: rows[0] - top, below: bottom - (rows.at(-1)! + 1) }
    })
  }, { picture: picture.toString('base64'), withoutInk: withoutInk.toString('base64'), openings })
}

async function separated(nodes: Locator, axis: 'x' | 'y') {
  await expect
    .poll(() =>
      nodes.evaluateAll((elements, axis) => {
        const rects = elements.map((element) => element.getBoundingClientRect())
        return rects
          .slice(1)
          .some((rect, index) =>
            axis === 'x' ? rect.left < rects[index].right - 1 : rect.top < rects[index].bottom - 1,
          )
      }, axis),
    )
    .toBe(false)
}

for (const [width, height, slotCount] of [
  [320, 568, 9],
  [320, 568, 10],
  [320, 568, 11],
  [375, 667, 11],
  [390, 844, 11],
  [667, 375, 11],
  [844, 390, 11],
  [1280, 720, 11],
] as const) {
  test.describe(`combat HUD at ${width}×${height} with ${slotCount} dice`, () => {
    const viewport = { width, height }
    test.use({ viewport, reducedMotion: 'reduce' })

    test('retains the carries and full controls in both palettes', async ({ page }) => {
      if (width === 390) test.setTimeout(60_000)
      const paint = await startHud(page, slotCount)
      const board = page.locator('.board')
      const table = board.locator('.table')
      const header = board.locator('.gem-heading')
      const slots = board.locator('.tray button')
      const items = board.locator('#items')
      const lineup = board.locator('#lineup')
      const rail = board.locator('.rail')
      const pause = rail.getByRole('button', { name: 'Pause duel' })
      const menu = rail.getByRole('button', { name: 'Menu' })
      await expect(slots).toHaveCount(slotCount)
      await expect(lineup.locator('.queued')).toHaveCount(4)
      await expect(board.locator('.opponent-kit .carry .token')).toHaveCount(2)
      await expect(items.locator('[data-item=charm] small')).toHaveText('3 left')
      await expect(items.getByRole('button')).toHaveCount(2)
      await expect(items.getByRole('button', { name: 'Charm' })).toBeDisabled()
      await expect(items.getByRole('button', { name: 'Potion' })).toBeEnabled()
      await expect(items.locator('small')).toHaveText(['3 left','Tap +14 HP'])

      for (const palette of ['night', 'day']) {
        await expect(board).toHaveAttribute('data-light', palette)
        await expect(pause).toHaveAttribute('aria-pressed', 'false')
        await expect(menu).toHaveAttribute('aria-haspopup', 'dialog')
        await inside(rail.locator('button, #clock'), '.rail')
        await separated(rail.locator('button, #clock'), 'x')
        await expectTimerLift(board.locator('.dial'))
        if (width === 390) {
          await board.locator('.total > b').evaluateAll(([first, second]) => {
            first.textContent = '0'
            second.textContent = '4'
          })
          await paint.evaluate(frame => frame())
          await expectScoreNumeralInk(page, palette)
        }
        await board.locator('.total > b').evaluateAll(([first, second]) => {
          first.textContent = '48'
          second.textContent = '12'
        })
        await scorePlateInk(table.locator('.total'))
        await inside(
          table.locator('.fighter .caption, .fighter > b, .hp, .total small, .total span, .total b'),
          '.table',
        )
        await inside(header.locator('#gem-label'), '.jewels')
        await separated(header.locator('#gem-label, #lineup'), 'x')
        await separated(board.locator('.gem-heading, #timeline, .reward-place'), 'y')
        if (width > height) await inside(slots, '.hand')
        await inside(slots.locator('small'), '.slot')
        await inside(board.locator('#sort-hand'), '.hand')
        for (const index of [slotCount - 1, 0]) {
          const slot = slots.nth(index)
          await slot.scrollIntoViewIfNeeded()
          await expect.poll(() => slot.evaluate(node => {
            const rect = node.getBoundingClientRect()
            return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
          })).toBe(true)
        }
        await inside(lineup.locator('.queued'), '#lineup')
        await inside(items.locator('button, small, strong'), '.hand')
        if (process.env.HUD_ITEMS && width === 390) await page.screenshot({path:`.cache/items-${palette}.png`})
        await inside(board.locator('.hand'), '.table')
        await separated(board.locator('.zone, .hand'), 'y')
        if (palette === 'night') await board.locator('#light').press('Enter')
      }

      if (width === 390) {
        await pause.press('Enter')
        const resume = rail.getByRole('button', { name: 'Continue duel' })
        await expect(resume).toHaveAttribute('aria-pressed', 'true')
        await expect(resume).toHaveCSS('width', '44px')
        expect(await resume.evaluate((node) => getComputedStyle(node, '::after').clipPath)).toMatch(/^polygon/)
        await expect(page.locator('#panel')).toBeHidden()
        if (process.env.HUD_INK) await page.screenshot({ path: test.info().outputPath('resume-face.png') })
        await resume.press('Enter')
        await expect(pause).toHaveAttribute('aria-pressed', 'false')
        await menu.press('Enter')
        await expect(page.locator('#panel #heading')).toHaveText('Duel paused')
      }
    })
  })
}
