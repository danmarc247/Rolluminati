import { expect, test } from '@playwright/test'
import type { Page, TestInfo } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Side, State } from '../src/types'

type Fixture = 'board' | 'wager' | 'steal' | 'recap' | 'result' | 'defeat'
type Ink = {
  text: string
  top: number
  bottom: number
  left: number
  right: number
  pixels: number
  button: boolean
  edge: number
}

const six = () => 0.99
const panel = '#panel[open]'
const heading = panel + ' #heading'
const actions = panel + ' .action, ' + panel + ' .text-btn'
const modalCopy = [heading, panel + ' .eyebrow', panel + ' p', actions].join(', ')
const liveCopy =
  '#round, #clock, #gem-label, #reward, .fighter .caption, .fighter > b, .total small, .total span, .total b, .dial b, #lead, #items strong, #items small, .carry sup'
const wagerCopy =
  '.stake h2, .stake .eyebrow, .stake .vitals span, .bet-total, .bet-rolls span, .stake p, .stake small, .stake .choices button'

function wagerGame(side: Side) {
  const state = createGame([defaultTray, defaultTray], six)
  state.round = 12
  state.hp = [86, 73]
  advance(state, 50_000, six)
  act(state, side, { type: 'throw', slot: 0 }, six)
  advance(state, 10_000, six)
  return state
}

function buildFixtures(): Record<Fixture, State> {
  const board = createGame([defaultTray, defaultTray], six, [
    ['charm', 'potion'],
    ['void', 'feather'],
  ])
  board.round = 12
  board.hp = [86, 73]
  for (const [side, slot] of [
    [0, 0],
    [1, 0],
    [0, 2],
    [1, 2],
  ] as [Side, number][]) {
    act(board, side, { type: 'throw', slot }, six)
    advance(board, 1300, six)
  }
  act(board, 0, { type: 'use', slot: 0 }, six)
  for (const slot of [1, 3, 4]) act(board, 1, { type: 'throw', slot }, six)
  advance(board, 500, six)
  act(board, 1, { type: 'throw', slot: 5 }, six)

  const recap = createGame([defaultTray, defaultTray], six, [['potion'], ['feather']])
  recap.round = 12
  recap.hp = [52, 85]
  advance(recap, 59_800, six)
  const knockout = (winner: Side) => {
    const state = createGame([defaultTray, defaultTray], six)
    state.round = 12
    act(state, winner, { type: 'throw', slot: 0 }, six)
    advance(state, 9650, six)
    state.hp = winner === 0 ? [86, 1] : [1, 73]
    return state
  }
  const steal = wagerGame(1)
  act(steal, 1, { type: 'wager' }, six)
  act(steal, 1, { type: 'roll' }, six)
  act(steal, 1, { type: 'hold' }, six)
  return { board, wager: wagerGame(0), steal, recap, result: knockout(0), defeat: knockout(1) }
}

async function setup(page: Page) {
  const games = buildFixtures()
  const records = Object.fromEntries(
    Object.entries(games).map(([key, state]) => {
      const save = JSON.stringify({ state, cast: [3, 2], level: 'easy' })
      expect(parseSoloSnapshot(save, 4), key).toBeTruthy()
      return [key, save]
    }),
  )
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.addInitScript(
    ({ key, records, tray }) => {
      const fixture = new URL(location.href).searchParams.get('type') ?? ''
      if (records[fixture]) localStorage.setItem(key, records[fixture])
      else localStorage.removeItem(key)
      Math.random = () => 0.99
      // Mute in preferences so browser caching remains available between fixtures.
      localStorage.setItem('rolluminati.1', JSON.stringify({
        tray, difficulty: 'easy', animal: 0, opponent: 1, music: false, ambience: false, effects: false,
        reduce: true, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [],
      }))
    },
    { key: soloSaveKey, records, tray: defaultTray },
  )
}

const activate = (page: Page, selector: string) => page.locator(selector).press('Enter')

async function open(page: Page, type: Fixture | 'menu', theme: 'night' | 'day') {
  await page.goto('/?type=' + type, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    const sheet = document.createElement('style')
    sheet.textContent = '*, *::before, *::after { animation:none !important; transition:none !important }'
    document.head.append(sheet)
  })
  await expect(page.locator('#solo')).toBeVisible()
  if (theme === 'day') {
    await activate(page, '#eclipse')
    await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
  }
  if (type !== 'menu') {
    await activate(page, '#solo')
    await activate(page, '#continue')
    await expect(page.locator('.board')).toBeVisible()
  }
  await page.mouse.move(1, 1)
}

const probeColors = [
  [255, 0, 255],
  [0, 255, 0],
  [0, 0, 255],
] as const

