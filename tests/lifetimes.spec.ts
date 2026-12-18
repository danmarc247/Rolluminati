import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

const six = () => 0.99

async function openSaved(page: Page, state: State, reduce = true) {
  const snapshot = JSON.stringify({ state, cast: [0, 3], level: 'easy' })
  expect(parseSoloSnapshot(snapshot, 4)).toBeTruthy()
  await page.addInitScript(
    ({ key, snapshot, tray, reduce }) => {
      localStorage.setItem(key, snapshot)
      localStorage.setItem(
        'rolluminati.1',
        JSON.stringify({
          tray,
          difficulty: 'easy',
          animal: 0,
          opponent: 3,
          music: false,
          ambience: false,
          effects: false,
          reduce,
          cover: 'nocturne',
          field: 'eclipse',
          wins: 0,
          losses: 0,
          inventory: [],
        }),
      )
      Math.random = () => 0.99
    },
    { key: soloSaveKey, snapshot, tray: defaultTray, reduce },
  )
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  await expect(page.locator('#continue')).toBeVisible()
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
}

test('opponent lifetime reads in both palettes, freezes on pause, and disappears at expiry', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  expect(act(state, 1, { type: 'throw', slot: 2 }, six)).toBe(true)
  advance(state, 8400, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state)

  const enemy = page.locator('.lane.theirs .spot')
  const face = enemy.getByRole('img', { name: 'grass 6' })
  const remaining = enemy.locator('.life-seconds')
  await expect(face).toHaveAccessibleDescription('3 seconds remaining')
  await expect(remaining).toHaveText('3s')
  await expect(remaining).toBeVisible()
  await expect(remaining).toHaveCSS('pointer-events', 'none')
  await page.locator('#light').press('Enter')
  await expect(page.locator('.board')).toHaveAttribute('data-light', 'day')
  await expect(remaining).toBeVisible()
  expect(
    await remaining.evaluate((node) => {
      const badge = node.getBoundingClientRect()
      const arena = node.closest('.zone')!.getBoundingClientRect()
      return (
        badge.left >= arena.left &&
        badge.right <= arena.right &&
        badge.top >= arena.top &&
        badge.bottom <= arena.bottom
      )
    }),
  ).toBe(true)

  await page.clock.fastForward(400)
  await expect(remaining).toHaveText('2s')
  await expect(remaining).toHaveClass(/\bending\b/)
  const pause = page.locator('#pause')
  await pause.press('Enter')
  await expect(pause).toHaveAttribute('aria-pressed', 'true')
  await page.clock.fastForward(2500)
  await expect(face).toHaveAccessibleDescription('2 seconds remaining')
  await expect(remaining).toHaveText('2s')
  await pause.press('Enter')
  await page.clock.fastForward(1900)
  await expect(face).toHaveCount(0)
  await expect(page.locator('.lane.theirs .life-seconds')).toHaveCount(0)
})

test('the solo CPU reserve shows its count and keeps an explicit zero after commitment', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  // The CPU now budgets the last die for a later gem. Test the final
  // commitment on the sixth gem, when there is no future reserve to hold.
  advance(state, 50_000, six)
  state.spent[1] = [0, 1, 2, 3, 4, 5, 6]
  await openSaved(page, state)
  const reserve = page.locator('.cpu-supply')
  await expect(reserve).toHaveAccessibleName('CPU reserve, 1 die: grass')
  await expect(reserve.locator('.reserve-label')).toHaveText('CPU 1 left')
  await expect(reserve.locator('.tile')).toHaveCount(1)
  await expect(reserve.locator('button')).toHaveCount(0)
  await page.clock.fastForward(1050)
  await expect(reserve).toBeHidden()
  const empty = page.getByRole('img', { name: 'CPU reserve, 0 dice' })
  await expect(empty).toBeVisible()
  await expect(empty).toHaveText('CPU 0 left')
  await expect(empty.locator('.tile')).toHaveCount(0)
  await expect(page.locator('.queued.theirs .tile.grass')).toBeVisible()
})

