import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray, segmentDuration, standardRollDuration } from '../src/types'
import type { Side, State } from '../src/types'

const sizes = [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
]

const six = () => 0.99

async function fits(locator: Locator, hitTest = false) {
  await expect(locator.first()).toBeVisible()
  await expect
    .poll(() =>
      locator.evaluateAll(
        (nodes, hitTest) =>
          nodes.flatMap((node) => {
            const { left, top, right, bottom, width, height } = node.getBoundingClientRect()
            const label = node.id || node.getAttribute('aria-label') || node.textContent?.trim().slice(0, 40)
            if (
              !width ||
              !height ||
              left < -1 ||
              top < -1 ||
              right > innerWidth + 1 ||
              bottom > innerHeight + 1
            ) {
              return [`${label}: outside the viewport`]
            }
            // Measure rendered text independently of the ornamental button edge.
            const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
            const range = document.createRange()
            while (text.nextNode()) {
              if (!text.currentNode.textContent?.trim()) continue
              range.selectNodeContents(text.currentNode)
              if (
                [...range.getClientRects()].some((rect) => rect.left < left - 2 || rect.right > right + 2)
              ) {
                return [`${label}: text extends beyond its control`]
              }
            }
            const center = document.elementFromPoint(left + width / 2, top + height / 2)
            if (hitTest && !node.contains(center))
              return [`${label}: covered by ${center?.id || center?.className}`]
            return []
          }),
        hitTest,
      ),
    )
    .toEqual([])
}

async function fitsSkyEnamel(button: Locator) {
  await expect
    .poll(() =>
      button.evaluate((control) => {
        const { clientWidth, clientHeight } = control
        const issues = ['::before', '::after'].flatMap((side) => {
          const paint = getComputedStyle(control, side)
          const width = Number.parseFloat(paint.width)
          const height = Number.parseFloat(paint.height)
          // The hit target can still be square when its enamel accidentally
          // uses the entire positioned rail as its containing block.
          return paint.backgroundImage.includes('enamel.webp') &&
            Math.abs(width - clientWidth) <= 1 &&
            Math.abs(height - clientHeight) <= 1
            ? []
            : [
                side +
                  ' paints ' +
                  width +
                  '×' +
                  height +
                  ' on a ' +
                  clientWidth +
                  '×' +
                  clientHeight +
                  ' button',
              ]
        })
        if (innerWidth > innerHeight && innerHeight <= 530) {
          const rail = control.closest('.rail')!
          const music = rail.querySelector('#music')!.getBoundingClientRect()
          const light = control.getBoundingClientRect()
          if (Math.abs(light.y + light.height / 2 - music.y - music.height / 2) > 1) {
            issues.push('sky control is vertically offset from the music control')
          }
        }
        return issues
      }),
    )
    .toEqual([])
}

async function preservesPlateRatio(plates: Locator, widthKey: string, heightKey: string) {
  await expect
    .poll(() =>
      plates.evaluateAll(
        (nodes, { widthKey, heightKey }) =>
          nodes.flatMap((node) => {
            const paint = getComputedStyle(node, '::before')
            const width = Number.parseFloat(paint.width)
            const height = Number.parseFloat(paint.height)
            const sourceWidth = Number.parseFloat(paint.getPropertyValue(widthKey))
            const sourceHeight = Number.parseFloat(paint.getPropertyValue(heightKey))
            const stretch = (width * sourceHeight) / (height * sourceWidth)
            return Math.abs(stretch - 1) <= 0.045
              ? []
              : [
                  `${node.textContent?.trim()}: ${width}×${height} painted from ${sourceWidth}×${sourceHeight}`,
                ]
          }),
        { widthKey, heightKey },
      ),
    )
    .toEqual([])
}

async function separated(above: Locator, below: Locator) {
  await expect
    .poll(async () => {
      const first = await above.boundingBox()
      const second = await below.boundingBox()
      return Boolean(first && second && first.y + first.height <= second.y + 1)
    })
    .toBe(true)
}