async function readInk(page: Page, selector: string, label: string, info: TestInfo) {
  const boxes = await page.locator(selector).evaluateAll(async (elements) => {
    await document.fonts.ready
    return elements.flatMap((element, index) => {
      const own = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      if (!own.width || !own.height || style.visibility !== 'visible') return []
      element.setAttribute('data-ink-probe', String(index))
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      const lines: DOMRect[] = []
      while (walker.nextNode()) {
        if (
          !walker.currentNode.textContent?.trim() ||
          walker.currentNode.parentElement?.closest('[aria-hidden=true]')
        )
          continue
        range.selectNodeContents(walker.currentNode)
        lines.push(...Array.from(range.getClientRects()).filter((rect) => rect.width > 0))
      }
      const modal = element.closest('dialog')?.getBoundingClientRect()
      return lines
        .filter(
          (rect) => rect.top >= (modal?.top ?? 0) - 1 && rect.bottom <= (modal?.bottom ?? innerHeight) + 1,
        )
        .map((rect) => ({
          index,
          text: element.textContent?.replace(/\s+/g, ' ').trim() ?? '',
          search: [rect.left - 2, rect.top - 2, rect.right + 2, rect.bottom + 2],
          container: [own.left, own.top, own.right, own.bottom],
          button: element.matches('button.action'),
        }))
    })
  })
  expect(boxes.length, label).toBeGreaterThan(0)
  const options = { animations: 'disabled', scale: 'css' } as const
  // Repaint the same glyph masks with alternating diagnostic colors. This
  // isolates their actual painted bounds from animated artwork and neighbors.
  const markers = [...new Set(boxes.map((box) => box.index))]
  const markerStyle = markers
    .map((index) => {
      const color = probeColors[index % probeColors.length].join(',')
      return `[data-ink-probe="${index}"] { -webkit-text-fill-color:rgb(${color}) !important; text-shadow:none !important; }`
    })
    .join('\n')
  let pixels: Buffer
  try {
    pixels = await page.screenshot({ ...options, style: markerStyle })
  } finally {
    await page
      .locator('[data-ink-probe]')
      .evaluateAll((nodes) => nodes.forEach((node) => node.removeAttribute('data-ink-probe')))
  }
  const rows = await page.evaluate(
    async ({ boxes, colors, pixels }) => {
      const image = new Image()
      image.src = pixels
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      const ink = ctx.getImageData(0, 0, canvas.width, canvas.height)
      return boxes.map((box): Ink => {
        const color = colors[box.index % colors.length]
        let xMin = Infinity,
          yMin = Infinity,
          xMax = -Infinity,
          yMax = -Infinity,
          pixels = 0
        for (
          let y = Math.max(0, Math.floor(box.search[1]));
          y < Math.min(ink.height, Math.ceil(box.search[3]));
          y++
        ) {
          for (
            let x = Math.max(0, Math.floor(box.search[0]));
            x < Math.min(ink.width, Math.ceil(box.search[2]));
            x++
          ) {
            const i = (y * ink.width + x) * 4
            let light = 255
            let dark = 0
            for (let channel = 0; channel < 3; channel++) {
              if (color[channel]) light = Math.min(light, ink.data[i + channel])
              else dark = Math.max(dark, ink.data[i + channel])
            }
            if (light < 100 || light - dark < 62) continue
            pixels++
            xMin = Math.min(xMin, x)
            xMax = Math.max(xMax, x)
            yMin = Math.min(yMin, y)
            yMax = Math.max(yMax, y)
          }
        }
        const [left, top, right, bottom] = box.container
        const round = (n: number) => Math.round(n * 10) / 10
        return {
          text: box.text,
          pixels,
          button: box.button,
          edge: round(Math.min(xMin, yMin, ink.width - xMax - 1, ink.height - yMax - 1)),
          left: round(xMin - left),
          right: round(right - xMax - 1),
          top: round(yMin - top),
          bottom: round(bottom - yMax - 1),
        }
      })
    },
    { boxes, colors: probeColors, pixels: 'data:image/png;base64,' + pixels.toString('base64') },
  )
  if (process.env.TYPOGRAPHY_SCREENSHOTS || rows.some((row) =>
    row.pixels < 3 || row.edge < 2 || Math.min(row.left, row.right, row.top, row.bottom) < -2.5 ||
    (row.button && Math.min(row.top, row.bottom) < 3)
  )) await page.screenshot({ ...options, path: info.outputPath(label + '.png') })
  return rows
}

