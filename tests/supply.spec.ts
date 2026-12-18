import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

const six = () => .99
const supply = (page: Page) => page.locator('.cpu-supply')

async function openSaved(page: Page, state: State) {
  const saved = JSON.stringify({ state, cast: [0, 3], level: 'easy' })
  expect(parseSoloSnapshot(saved, 4)).toBeTruthy()
  await page.addInitScript(({ key, saved }) => {
    localStorage.setItem(key, saved)
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      return play.call(this)
    }
  }, { key: soloSaveKey, saved })
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  await expect(page.locator('#continue')).toBeVisible()
  const paint = await page.evaluateHandle(() => window.requestAnimationFrame.bind(window))
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
  return paint
}

async function clearOfCombat(page: Page) {
  await page.evaluate(async () => { await document.fonts.ready })
  const layout = await supply(page).evaluate((row) => {
    const rect = row.getBoundingClientRect()
    const zone = row.closest('.zone')!.getBoundingClientRect()
    const tiles = [...row.querySelectorAll('.tile')].map((tile) => tile.getBoundingClientRect())
    const combatants = [...row.closest('.zone')!.querySelectorAll('.spot, .round-dial')]
    return {
      inside: rect.left >= zone.left && rect.right <= zone.right && rect.top >= zone.top,
      minimumSize: Math.min(...tiles.map((tile) => tile.width)),
      rowWidth: rect.width,
      rowHeight: rect.height,
      rows: new Set(tiles.map((tile) => Math.round(tile.top))).size,
      overlaps: combatants.filter((element) => {
        const box = element.getBoundingClientRect()
        return rect.left < box.right && rect.right > box.left && rect.top < box.bottom && rect.bottom > box.top
      }).length,
    }
  })
  expect(layout.inside).toBe(true)
  expect(layout.minimumSize).toBeGreaterThanOrEqual(10)
  expect(layout.rows).toBe(1)
  expect(layout.overlaps).toBe(0)
  return layout
}

test('CPU reserve fits eleven enamel faces on compact phones in both lighting modes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const state = createGame([defaultTray, defaultTray], six)
  for (const [segment, reward] of ['grant-generic', 'grant-random', 'grant-counter'].entries()) {
    const original = state.gems.findIndex((gem) => gem.reward === reward)
    ;[state.gems[segment], state.gems[original]] = [state.gems[original], state.gems[segment]]
    assertThrow(segment)
    advance(state, 10_000, six)
  }
  advance(state, 3_000, six)
  // Refill the awarded hand to test the display's maximum visual capacity.
  state.spent[1] = []
  const paint = await openSaved(page, state)
  await expect(supply(page)).toHaveAccessibleName(`CPU reserve, 11 dice: ${state.trays[1].join(', ')}`)
  await expect(supply(page).locator('.tile')).toHaveCount(11)
  await expect(supply(page).locator('button')).toHaveCount(0)
  const measurements = []
  for (const viewport of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(viewport)
    await paint.evaluate(raf => new Promise<void>(resolve => raf(() => raf(() => resolve()))))
    await expect.poll(() => page.locator('.board').evaluate(node => Math.round(node.getBoundingClientRect().height))).toBe(viewport.height)
    await expect(supply(page).locator('.tile')).toHaveCount(11)
    const before = await clearOfCombat(page)
    await page.locator('#light').press('Enter')
    await expect(page.locator('.board')).toHaveAttribute('data-light', viewport.width === 320 ? 'day' : 'night')
    const after = await clearOfCombat(page)
    expect(after).toEqual(before)
    measurements.push({ ...viewport, ...after })
    await page.clock.runFor(40)
    await expect(page.locator('#light')).toBeEnabled()
  }
  await test.info().attach('CPU reserve geometry', {
    body: JSON.stringify(measurements, null, 2),
    contentType: 'application/json',
  })

  function assertThrow(slot: number) {
    if (!act(state, 1, { type: 'throw', slot }, six)) throw new Error('Could not construct granted CPU hand')
  }
})

