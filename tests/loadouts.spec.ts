import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Element, Item, State } from '../src/types'

type StartingKit = { name: string; tray: readonly Element[]; items: readonly Item[] }

const renard = { name: 'Renard', tray: defaultTray, items: ['charm', 'potion'] } satisfies StartingKit
const corbeau = {
  name: 'Corbeau',
  tray: ['water', 'electric', 'generic', 'water', 'fire', 'grass', 'ground', 'electric'],
  items: ['void', 'feather'],
} satisfies StartingKit
const lievre = {
  name: 'Lièvre',
  tray: ['electric', 'grass', 'water', 'electric', 'ground', 'fire', 'grass', 'electric'],
  items: ['feather', 'charm'],
} satisfies StartingKit
const blaireau = {
  name: 'Blaireau',
  tray: ['ground', 'generic', 'grass', 'ground', 'water', 'generic', 'fire', 'electric'],
  items: ['potion', 'void'],
} satisfies StartingKit

const press = (page: Page, selector: string) => page.locator(selector).press('Enter')
const pick = (root: Locator, name: string) => root.locator('.animal').filter({ hasText: name }).press('Enter')

async function preview(root: Locator, tray: readonly Element[], items: readonly Item[]) {
  await expect(root.locator('#edit-dice .mini-tray .tile')).toHaveClass(
    tray.map((element) => new RegExp(`\\b${element}\\b`)),
  )
  const itemButton = root.locator('#edit-items')
  if (items.length) {
    await expect(itemButton).toContainText(items.join(' · '))
  } else await expect(itemButton).toContainText('Select items')
}

async function openExhibition(page: Page) {
  await press(page, '#solo')
  await press(page, '#mode')
  await press(page, '#exhibition')
}

test('each personality has its own tray and two items, including saved empty item choices', async ({ page }) => {
  await page.goto('/')
  await openExhibition(page)
  const cast = page.locator('.casting')
  for (const duelist of [renard, corbeau, lievre, blaireau]) {
    await pick(cast, duelist.name)
    await preview(cast, duelist.tray, duelist.items)
  }

  await pick(cast, corbeau.name)
  await press(page, '#edit-dice')
  await press(page, '[data-pick="ground"]')
  await press(page, '#panel #save')
  const edited: Element[] = ['ground', ...corbeau.tray.slice(1)]
  await press(page, '#edit-items')
  for (const item of corbeau.items) {
    await expect(page.locator(`[data-item="${item}"]`)).toHaveAttribute('aria-pressed', 'true')
    await press(page, `[data-item="${item}"]`)
  }
  await press(page, '#panel #save')
  await preview(cast, edited, [])

  await pick(cast, lievre.name)
  await preview(cast, lievre.tray, lievre.items)
  await pick(cast, corbeau.name)
  await preview(cast, edited, [])

  await page.reload()
  await openExhibition(page)
  await expect(cast.locator('#animal')).toContainText(corbeau.name)
  await preview(cast, edited, [])
  await press(page, '#edit-dice')
  await press(page, '#reset')
  await expect(page.locator('.edit-grid button').first()).toHaveAccessibleName('Slot 1, water')
  await press(page, '#panel #save')
  await preview(cast, corbeau.tray, [])
})

test('the private-room character picker refreshes the same kit preview', async ({ page }) => {
  await page.goto('/')
  await press(page, '#duel')
  const room = page.getByRole('dialog', { name: 'Private duel' })
  await pick(room, lievre.name)
  await preview(room, lievre.tray, lievre.items)
  await pick(room, blaireau.name)
  await preview(room, blaireau.tray, blaireau.items)
  await expect(room.getByRole('button', { name: 'Create room' })).toBeEnabled()
})

for (const mode of ['personality', 'mirror', 'random', 'manual'] as const) {
  test(`Exhibition opens with the rival tray and ${mode} items`, async ({ page }) => {
    if (mode === 'random')
      await page.addInitScript(() => {
        Math.random = () => 0.99
      })
    await page.goto('/')
    await openExhibition(page)
    const cast = page.locator('.casting')
    await pick(cast, lievre.name)
    await press(page, '#opponent')
    await pick(cast, blaireau.name)
    await expect(cast.locator('#opponent')).toContainText(blaireau.name)
    await preview(cast, lievre.tray, lievre.items)

    if (mode !== 'personality') {
      await press(page, '#mode')
      await press(page, '#cpu-items')
      await press(page, `#${mode}`)
      if (mode === 'manual') {
        const selectedItems = page.locator('#panel [data-item][aria-pressed="true"]')
        for (const item of await selectedItems.evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('data-item')))) {
          await press(page, `#panel [data-item="${item}"]`)
        }
        await press(page, '#panel [data-item="charm"]')
        await press(page, '#panel #save')
      }
    }

    await press(page, '#begin')
    await expect(page.locator('.board')).toBeVisible()
    const rivalItems: Record<typeof mode, readonly Item[]> = {
      personality: blaireau.items,
      mirror: lievre.items,
      random: ['void', 'charm'],
      manual: ['charm'],
    }
    await expect
      .poll(() =>
        page.evaluate((key) => {
          const raw = localStorage.getItem(key)
          if (!raw) return null
          const { state } = JSON.parse(raw) as { state: State }
          return { trays: state.trays, inventory: state.inventory }
        }, soloSaveKey),
      )
      .toEqual({
        trays: [lievre.tray, blaireau.tray],
        inventory: [lievre.items, rivalItems[mode]],
      })
  })
}

test('item dismissal has only the enamel tick, including the outgoing sheet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await openExhibition(page)
  await press(page, '#edit-items')
  const rows = page.locator('.item-list')
  await expect(rows.locator('svg')).toHaveCount(0)
  const checked = rows.locator('[aria-pressed=true]')
  await expect(checked).toHaveCount(2)
  expect(await checked.first().evaluate((b) => getComputedStyle(b, '::after').width)).toBe('28px')
  await press(page, '#close')
  await expect(rows).toBeHidden()
  await expect(page.locator('[data-panel-curtain]')).toHaveCount(0)
})

test('only changed enamel seats replay when switching duelists or editing a single die', async ({page}) => {
  await page.setViewportSize({width:375, height:667})
  await page.goto('/')
  await openExhibition(page)
  const cast = page.locator('.casting')
  await pick(cast, renard.name)
  const held = await cast.evaluateHandle(root => {
    const selectors = '#edit-dice, #edit-items, #mode, .mini-tray .tile, .kit-badge'
    let previous = [...root.querySelectorAll(selectors)]
    return () => {
      const current = [...root.querySelectorAll(selectors)]
      const kept = current.map((el, i) => previous[i] === el)
      previous = current
      return kept
    }
  })
  const stable = () => held.evaluate(check => check())
  await pick(cast, renard.name)
  expect(await stable()).toEqual(Array(13).fill(true))
  await pick(cast, corbeau.name)
  const changed = await stable()
  expect(changed.slice(1,9)).toEqual(corbeau.tray.map((die,i) => die === renard.tray[i]))
  await expect(cast.locator('#edit-dice')).toHaveAccessibleDescription(corbeau.tray.join(', '))
  await press(page, '#edit-dice')
  await press(page, '[data-pick="ground"]')
  await press(page, '#panel #save')
  expect(await stable()).toEqual([true, false, ...Array(11).fill(true)])
  await held.dispose()
})