test('both lanes show independent lifetimes without crowding the hint or changing the dice', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 1, {type:'throw', slot:2}, six)
  advance(state, 3000, six)
  act(state, 0, {type:'throw', slot:1}, six)
  advance(state, 5000, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state)
  const mine = page.locator('.lane.mine .life-seconds')
  const theirs = page.locator('.lane.theirs .life-seconds')
  await expect(mine).toHaveText('7s')
  await expect(theirs).toHaveText('3s')
  await expect(page.locator('.lane.mine .landing')).toHaveAccessibleDescription('7 seconds remaining')
  for (const theme of ['night','day']) {
    if (theme === 'day') await page.locator('#light').press('Enter')
    await expect(mine).toBeVisible()
    await expect(theirs).toBeVisible()
    if (process.env.LIFE_CAPTURE) await page.screenshot({path:'.cache/life-'+theme+'-'+test.info().project.name+'.png'})
    await expect(page.locator('#opening-tip')).not.toBeEmpty()
    const gap = await mine.evaluate(node => document.querySelector('#opening-tip')!.getBoundingClientRect().top -
      node.getBoundingClientRect().bottom)
    expect(gap).toBeGreaterThanOrEqual(0)
  }
  await page.clock.runFor(850)
  await expect(mine).toHaveText('6s')
  await expect(mine).not.toHaveClass(/ending/)
  await expect(theirs).toHaveClass(/ending/)
  await page.clock.runFor(5100)
  await expect(theirs).toHaveCount(0)
  await expect(mine).toHaveText('1s')
  await expect(page.locator('.lane.mine .landing')).toHaveAccessibleDescription('1 second remaining')
})

for (const count of [4, 8]) for (const side of [0,1] as const) {
  test(`${count} live dice leave space for clocks and contact markers on side ${side}`, async ({page}) => {
    const state = createGame([defaultTray, defaultTray], six)
    for (let slot = 0; slot < count; slot++) {
      expect(act(state, side, {type:'throw', slot})).toBe(true)
      advance(state, state.rolling!.duration, six)
    }
    state.spent[1] = defaultTray.map((_, slot) => slot)
    await page.setViewportSize({width:320,height:568})
    await openSaved(page, state)
    const lane = page.locator(side ? '.lane.theirs' : '.lane.mine')
    await expect(lane.locator('.life-seconds')).toHaveCount(count)
    // Exercise every possible target together, including adjacent rows.
    // The marker is transient in play, so pin it for the resize sweep.
    await lane.locator('.landing').evaluateAll(dice => {
      for (const die of dice) {
        const marker = document.createElement('i')
        marker.className = 'contact-loss'
        marker.textContent = '−1'
        die.append(marker)
      }
    })
    for (const [width, height] of [[320,568],[375,635],[390,844],[430,932]]) {
      await page.setViewportSize({width,height})
      await expect.poll(() => page.locator('.board').evaluate(node =>
        Math.round(node.getBoundingClientRect().height))).toBe(height)
      // Let ResizeObserver queue the drawing-buffer refit before advancing RAF.
      await page.clock.runFor(48)
      if (process.env.LIFE_CAPTURE) await page.screenshot({path:`.cache/crowd-${count}-${side}-${width}-${test.info().project.name}.png`})
      await expect(lane.locator(".contact-loss")).toHaveCount(count)
      // Numbers are pseudo-elements. Include their one-pixel brass rim.
      const crowded = await lane.evaluate(row => {
        const labels = Array.from(row.querySelectorAll('.life-seconds,.contact-loss,.element-tag'))
        return Array.from(row.querySelectorAll('.spot')).flatMap(spot => {
          const style = getComputedStyle(spot, '::before')
          const rect = spot.getBoundingClientRect()
          const x = rect.left + parseFloat(style.left)
          const y = rect.top + parseFloat(style.top)
          const w = parseFloat(style.width)
          const h = parseFloat(style.height)
          if (!Number.isFinite(w+h+x+y)) return ['missing roll number']
          return labels.flatMap(label => {
            const b = label.getBoundingClientRect()
            return x-1 < b.right && x+w+1 > b.left && y-1 < b.bottom && y+h+1 > b.top
              ? [spot.getAttribute('data-order') + ' touches ' + label.className] : []
          })
        })
      })
      expect.soft(crowded, String(width)).toEqual([])
      const clashes = await lane.evaluate(row => {
        const badges = Array.from(row.querySelectorAll('.life-seconds, .contact-loss'))
        const others = Array.from(document.querySelectorAll('.landing, .element-tag, .round-dial, .opponent-kit, .opening-note:not(:empty), .life-seconds, .contact-loss'))
        return badges.flatMap(clock => {
          const a = clock.getBoundingClientRect()
          return others.filter(el => el !== clock && !el.contains(clock) && el.parentElement !== clock.parentElement).flatMap(el => {
            const b = el.getBoundingClientRect()
            const gap = el.classList.contains('element-tag') ? 2 : 0
            return a.left < b.right && a.right > b.left && a.top < b.bottom + gap && a.bottom + gap > b.top
              ? [clock.textContent + ' overlaps ' + el.className] : []
          })
        })
      })
      expect.soft(clashes, String(width)).toEqual([])
    }
  })
}

