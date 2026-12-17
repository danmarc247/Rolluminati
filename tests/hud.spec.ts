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
  advance(state, 1400, six)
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
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await resume.press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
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
      const total = panel.querySelector<HTMLElement>('b')!
      const title = ink(name)
      const seconds = ink(time)
      const digits = ink(total)
      return {
        label: name.textContent,
        upperGap: Math.min(title.top, digits.top) - upper,
        lowerGap: lower - Math.max(seconds.bottom, digits.bottom),
        lineGap: seconds.top - title.bottom,
        nameTop: title.top - upper,
        secondsBottom: lower - seconds.bottom,
        digitsBottom: lower - digits.bottom,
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
      await startHud(page, slotCount)
      const board = page.locator('.board')
      const table = board.locator('.table')
      const header = board.locator('.gem-heading')
      const slots = board.locator('.tray button')
      const items = board.locator('#items')
      const lineup = board.locator('#lineup')
      await expect(slots).toHaveCount(slotCount)
      await expect(lineup.locator('.queued')).toHaveCount(4)
      await expect(header.getByRole('img')).toHaveCount(4)
      await expect(header.getByRole('img', { name: /charm · 3 charges/i })).toBeVisible()
      await expect(items.getByRole('button')).toHaveCount(2)
      await expect(items.getByRole('button', { name: 'Charm' })).toBeDisabled()
      await expect(items.getByRole('button', { name: 'Potion' })).toBeEnabled()
      await expect(items.locator('small')).toHaveText('Charm · 3')

      for (const palette of ['night', 'day']) {
        await expect(board).toHaveAttribute('data-light', palette)
        // Keep both two-digit score labels present while the full unspent tray is displayed.
        await board.locator('.total b').evaluateAll((nodes) => {
          nodes[0].textContent = '48'
          nodes[1].textContent = '12'
        })
        await inside(
          table.locator('.fighter .caption, .fighter > b, .hp, .total small, .total span, .total b'),
          '.table',
        )
        await scorePlateInk(table.locator('.total'))
        await inside(header.locator('.carry span, #gem-label'), '.jewels')
        await separated(header.locator('.carry.mine, #gem-label, .carry.theirs'), 'x')
        await separated(board.locator('.gem-heading, #timeline, .reward-place'), 'y')
        await inside(slots, '.hand')
        await expect
          .poll(() =>
            slots.evaluateAll((nodes) =>
              nodes.every((node) => {
                const rect = node.getBoundingClientRect()
                return node.contains(
                  document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2),
                )
              }),
            ),
          )
          .toBe(true)
        await inside(lineup.locator('.queued'), '#lineup')
        await inside(items.locator('button, small'), '.hand')
        await inside(board.locator('.hand'), '.table')
        await separated(board.locator('.zone, .hand'), 'y')
        if (palette === 'night') await board.locator('#light').press('Enter')
      }
    })
  })
}