async function resumeFixture(page: Page, state: State, manualClock = false) {
  await page.evaluate(
    ({ key, state }) => {
      localStorage.setItem(key, JSON.stringify({ state, cast: [0, 3], level: 'easy' }))
    },
    { key: soloSaveKey, state },
  )
  await page.reload()
  await page.locator('#solo').click()
  await page.locator('#continue').click()
  if (manualClock) await page.clock.fastForward(3100)
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
}

function activeTable() {
  const state = createGame([defaultTray, defaultTray], six, [['charm', 'potion'], []])
  state.hp[0] = 90
  // Six live dice leave space for the actual keyboard throws to fill the queue.
  for (const [side, slot] of [
    [0, 4],
    [1, 0],
    [1, 1],
    [1, 2],
    [1, 3],
    [0, 5],
  ] as [Side, number][]) {
    act(state, side, { type: 'throw', slot }, six)
    advance(state, standardRollDuration, six)
  }
  return state
}

function wagerOffer() {
  const state = createGame([defaultTray, defaultTray], six)
  const index = state.gems.findIndex((gem) => gem.reward === 'wager')
  const first = state.gems[0]
  state.gems[0] = state.gems[index]
  state.gems[index] = first
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, segmentDuration, six)
  return state
}

for (const size of sizes) {
  test.describe(`${size.width}×${size.height} landscape`, () => {
    test.use({ viewport: size, reducedMotion: 'reduce' })

    test('home, cast, and drawers retain reachable controls', async ({ page }) => {
      await page.goto('/')
      const nav = page.getByRole('navigation', { name: 'Main menu' })
      await expect(nav.getByRole('button')).toHaveCount(7)
      await fits(nav.getByRole('button'), true)
      await page.locator('#eclipse').click()
      await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
      await fits(nav.getByRole('button'), true)
      await page.locator('#solo').click()
      const cast = page.locator('.casting')
      await fits(
        cast.locator('.cast-head button, .roles button, .animal, .segmented button, .kit button, #begin'),
        true,
      )
      await expect(cast.locator('.animal')).toHaveCount(4)
      await separated(cast.locator('.cast-head'), cast.locator('.roles'))
      await separated(cast.locator('.roles'), cast.locator('.cast'))
      const panel = page.locator('#panel')
      const mode = cast.locator('#mode')
      await expect(mode).toHaveAccessibleName('Game mode · Campaign')
      await mode.click()
      await fits(panel.locator('#heading, #close, #exhibition, #campaign'), true)
      await panel.locator('#campaign').click()
      await expect(mode).toHaveAccessibleName('Game mode · Campaign')
      await fits(cast.locator('.kit button, #begin'), true)
      await mode.click()
      await panel.locator('#exhibition').click()
      await expect(mode).toHaveAccessibleName('Game mode · Exhibition')
      await cast.locator('#edit-dice').click()
      await fits(panel.locator('#heading, #close, .edit-grid button'), true)
      await panel.locator('.edit-grid button').last().click()
      await fits(panel.locator('.palette button'), true)
      await panel.locator('#save').scrollIntoViewIfNeeded()
      await fits(panel.locator('#save'), true)
      await panel.locator('#save').click()
      await cast.locator('#edit-items').click()
      await fits(panel.locator('#heading, #close'), true)
      for (const control of await panel.locator('[data-item], #save').all()) {
        await control.scrollIntoViewIfNeeded()
        await fits(control, true)
      }
      await panel.locator('[data-item="charm"][aria-pressed="true"]').click()
      await panel.locator('[data-item="potion"][aria-pressed="true"]').click()
      await panel.locator('[data-item="potion"]').click()
      await panel.locator('[data-item="feather"]').click()
      await panel.locator('#save').click()
      const kit = cast.locator('.kit')
      await fits(kit.locator('button'), true)
      const items = await kit.locator('#edit-items').boundingBox()
      const modeBox = await mode.boundingBox()
      expect(items).not.toBeNull()
      expect(modeBox).not.toBeNull()
      expect(Math.abs(items!.y - modeBox!.y)).toBeLessThan(2)
      expect(modeBox!.x - items!.x - items!.width).toBeGreaterThanOrEqual(4)
    })

    test('table clock, pending rolls, wager, and pause remain readable', async ({ page }) => {
      test.setTimeout(45_000)
      // Measure the board within a single throw regardless of rendering
      // speed. The CPU may take a queue position after 950 ms of play.
      const epoch = new Date('2026-01-03T00:00:00Z')
      await page.clock.install({ time: epoch })
      await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
      await page.goto('/')
      await resumeFixture(page, activeTable(), true)
      const board = page.locator('.board')
      const rail = board.locator('.rail')
      await fits(rail.locator('button'), true)
      await fits(rail.locator('#clock, #round'))
      const clock = await rail.locator('#clock').boundingBox()
      expect(clock).not.toBeNull()
      expect(Math.abs(clock!.x + clock!.width / 2 - size.width / 2)).toBeLessThan(2)
      await fits(board.locator('.fighter .caption, .fighter b, #reward, .total small, .total span, .landing'))
      await separated(rail, board.locator('.rivals'))
      await separated(board.locator('.zone'), board.locator('.hand'))
      await fits(board.locator('.hand button'), true)
      // One in preparation and two waiting already fill the queue.
      await page.evaluate(() => {
        for (const key of ['1', '2', '3', '4'])
          document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      })
      const pending = board.locator('#lineup .queued')
      await expect(pending).toHaveCount(3)
      const fourth = board.locator('.tray button').nth(3)
      // Once the first face appears, the animated die releases its place in the queue.
      await page.clock.fastForward(550)
      await expect(board.locator('.spot.in-air')).toHaveCount(1)
      await expect(fourth).toBeEnabled()
      await page.keyboard.press('4')
      await expect(pending).toHaveCount(4)
      await fits(pending)
      await board.locator('#table-menu').click()
      const panel = page.locator('#panel')
      await fits(panel.locator('#heading, #resume, #options'), true)
      await panel.locator('#options').click()
      await fits(panel.locator('#heading, #close'), true)
      await panel.locator('#done').scrollIntoViewIfNeeded()
      await fits(panel.locator('#done'), true)
      await panel.locator('#done').click()
      await panel.locator('#save-exit').click()

      await resumeFixture(page, wagerOffer(), true)
      const wager = page.getByRole('region', { name: 'Wager' })
      await fits(wager.locator('h2, .bet-total, .bet-rolls span, p, small'))
      await fits(wager.locator('#accept, #cash'), true)
      await wager.locator('#accept').click()
      await fits(wager.locator('#roll, #hold'), true)
      await wager.locator('#roll').click()
      await fits(wager.locator('.bet-total, .bet-rolls span, p, small'))
      await expect(wager.locator('#hold')).toBeEnabled()
    })
  })
}