test('queued Fire hits show just the current source and one loss beside the same Grass clock', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2100, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state)
  for (const slot of [1, 5]) await page.locator(`.slot[data-slot="${slot}"]`).press('Enter')
  const target = page.locator('.theirs .landing')
  for (const value of [5, 4]) {
    await page.clock.runFor(1250)
    for (let frame = 0; frame < 20 && await target.getAttribute('aria-label') !== 'grass ' + value; frame++) {
      await page.clock.runFor(20)
    }
    await expect(target).toHaveAccessibleName('grass ' + value)
    expect(await target.evaluate(node => getComputedStyle(node, '::after').animationName)).toBe('none')
    await expect(target.locator('.contact-loss')).toHaveText('−1')
    await expect(page.locator('.mine .contact-origin')).toHaveCount(1)
    await expect(page.locator('.mine .spot:not(.in-air)').last().locator('.contact-origin')).toHaveCount(1)
  }
  await page.clock.runFor(250)
  await expect(target.locator('.contact-loss')).toHaveText('−1')
  await page.clock.runFor(1300)
  await expect(page.locator('.contact-origin, .contact-loss')).toHaveCount(0)
})

test('contact light rises with WebGL recoil and settles back on the die', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2100, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state, false)
  await page.clock.runFor(100)
  test.skip(!await page.locator('.zone.webgl').count(), 'Native faces have no mesh recoil')
  await page.locator('.slot[data-slot="1"]').press('Enter')
  const target = page.locator('.theirs .landing')
  await page.clock.runFor(1100)
  for (let frame = 0; frame < 24 && !await target.locator('.contact-loss').count(); frame++) {
    await page.clock.runFor(16)
  }
  await expect(target.locator('.contact-loss')).toHaveText('−1')
  await page.clock.runFor(90)
  expect(await target.evaluate(node => {
    const light = getComputedStyle(node, '::after')
    return light.animationName !== 'none' && parseFloat(light.width) <= node.getBoundingClientRect().width * 1.55
  })).toBe(true)
  const offset = () => target.evaluate(node => {
    const transform = getComputedStyle(node, '::after').transform
    return transform === 'none' ? 0 : new DOMMatrix(transform).m42
  })
  expect(await offset()).toBeLessThan(-0.5)
  await page.clock.runFor(350)
  expect(await offset()).toBe(0)
})

test('lit Fire stays redder than Ground in both skies', async ({page}, testInfo) => {
  await page.setViewportSize({width:390,height:844})
  const state = createGame([defaultTray, defaultTray], six)
  for (const slot of [1,3]) {
    act(state, 0, {type:'throw', slot}, six)
    advance(state, 1500, six)
  }
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await openSaved(page, state)
  for (const sky of ['night','day']) {
    if (sky === 'day') await page.locator('#light').press('Enter')
    await page.clock.runFor(250)
    const path = process.env.TUTORIAL_CAPTURES ? `.cache/lessons/${testInfo.project.name}-${sky}-dice.png` : undefined
    const shot = await page.screenshot({path})
    // Sample the central enamel, ignoring the six ivory pips and brass rim.
    const hues = await page.evaluate(async data => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 9
      const ctx = canvas.getContext('2d')!
      return ['fire','ground'].map(name => {
        const rect = document.querySelector('.mine .spot.' + name + ' .landing')!.getBoundingClientRect()
        const scale = img.width / innerWidth
        ctx.drawImage(img, (rect.x + rect.width/2)*scale-4, (rect.y + rect.height/2)*scale-4, 9,9,0,0,9,9)
        const pixels = ctx.getImageData(0,0,9,9).data
        let red = 0, green = 0
        for (let i=0; i<pixels.length; i+=4) {
          red += pixels[i]
          green += pixels[i+1]
        }
        return green / red
      })
    },shot.toString('base64'))
    expect(hues[1] - hues[0], sky).toBeGreaterThan(.12)
  }
})
