import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const phones = [
  { width: 320, height: 568 },
  { width: 430, height: 932 },
]

async function captions(page: Page, group: string, selectors: string, wrap = false) {
  const matched = page.locator(selectors)
  await expect(matched.first(), group).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const readings = await matched.evaluateAll((elements, allowWrap) => {
    return elements.flatMap((element) => {
      const selector = element.id
        ? '#' + element.id
        : element.localName + '.' + [...element.classList].join('.')
      const own = element.getBoundingClientRect()
      if (own.width <= 0 || own.height <= 0 || getComputedStyle(element).visibility !== 'visible') {
        return [selector + ' is hidden']
      }
      const issues: string[] = []
      if (element.matches('button') && getComputedStyle(element).textDecorationLine !== 'none') {
        issues.push(selector + ' has a text decoration')
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const lines: DOMRect[] = []
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!text.textContent?.trim() || text.parentElement?.closest('[aria-hidden=true]')) continue
        const range = document.createRange()
        range.selectNodeContents(text)
        for (const rect of range.getClientRects()) if (rect.width > 0) lines.push(rect)
      }
      const name = `${selector} "${element.textContent?.trim().replace(/\s+/g, ' ')}"`
      if (!lines.length) return [name + ' has no visible text']
      for (const line of lines) {
        if (line.left < -1 || line.right > innerWidth + 1) {
          issues.push(
            `${name} extends beyond the viewport (${line.left.toFixed(1)}–${line.right.toFixed(1)})`,
          )
        }
        for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
          const style = getComputedStyle(ancestor)
          if (style.overflowX === 'visible' && !style.clipPath.startsWith('inset(')) continue
          const box = ancestor.getBoundingClientRect()
          if (line.left < box.left - 1 || line.right > box.right + 1) {
            issues.push(
              `${name} clips at ${ancestor.id ? '#' + ancestor.id : ancestor.localName} (${line.left.toFixed(1)}–${line.right.toFixed(1)} into ${box.left.toFixed(1)}–${box.right.toFixed(1)})`,
            )
            break
          }
        }
      }
      // Inline font sizes can differ within one line (for example You Renard).
      // Fragments on the same line still overlap vertically near their center.
      if (
        !allowWrap &&
        lines.some((a) =>
          lines.some(
            (b) => Math.abs((a.top + a.bottom - b.top - b.bottom) / 2) > Math.min(a.height, b.height) * 0.63,
          ),
        )
      ) {
        issues.push(name + ' wraps onto multiple lines')
      }
      return [...new Set(issues)]
    })
  }, wrap)
  expect.soft(readings, group).toEqual([])
}

const panel = '#panel[open]'
const header = panel + ' #heading'
const actions = panel + ' button.action, ' + panel + ' button.text-btn'

async function open(page: Page, selector: string, label: string) {
  await page.locator(selector).click()
  await expect(page.locator(header)).toHaveText(label)
}

const setupLabels = '#edit-dice > span:first-child, #edit-items'
const settingsLabels = `${header}, ${panel} label.level > span, #skill, ${panel} button.switch, #next-track small, ${actions}`

test.use({
  reducedMotion: 'reduce',
  launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
})
test.skip(({ browserName }) => browserName !== 'firefox', 'Portrait captions use Firefox as the baseline.')