test('the known element leaves the miniatures as soon as the CPU spends it', async ({ page }) => {
  const state = createGame([defaultTray, defaultTray], six)
  // The final die is held in reserve until a high-value opportunity.
  advance(state, 50_000, six)
  await page.addInitScript(() => { Math.random = () => .99 })
  state.spent[1] = [0, 1, 2, 3, 4, 5, 6]
  await openSaved(page, state)
  await expect(supply(page)).toHaveAccessibleName('CPU reserve, 1 die: grass')
  await expect(supply(page).locator('.tile.grass')).toHaveCount(1)
  await page.clock.fastForward(1050)
  await expect(supply(page)).toBeHidden()
  await expect(supply(page).locator('.tile')).toHaveCount(0)
  await expect(page.locator('.queued.theirs .tile.grass')).toBeVisible()
})

test('a friendly lead gives the zone a blue wash in both palettes with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const state = createGame([defaultTray, defaultTray], six)
  expect(act(state, 0, { type: 'throw', slot: 0 }, six)).toBe(true)
  advance(state, 650, six)
  await openSaved(page, state)
  const zone = page.locator('.zone')
  await expect(zone).toHaveAttribute('data-control', 'mine')
  await expect(zone).toHaveCSS('background-image', /rgba?\(30, 144, 255/)
  await expect(zone).toHaveCSS('--dominance', '1')
  await expect(page.locator('.total.mine b')).toHaveText('6')
  await expect(page.locator('.total.theirs b')).toHaveText('0')
  await page.locator('#light').press('Enter')
  await expect(zone).toHaveCSS('background-image', /rgba?\(30, 144, 255/)
  await expect(zone).toHaveAttribute('data-control', 'mine')
})

test('private rooms omit the CPU reserve for both seats', async ({ page, context }) => {
  const guest = await context.newPage()
  try {
    await Promise.all([page.goto('/'), guest.goto('/')])
    await page.locator('#duel').press('Enter')
    await page.locator('#create').press('Enter')
    const roomCode = page.locator('#room-code')
    await expect(roomCode).toHaveText(/[A-HJ-NP-Z2-9]{6}/)
    const code = (await roomCode.innerText()).match(/[A-HJ-NP-Z2-9]{6}/)![0]
    await guest.locator('#duel').press('Enter')
    await guest.getByRole('textbox', { name: 'Room code' }).fill(code)
    await guest.getByRole('button', { name: 'Join room' }).press('Enter')
    for (const peer of [page, guest]) {
      await expect(peer.locator('.board')).toBeVisible()
      await expect(supply(peer)).toHaveCount(0)
      await expect(peer.locator('.zone')).toHaveAttribute('data-control', 'neutral')
      await expect(peer.locator('.zone')).toHaveCSS('background-image', /rgba?\(119, 121, 134/)
    }
    await page.locator('.tray .slot').first().click()
    await expect(page.locator('.zone')).toHaveAttribute('data-control', 'mine')
    await expect(guest.locator('.zone')).toHaveAttribute('data-control', 'theirs')
    await expect(guest.locator('.zone')).toHaveCSS('background-image', /rgba?\(255, 69, 0/)
    const face = await page.locator('.total.mine b').textContent()
    expect(face).toMatch(/^[1-6]$/)
    await expect(page.locator('.total.theirs b')).toHaveText('0')
    await expect(guest.locator('.total.mine b')).toHaveText('0')
    await expect(guest.locator('.total.theirs b')).toHaveText(face!)
  } finally {
    await guest.close()
  }
})

test('settled gems identify both sides, a tie and neutral while both visible hands sort together', async ({page})=>{
  const state = createGame([defaultTray,defaultTray],six,[['potion','charm'],['void','feather']])
  for(const control of [[6,3],[2,5],[4,4],[0,0]] as const) {
    state.gems[state.segment].control=[...control]
    advance(state,10000,six)
  }
  const paint = await openSaved(page,state)
  await expect(page.locator('.jewel .claim')).toHaveText(['You','CPU','Tie','–'])
  await expect(page.locator(".gem-announcement")).toBeEmpty()
  await expect(page.locator('.gem-count')).toHaveText(['1 gem', '1 gem'])
  const sort=page.locator('#sort-hand')
  const order=()=>page.locator('.tray .slot').evaluateAll(nodes=>nodes.sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).map(n=>n.getAttribute('data-slot')))
  const reserveOrder = () => supply(page).locator('.tile').evaluateAll(nodes => nodes.map(n => n.classList[1]))
  const original=await order()
  expect(await reserveOrder()).toEqual(defaultTray)
  for (const [width,height] of [[320,568],[390,844],[430,932]]) {
    await page.setViewportSize({width,height})
    await page.clock.runFor(250)
    await paint.evaluate(raf => new Promise<void>(resolve => raf(() => raf(() => resolve()))))
    await expect.poll(() => page.locator('.board').evaluate(node => Math.round(node.getBoundingClientRect().height))).toBe(height)
    if(process.env.HAND_SHOTS) await page.screenshot({path:'.cache/hand'+width+'.png'})
    const tray = page.locator('.tray')
    await expect(tray).toBeVisible()
    if (width === 320) {
      const rail = page.locator('.tray-track')
      await expect(rail).toBeVisible()
      await expect(rail).toHaveClass(/more-right/)
      await expect(rail).not.toHaveClass(/more-left/)
      await tray.evaluate(node => { node.scrollLeft = node.scrollWidth })
      await expect(tray.locator('[data-slot="7"]')).toBeInViewport({ ratio: .95 })
      await expect(tray.locator('.away')).toHaveCount(0)
      await expect(rail).toHaveClass(/more-left/)
      await expect(rail).not.toHaveClass(/more-right/)
      if (process.env.HAND_SHOTS) await page.screenshot({path:'.cache/end152-'+test.info().project.name+'.png'})
    }
    await sort.press('Enter')
    await expect(sort).toHaveAccessibleName('Original dice order')
    if (width === 320) await expect(page.locator('.tray-track')).toHaveClass(/more-right/)
    expect(await reserveOrder()).toEqual(['water','water','fire','fire','grass','grass','ground','electric'])
    if (process.env.HAND_SHOTS) {
      await page.locator('.tray').evaluate(row => row.getAnimations({subtree:true}).filter(a => a.id === 'hand-sort').forEach(a => a.finish()))
      await page.screenshot({path: '.cache/sorted-' + width + '-' + test.info().project.name + '.png'})
    }
    expect(await order()).toEqual(['0','6','1','5','2','7','3','4'])
    await sort.press('Enter')
    await expect(sort).toHaveAccessibleName('Sort dice by element')
    expect(await order()).toEqual(original)
    expect(await reserveOrder()).toEqual(defaultTray)
  }
  await sort.press('Enter')
  const dice = page.locator('.tray .slot')
  await expect(dice.nth(1)).toHaveAccessibleName('Throw water die 2')
  await dice.first().focus()
  await page.keyboard.press('Tab')
  await expect(dice.nth(1)).toBeFocused()
  await page.keyboard.press('2')
  await expect(page.locator('.tray [data-slot="6"]')).toBeDisabled()
  await expect(page.locator('.tray [data-slot="1"]')).toBeEnabled()
})

test('steady play skips tray scans and a throw immediately updates its slot', async ({page}) => {
  const state = createGame([defaultTray, defaultTray], six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  advance(state, 3000, six)
  await openSaved(page, state)
  const slot = page.locator('.tray [data-slot="0"]')
  await expect(slot).toBeEnabled()
  const scans = await page.evaluateHandle(() => {
    let count = 0
    for (const button of document.querySelectorAll('.tray .slot')) {
      const classes = button.classList
      const contains = classes.contains.bind(classes)
      classes.contains = (token) => {
        if (token === 'away') count++
        return contains(token)
      }
    }
    return () => count
  })
  const clock = page.locator('.dial b')
  const before = await clock.textContent()
  await page.clock.runFor(450)
  await expect(clock).not.toHaveText(before!)
  expect(await scans.evaluate(read => read())).toBe(0)
  await slot.press('Enter')
  await page.clock.runFor(50)
  await expect(slot).toBeDisabled()
  await expect(slot).toHaveClass(/away/)
  await expect(slot.locator('b')).toHaveText('…')
  await page.clock.runFor(1400)
  await expect(slot.locator('b')).toBeEmpty()
  await expect(slot).toBeDisabled()
  await expect(page.locator('.tray button:enabled')).toHaveCount(7)
  await scans.dispose()
})

for (const reduced of [false, true]) {
  test(`new gem results announce once and follow the winning portrait, reduced motion ${reduced}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await page.addInitScript(() => {
      const animate = Element.prototype.animate
      Element.prototype.animate = function (...args) {
        if (this.matches('.claim, .gem-count')) this.setAttribute('data-cues', String(Number(this.getAttribute('data-cues')) + 1))
        return animate.apply(this, args)
      }
    })
    const state = createGame([defaultTray, defaultTray], six)
    act(state, 1, { type: 'throw', slot: 2 }, six)
    advance(state, 8800, six)
    state.spent[1] = defaultTray.map((_, i) => i)
    await openSaved(page, state)
    const result = page.locator('.gem-announcement')
    await expect(result).toBeEmpty()
    const timeline = await page.locator('#timeline').evaluateHandle(row => [...row.children])
    await page.clock.runFor(1600)
    expect(await timeline.evaluate(gems => gems.length === 6 && gems.every((gem, i) =>
      document.querySelector('#timeline')!.children[i] === gem))).toBe(true)
    await expect(page.locator('#timeline .current')).toHaveCount(1)
    await expect(page.locator('#timeline .current')).toHaveAttribute('aria-label', /^2 ·/)
    await timeline.dispose()
    await expect(result).toHaveText('Round 1, gem 1, CPU claimed it.')
    await expect(page.locator('.claim')).toHaveText('CPU')
    await expect(page.locator('.gem-count')).toHaveText(['0 gems', '1 gem'])
    await expect(page.locator('[data-cues]')).toHaveCount(reduced ? 0 : 2)
    if (!reduced) {
      await expect(page.locator('.claim')).toHaveAttribute('data-cues', '1')
      await expect(page.locator('.theirs .gem-count')).toHaveAttribute('data-cues', '1')
    }
  })
}

test('a short tray swipe cannot spend a die or swallow the next tap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openSaved(page, createGame([defaultTray, defaultTray], six))
  const tray = page.locator('.tray')
  const die = tray.locator('[data-slot="1"]')
  const box = (await die.boundingBox())!
  expect(box.width).toBeGreaterThanOrEqual(44)
  expect(box.height).toBeGreaterThanOrEqual(44)
  await expect(die).toHaveCSS('touch-action', 'pan-x')
  const finger = { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: box.x + 12, clientY: box.y + 20 }
  // Deliberately deliver a compatibility click even after cancellation. A
  // normal browser pan may omit this event, which would mask a regression.
  for (const [pointerType, dx, dy, end] of [
    ['touch', 18, 0, 'pointerup'],
    ['touch', 0, 0, 'pointercancel'],
    ['touch', 0, 18, 'pointerup'],
    ['touch', 9, 9, 'pointerup'],
    ['pen', 18, 0, 'pointerup'],
  ] as const) {
    const start = {...finger, pointerType}
    await die.dispatchEvent('pointerdown', start)
    if (end === 'pointerup') await die.dispatchEvent('pointermove', {
      ...start, clientX: start.clientX + dx, clientY: start.clientY + dy,
    })
    await die.dispatchEvent(end, start)
    await die.dispatchEvent('click', { detail: 1 })
    await expect(tray.locator('.away')).toHaveCount(0)
  }
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await die.tap()
  else await die.click()
  await expect(die).toBeDisabled()
  await expect(tray.locator('.away')).toHaveCount(1)
})

for (const reduced of [true, false]) {
  test('sorting keeps touch targets still and respects reduced motion ' + reduced, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    await page.setViewportSize({ width: 320, height: 568 })
    await openSaved(page, createGame([defaultTray, defaultTray], six))
    const result = await page.locator('#sort-hand').evaluate(button => {
      if (!(button instanceof HTMLButtonElement)) throw new Error("Missing sort button")
      button.click()
      button.click()
      const slots = [...document.querySelectorAll('.tray .slot')]
      const count = (node: Element) => node.getAnimations().filter(a => a.id === 'hand-sort').length
      return slots.map(slot => {
        const tile = slot.querySelector('.tile')!
        const caption = slot.querySelector('small')!
        return [count(slot), count(tile), Number(getComputedStyle(tile).opacity) > .5,
          Number(getComputedStyle(caption).opacity) > .5]
      })
    })
    expect(result).toEqual(Array(8).fill([0, reduced ? 0 : 1, true, true]))
  })
}

test('sorting brings remaining dice into reach and a throw keeps the next tap stable', async ({page}) => {
  await page.setViewportSize({width:320, height:568})
  const state = createGame([defaultTray, defaultTray], six)
  state.spent[0] = [0,1,2,3,4,5]
  state.spent[1] = defaultTray.map((_, slot) => slot)
  advance(state, 3000, six)
  await openSaved(page, state)
  const sort = page.locator('#sort-hand')
  const dice = page.locator('.tray .slot')
  const order = () => dice.evaluateAll(nodes => nodes.map(n => Number(n.getAttribute('data-slot'))))
  await sort.press('Enter')
  expect(await order()).toEqual([6,7,0,1,5,2,3,4])
  await expect(dice.first()).toHaveAccessibleName('Throw water die 1')
  await expect(dice.nth(1)).toBeInViewport({ratio: 1})
  await dice.first().press('End')
  await expect(dice.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(dice.first()).toBeFocused()
  await page.keyboard.press('1')
  await page.clock.runFor(100)
  await expect(dice.first()).toBeDisabled()
  await expect(dice.nth(1)).toBeEnabled()
  expect(await order()).toEqual([6,7,0,1,5,2,3,4])
  await sort.press('Enter')
  expect(await order()).toEqual([0,1,2,3,4,5,6,7])
  await sort.press('Enter')
  await expect(dice.first()).toHaveAccessibleName('Throw grass die 1')
  await expect(dice.first()).toBeInViewport({ratio: 1})
  await expect(dice.first()).toBeEnabled()
  if (process.env.HAND_SHOTS) await page.screenshot({path:'.cache/last153-'+test.info().project.name+'.png'})
})

for (const scene of ['practice','combat']) {
  test(scene + ' tray accepts mouse drags and keyboard navigation without spending dice', async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    await page.emulateMedia({reducedMotion:'reduce'})
    if (scene === 'practice') {
      await page.goto('/')
      await page.locator('#learn').press('Enter')
    } else await openSaved(page, createGame([defaultTray, defaultTray], six))
    const tray = page.locator(scene === 'practice' ? '.tutorial-tray' : '.tray')
    const dice = tray.locator('button[data-slot]')
    await expect(dice.first()).toBeEnabled()
    const box = (await dice.nth(4).boundingBox())!
    await page.mouse.move(box.x+18,box.y+18)
    await page.mouse.down()
    await page.mouse.move(box.x-100,box.y+18,{steps:10})
    await page.mouse.up()
    await expect.poll(() => tray.evaluate(t => t.scrollLeft)).toBeGreaterThan(10)
    await expect(tray).not.toHaveClass(/dragging/)
    await expect(tray.locator('button:enabled')).toHaveCount(8)
    await dice.last().focus()
    await page.keyboard.press('Home')
    await expect(dice.first()).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(dice.nth(1)).toBeFocused()
    await page.keyboard.press('End')
    await expect(dice.last()).toBeFocused()
    await expect(dice.last()).toBeInViewport({ratio:.95})
    await page.keyboard.press('Enter')
    await expect(dice.last()).toBeDisabled()
  })
}

test('keyboard throws keep focus in the sorted hand without repeating a held Enter', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const state = createGame([defaultTray, defaultTray], six)
  state.spent[0] = [0,1,2,3,4]
  await openSaved(page,state)
  await page.locator('#sort-hand').press('Enter')
  const dice = page.locator('.tray .slot')
  await dice.nth(1).focus()
  await page.keyboard.down('Enter')
  await expect(dice.nth(1)).toBeDisabled()
  await expect(dice.nth(2)).toBeFocused({timeout:1500})
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  await expect(dice.nth(2)).toBeEnabled()
  await page.keyboard.press('Space')
  await expect(dice.nth(2)).toBeDisabled()
  await expect(dice.first()).toBeFocused()
})
