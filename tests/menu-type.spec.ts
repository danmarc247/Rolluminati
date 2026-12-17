import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { createGame } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const dialog = '#panel[open]'
const actions = 'button.action, button.text-btn'
const prefs = {
  tray: defaultTray,
  difficulty: 'easy',
  animal: 0,
  opponent: 3,
  music: false,
  ambience: false,
  effects: false,
  reduce: true,
  cover: 'nocturne',
  field: 'eclipse',
  wins: 0,
  losses: 0,
  inventory: [],
}

async function labels(page: Page, scope: string, selector: string, view: string) {
  const panel = page.locator(scope)
  await expect(panel).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const result = await panel.evaluate((root, selector) => {
    const metrics = []
    const frame = root.getBoundingClientRect()
    for (const control of root.querySelectorAll<HTMLElement>(selector)) {
      const area = control.getBoundingClientRect()
      if (area.width < 1 || area.height < 1 || getComputedStyle(control).visibility !== 'visible') continue
      const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT)
      const fragments: DOMRect[] = []
      const caption = []
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.textContent ?? ''
        if (
          !value.trim() ||
          node.parentElement?.closest('svg,[aria-hidden="true"], .animal small, .atelier-portrait small')
        )
          continue
        const range = new Range()
        const lead = value.length - value.trimStart().length
        range.setStart(node, lead)
        range.setEnd(node, value.trimEnd().length)
        fragments.push(...Array.from(range.getClientRects()).filter((rect) => rect.width > 0.1))
        caption.push(value.trim())
      }
      if (!fragments.length) continue
      const centers = fragments.map((rect) => (rect.top + rect.bottom) / 2)
      const spill = Math.max(
        ...fragments.map((rect) =>
          Math.max(
            area.left - rect.left,
            rect.right - area.right,
            area.top - rect.top,
            rect.bottom - area.bottom,
          ),
        ),
      )
      const crop = Math.max(
        ...fragments.map((rect) => Math.max(frame.left - rect.left, rect.right - frame.right)),
      )
      metrics.push({
        text: caption.join(' '),
        spread: Math.max(...centers) - Math.min(...centers),
        spill,
        crop,
      })
    }
    return metrics
  }, selector)
  expect(result.length, view).toBeGreaterThan(0)
  for (const { text, spread, spill, crop } of result) {
    expect.soft(spread, `${view}: ${text} wraps`).toBeLessThan(9)
    // Range boxes include font ascender/descender metrics, so ignore
    // subpixel overhang while catching labels larger than their control.
    expect.soft(spill, `${view}: ${text} exceeds its control`).toBeLessThanOrEqual(1.5)
    expect.soft(crop, `${view}: ${text} exceeds the menu frame`).toBeLessThanOrEqual(1)
  }
}

const press = (page: Page, selector: string) => page.locator(selector).press('Enter')
async function sky(page: Page, day: boolean) {
  const toggle = page.locator('#eclipse')
  if ((await toggle.getAttribute('aria-label')) !== (day ? 'Switch to night' : 'Switch to day')) {
    await toggle.press('Enter')
    await expect(toggle).toHaveAccessibleName(day ? 'Switch to night' : 'Switch to day')
  }
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
]) {
  test(`menu labels fit their controls in both themes at ${viewport.width}px`, async ({ page }) => {
    test.setTimeout(60_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(viewport)
    await page.addInitScript((prefs) => localStorage.setItem('rolluminati.1', JSON.stringify(prefs)), prefs)
    await page.goto('/')

    for (const day of [false, true]) {
      const theme = day ? 'day' : 'night'
      await sky(page, day)
      await labels(page, '.cover', '.menu-links button', `${theme} home`)
      await press(page, '#settings')
      await labels(page, dialog, `${actions}, button.switch, #gallery`, `${theme} settings`)
      await press(page, '#credits')
      await labels(page, dialog, `${actions}, a[href="/credits.txt"]`, `${theme} credits`)
      await press(page, '#return')
      await press(page, '#done')

      await press(page, '#learn')
      await press(page, '#panel button[data-slot="0"]')
      await press(page, '#tutorial-next')
      await labels(page, dialog, actions, `${theme} tutorial counter`)
      await page.locator('#tutorial-fire').hover()
      const surface = await page.locator('#tutorial-fire').evaluate(node => {
        const style = getComputedStyle(node)
        return [style.backgroundImage, style.backgroundColor, style.boxShadow]
      })
      expect(surface).toEqual(['none','rgba(0, 0, 0, 0)','none'])
      await press(page, '#tutorial-fire')
      await labels(page, dialog, actions, `${theme} tutorial chain`)
      await press(page, '#tutorial-fire')
      await press(page, '#tutorial-next')
      await labels(page, dialog, actions, `${theme} tutorial decision`)
      await press(page, '#tutorial-wait')
      await press(page, '#tutorial-next')
      await labels(page, dialog, actions, `${theme} tutorial clock`)
      await press(page, '#close')

      await press(page, '#duel')
      await labels(page, dialog, `${actions}, .room-players button, #edit-items`, `${theme} private duel`)
      await press(page, '#close')

      await press(page, '#solo')
      await labels(page, '.casting', '#begin, #edit-items, #mode, [data-level], .animal', `${theme} cast`)
      await press(page, '.casting #edit-dice')
      await labels(page, dialog, `${actions}, .palette button`, `${theme} tray editor`)
      await press(page, '#close')
      await press(page, '#back-home')

      await press(page, '#art')
      await labels(
        page,
        '.atelier',
        '.atelier-back, .atelier-roll, .atelier-select-cover, .atelier-portrait, .atelier-finishes button',
        `${theme} gallery`,
      )
      await press(page, '.atelier-back')
    }

    const state = createGame([defaultTray, defaultTray], () => 0.99)
    const serialized = JSON.stringify({ state, cast: [0, 3], level: 'easy' })
    await page.evaluate(({ key, serialized }) => localStorage.setItem(key, serialized), {
      key: soloSaveKey,
      serialized,
    })
    await page.reload()
    for (const day of [false, true]) {
      const theme = day ? 'day' : 'night'
      await sky(page, day)
      await expect(page.locator('#solo')).toHaveText('Resume duel')
      await labels(page, '.cover', '#solo', `${theme} resume label`)
      await press(page, '#solo')
      await labels(page, dialog, actions, `${theme} saved duel`)
      await press(page, '#new')
      await labels(page, '.casting', '#begin', `${theme} replace saved duel`)
      await press(page, '#back-home')
    }
  })
}