test('the casting kit and mode drawer are reachable in both phone palettes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  await page.locator('#solo').click()
  const cast = page.locator('.casting')
  const sky = cast.locator('#cast-sky')
  const kit = cast.locator('.kit')
  const mode = kit.locator('#mode')
  const homeTheme = page.locator('html')

  for (const day of [false, true]) {
    if (day) await sky.click()
    await expect(homeTheme).toHaveClass(day ? /\bdaylight\b/ : /^(?!.*\bdaylight\b).*$/)
    for (const button of await cast.locator('.kit button, #begin').all()) {
      await button.scrollIntoViewIfNeeded()
      await fits(button, true)
      const rect = await button.boundingBox()
      expect(rect!.x).toBeGreaterThanOrEqual(8)
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(312)
    }
    await mode.click()
    const panel = page.locator('#panel')
    await expect(panel.getByRole('heading', { name: 'Game mode' })).toBeVisible()
    for (const button of await panel.locator('#exhibition, #campaign, #cpu-items, #leaderboard').all()) {
      await button.scrollIntoViewIfNeeded()
      await fits(button, true)
    }
    await panel.locator('#exhibition').click()
  }
})

test('a live phone duel survives rotation and a palette change', async ({ page }) => {
  const portrait = { width: 390, height: 844 }
  const landscape = { width: portrait.height, height: portrait.width }
  await page.setViewportSize(portrait)
  await page.goto('/')
  await resumeFixture(page, activeTable())
  const board = page.locator('.board.live')
  const clock = board.locator('#clock')
  const themedControl = board.locator('#light')
  const spent = board.locator('button.slot').first()
  await expect(board).toHaveAttribute('data-light', 'night')
  const nightAccent = await board.evaluate((node) => getComputedStyle(node).getPropertyValue('--ice').trim())
  const originalBoard = await board.elementHandle()
  await expect(spent).toBeEnabled()
  await spent.click()
  await expect(spent).toHaveClass(/\baway\b/)
  const sameMatch = async () => {
    expect(await board.evaluate((node, original) => node === original, originalBoard)).toBe(true)
    await expect(spent).toBeDisabled()
    await expect(spent).toHaveClass(/\baway\b/)
    await fits(board.locator('.rail button, .tray .slot'), true)
    await fitsSkyEnamel(themedControl)
    await fits(board.locator('#clock, #reward, .total small, .landing'))
    await separated(board.locator('.lane.theirs'), board.locator('.round-dial'))
    await separated(board.locator('.round-dial'), board.locator('.lane.mine'))
    await separated(board.locator('.zone'), board.locator('.hand'))
  }

  await page.setViewportSize(landscape)
  await sameMatch()
  const before = await clock.innerText()
  await themedControl.click()
  await expect(board).toHaveAttribute('data-light', 'day')
  await expect(themedControl).toHaveAccessibleName('Switch to night')
  await expect
    .poll(() => board.evaluate((node) => getComputedStyle(node).getPropertyValue('--ice').trim()))
    .not.toBe(nightAccent)
  await expect(clock).not.toHaveText(before)
  await sameMatch()

  await page.setViewportSize(portrait)
  await expect(board).toHaveAttribute('data-light', 'day')
  await sameMatch()
  // The actual palette change has its own cooldown even with motion reduced.
  await expect(themedControl).toBeEnabled({ timeout: 8000 })
  await themedControl.click()
  await expect(board).toHaveAttribute('data-light', 'night')
  await expect
    .poll(() => board.evaluate((node) => getComputedStyle(node).getPropertyValue('--ice').trim()))
    .toBe(nightAccent)
  await sameMatch()
})