for (const viewport of phones)
  for (const theme of ['night', 'day'] as const) {
    test.describe(`${viewport.width}×${viewport.height} ${theme}`, () => {
      test.use({ viewport })

      test('primary captions stay readable through menus and a resumed duel', async ({ page }) => {
        test.setTimeout(60_000)
        const state = createGame([defaultTray, defaultTray], () => 0.99)
        state.round = 12
        act(state, 0, { type: 'throw', slot: 0 }, () => 0.99)
        advance(state, 9_650, () => 0.99)
        state.hp = [100, 1]
        const snapshot = { state, cast: [3, 1], level: 'easy' }
        await page.goto('/')
        if (theme === 'day') await page.locator('#eclipse').click()
        await expect(page.locator('html')).toHaveClass(
          theme === 'day' ? /\bdaylight\b/ : /^(?!.*\bdaylight\b)/,
        )

        await captions(page, 'main menu', '.menu-links button')
        await open(page, '#learn', 'How to win')
        const lessonLabels = `${header}, ${panel} .eyebrow`
        await captions(page, 'intro lesson', lessonLabels)
        await page.locator('#panel [data-slot="0"]').click()
        await open(page, '#tutorial-next', 'Counter an element')
        await captions(page, 'counter lesson', `${lessonLabels}, ${actions}, .counter-key small, .counter-key strong`)
        await page.getByRole('button', { name: 'Throw Fire', exact: true }).click()
        await page.getByRole('button', { name: 'Throw Fire again' }).click()
        await open(page, '#tutorial-next', 'When to wait')
        await captions(page, 'timing lesson', `${lessonLabels}, ${actions}`)
        await page.locator('#tutorial-wait').click()
        await open(page, '#tutorial-next', 'Claim a gem')
        await captions(page, 'gem lesson', `${lessonLabels}, ${actions}`)
        await page.locator('#tutorial-gem').click()
        await open(page, '#tutorial-next', 'Play the wager')
        await captions(page, 'wager lesson', `${lessonLabels}, ${actions}`)
        await page.locator('#tutorial-stake').click()
        await page.locator('#tutorial-roll').click()
        await page.locator('#tutorial-hold').click()
        await open(page, '#tutorial-next', 'Use an item')
        await captions(page, 'item lesson', `${lessonLabels}, ${actions}`)
        await page.locator('#close').click()

        await open(page, '#duel', 'Private duel')
        await captions(
          page,
          'private setup',
          `${header}, ${panel} .eyebrow, ${panel} .animal strong, ${setupLabels}, ${actions}`,
        )
        await open(page, '#create', 'Your room')
        await captions(page, 'room code and controls', `${header}, ${panel} .eyebrow, #room-code, ${actions}`)
        await open(page, '#close', 'Private duel')
        await page.locator('#close').click()

        await open(page, '#settings', 'Settings')
        await captions(page, 'settings', `${settingsLabels}, #gallery`)
        // Exercise the real playlist, including both themes' longest title.
        const track = page.locator('#track')
        const first = await track.textContent()
        const seen = new Set<string>()
        for (let index = 0; index < 11; index++) {
          const previous = await track.textContent()
          const fullTitle = await track.getAttribute('title')
          expect(fullTitle).toBeTruthy()
          expect(await track.getAttribute('aria-label')).toBe(fullTitle)
          seen.add(fullTitle!)
          await captions(page, `Now playing: ${fullTitle}`, '#track')
          await page.locator('#next-track').press('Enter')
          await expect(track).not.toHaveText(previous ?? '')
        }
        expect(seen.size).toBe(11)
        expect(seen).toContain(
          theme === 'day'
            ? 'Mendelssohn — Scherzo in E minor, Op. 16 No. 2'
            : 'Schubert — Impromptu in A-flat major, D. 935 No. 2',
        )
        await expect(track).toHaveText(first ?? '')
        await open(page, '#credits', 'The credits')
        await captions(page, 'credits', `${header}, ${actions}`)
        await open(page, '#return', 'Settings')
        await page.locator('#done').click()

        await page.locator('#art').click()
        await expect(page.locator('#atelier-heading')).toBeVisible()
        await captions(
          page,
          'atelier',
          '.atelier h1, .atelier h2, .atelier h3, .atelier-back, .atelier-plate, .atelier-select-cover, .atelier-roll, .atelier-finishes button',
        )
        await page.locator('.atelier-back').click()

        await page.locator('#solo').click()
        await page.locator('#mode').click()
        await page.locator('#exhibition').click()
        await expect(page.locator('#cast-title')).toHaveText('Choose your duelist')
        const castLabels = '#cast-title, .roles button, .cast strong, [data-level], #begin, ' + setupLabels
        await captions(page, 'cast and setup', castLabels)
        await page.locator('#opponent').click()
        await expect(page.locator('#cast-title')).toHaveText('Choose your rival')
        await page.locator('.cast .animal').last().click()
        await captions(page, 'rival selection with longest names', castLabels)
        await open(page, '#edit-dice', 'Your dice')
        await captions(
          page,
          'dice editor',
          `${header}, ${panel} .eyebrow, #slot-label, .palette button, ${actions}`,
        )
        await page.locator('#save').click()
        await open(page, '#edit-items', 'Your items')
        await captions(page, 'item editor', `${header}, ${panel} .item-list strong, ${actions}`)
        await page.locator('[data-item=charm][aria-pressed=true]').click()
        await page.locator('[data-item=potion][aria-pressed=true]').click()
        await page.locator('[data-item=potion]').click()
        await page.locator('[data-item=feather]').click()
        await page.locator('#save').click()
        await captions(page, 'setup with both items selected', castLabels)

        // Go through the real saved-duel menu. Start from a legal near-knockout
        // state so the same test can see the pause and the result without a long match.
        await page.evaluate(({ key, snapshot }) => localStorage.setItem(key, JSON.stringify(snapshot)), {
          key: soloSaveKey,
          snapshot,
        })
        await page.locator('#back-home').click()
        await expect(page.locator('#solo')).toHaveText('Resume duel')
        await captions(page, 'home with a saved duel', '.menu-links button')
        await open(page, '#solo', 'A duel awaits')
        await captions(page, 'resume menu', `${header}, ${panel} .eyebrow, ${actions}`)
        await captions(page, 'saved duel summary', `${panel} p`, true)
        await page.locator('#new').click()
        await expect(page.locator('#begin')).toHaveText('Replace saved duel')
        await captions(page, 'replacing a saved duel', castLabels)
        await page.locator('#back-home').click()
        await open(page, '#solo', 'A duel awaits')
        await page.locator('#continue').click()
        await expect(page.locator('.board')).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(page.locator(header)).toHaveText('Duel paused')
        await captions(page, 'pause', `${header}, ${panel} .eyebrow, ${actions}`)
        await open(page, '#options', 'Settings')
        await captions(page, 'settings while paused', settingsLabels)
        await open(page, '#done', 'Duel paused')
        await open(page, '#discard', 'Abandon duel?')
        await captions(page, 'abandon confirmation', `${header}, ${actions}`)
        await open(page, '#cancel', 'Duel paused')
        await page.locator('#resume').click()
        await expect(page.locator(header)).toHaveText('Victory', { timeout: 8000 })
        await captions(page, 'knockout outcome', `${header}, ${panel} .eyebrow, .outcome strong, ${actions}`)
      })
    })
  }