test.skip(({ browserName }) => browserName !== 'firefox', 'Portrait ink is measured in Firefox.')
test.use({ reducedMotion: 'reduce', launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } })

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
]) {
  for (const theme of ['night', 'day'] as const) {
    test(`portrait combat ink at ${viewport.width}×${viewport.height} in ${theme}`, async ({
      page,
    }, info) => {
      test.setTimeout(120_000)
      await page.setViewportSize(viewport)
      await setup(page)
      const readings: Record<string, Ink[]> = {}
      const measure = async (label: string, selectors: string) => {
        readings[label] = await readInk(page, selectors, label, info)
      }
      await open(page, 'menu', theme)
      await measure('menu', '.menu-links button')
      await activate(page, '#solo')
      await activate(page, '#mode')
      await expect(page.locator(heading)).toHaveText('Game mode')
      await measure('game-mode', modalCopy + ', #cpu-items')
      await activate(page, '#exhibition')
      await activate(page, '#edit-items')
      await expect(page.locator(heading)).toHaveText('Your items')
      await measure('items', modalCopy + ', .item-list strong, .item-list small')
      await open(page, 'board', theme)
      await page.clock.fastForward(1000)
      await expect.poll(async () => {
        await page.clock.fastForward(25)
        return page.locator('#count b').textContent()
      }).toMatch(/^[1-3]$/)
      await measure('countdown', '#count b, #count > span')
      await page.clock.fastForward(2100)
      await expect(page.locator('.board')).toHaveClass(/\blive\b/)
      await measure('duel', liveCopy)
      // A portrait hand can scroll. Probe each label in a position where
      // its whole slot fits, and require coverage of every original index.
      const tray = page.locator('.tray')
      const count = await tray.locator('.slot').count()
      expect(count).toBeGreaterThanOrEqual(8)
      const checked = new Set<number>()
      for (const end of [false, true]) {
        const visible = await tray.evaluate((node, atEnd) => {
          node.scrollLeft = atEnd ? node.scrollWidth : 0
          const bounds = node.getBoundingClientRect()
          return [...node.querySelectorAll('.slot')].flatMap((slot, index) => {
            const rect = slot.getBoundingClientRect()
            return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 ? [index] : []
          })
        }, end)
        const indices = visible.filter(index => !checked.has(index))
        if (indices.length) {
          const label = end ? 'tray-end' : 'tray-start'
          await measure(label, indices.map(i => `.tray .slot:nth-child(${i + 1}) small`).join(','))
          expect(readings[label]).toHaveLength(indices.length)
          indices.forEach(i => checked.add(i))
        }
        if (checked.size === count) break
      }
      expect(checked.size).toBe(count)
      await tray.evaluate(node => { node.scrollLeft = 0 })
      await activate(page, '#table-menu')
      await expect(page.locator(heading)).toHaveText('Duel paused')
      await measure('pause', modalCopy)
      await activate(page, '#options')
      await expect(page.locator(heading)).toHaveText('Settings')
      await measure('settings', modalCopy + ', .options .row, .options .level span, #skill')
      await open(page, 'wager', theme)
      await page.clock.fastForward(3100)
      await expect(page.locator('.stake h2')).toHaveText('Take the wager?')
      await measure('wager-offer', wagerCopy)
      await activate(page, '#accept')
      await activate(page, '#roll')
      await expect(page.locator('.stake h2')).toHaveText('Your roll')
      await measure('wager-roll', wagerCopy)
      await open(page, 'steal', theme)
      await page.clock.fastForward(3100)
      await expect(page.locator('.stake h2')).toHaveText('Steal the item')
      await measure('wager-steal', wagerCopy)
      await open(page, 'recap', theme)
      await page.clock.fastForward(3100)
      await page.clock.fastForward(250)
      await expect(page.locator(heading)).toHaveText('End of round 12')
      await measure('recap', modalCopy)
      await open(page, theme === 'night' ? 'result' : 'defeat', theme)
      await page.clock.fastForward(3100)
      await page.clock.fastForward(400)
      await expect(page.locator('#flash')).toContainText('1 HP')
      await measure('combat-call', '#flash')
      await page.clock.fastForward(900)
      await expect(page.locator(heading)).toHaveText(theme === 'night' ? 'Victory' : 'Defeat')
      await measure('result', modalCopy + ', .outcome > strong')
      const report = info.outputPath('painted-ink.json')
      await writeFile(report, JSON.stringify(readings, null, 2))
      await info.attach('painted-ink', { path: report, contentType: 'application/json' })
      for (const [label, rows] of Object.entries(readings)) {
        const missing = rows.filter((row) => row.pixels < 3)
        expect.soft(missing, label + ' has visible painted text').toEqual([])
        const overflow = rows.filter(
          (row) => row.edge < 2 || Math.min(row.left, row.right, row.top, row.bottom) < -2.5,
        )
        expect.soft(overflow, label + ' fits its caption surfaces').toEqual([])
        const tightButtons = rows.filter((row) => row.button && Math.min(row.top, row.bottom) < 3)
        expect.soft(tightButtons, label + ' clears the button edge').toEqual([])
      }
    })
  }
}