test('landscape role and score brass preserve the crop proportions', async ({ page }) => {
  const viewports = [
    { width: 667, height: 375 },
    { width: 844, height: 390 },
    { width: 932, height: 430 },
    { width: 1280, height: 720 },
  ]
  await page.setViewportSize(viewports[0])
  await page.goto('/')
  await page.locator('#solo').click()
  const cast = page.locator('.casting')
  await cast.locator('#mode').click()
  await page.locator('#exhibition').click()
  const roles = cast.locator('.roles button')
  const names = ['Renard', 'Corbeau', 'Lièvre', 'Blaireau']
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await fits(roles, true)
    await preservesPlateRatio(roles, '--iw', '--ih')
    for (const role of await roles.all()) {
      await role.click()
      for (const name of names) {
        await cast
          .locator('.animal')
          .filter({ has: page.locator('strong', { hasText: name }) })
          .click()
        await expect(role).toHaveText(new RegExp(name + '$'))
        await fits(role)
      }
    }
  }

  await resumeFixture(page, activeTable())
  const plates = page.locator('.board.live .total')
  await expect(plates).toHaveCount(2)
  for (const viewport of viewports) {
    await page.setViewportSize(viewport)
    await fits(plates.locator('small, span, b'))
    await preservesPlateRatio(plates, '--gw', '--gh')
  }
})
