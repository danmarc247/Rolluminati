import { capturePath } from '../scripts/portraits'
import { voidPosition } from './void-position'
import { test, expect, type Page } from '@playwright/test'
import { createGame, act, advance } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray, type State } from '../src/types'

test('the opening arrow and usable items share one local Hints switch', async ({ page }) => {
  test.setTimeout(50000)
  await page.setViewportSize({ width: 390, height: 844 })
  const six = () => 0.99
  const state = createGame([defaultTray, defaultTray], six, [['potion', 'feather'], []])
  state.hp[0] = 32
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2100, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  const saved = JSON.stringify({ state, cast: [0, 1], level: 'easy' })
  await page.addInitScript(
    ({ key, saved }) => {
      localStorage.setItem(key, saved)
    },
    { key: soloSaveKey, saved },
  )
  await page.goto('/')
  const press = async (selector: string) => page.locator(selector).press('Enter')
  const hints = page.getByRole('switch', { name: 'Hints', exact: true })
  await press('#settings')
  await expect(hints).toBeChecked()
  await hints.press('Enter')
  await page.reload()
  await press('#settings')
  await expect(hints).not.toBeChecked()
  await press('#done')
  await press('#solo')
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await press('#continue')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  // Countdown and combat run in separate frame callbacks. Wait for combat time before measuring.
  await page.clock.runFor(550)
  const potion = page.locator('#items [data-item=potion]')
  const arrow = page.locator('.suggestion')
  await expect(potion).not.toHaveClass(/recommended/)
  await expect(arrow).toHaveCount(0)
  await expect(page.locator('.counter-recipient')).toHaveCount(0)
  await press('#table-menu')
  await press('#options')
  await hints.press('Enter')
  await press('#done')
  await press('#resume')
  await page.clock.fastForward(120)
  await expect(potion).toHaveClass(/recommended/)
  await expect(page.locator('#items [data-item=feather] small')).toHaveText('Automatic')
  await expect(page.locator('.fire .suggestion')).toBeVisible()
  const target = page.locator('.counter-recipient')
  await expect(target).toHaveCount(1)
  for (const [locator, pseudo] of [[target, '::after'], [potion, '::before'], [potion, '::after']] as const) {
    const symmetric = await locator.evaluate((node, pseudo) => {
      const css = getComputedStyle(node, pseudo)
      return css.left === css.right && css.top === css.bottom && css.borderStyle !== 'dashed' &&
        new Set([css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius]).size === 1
    }, pseudo)
    expect(symmetric).toBe(true)
  }
  await expect(target).toHaveCSS('pointer-events', 'none', {pseudo:'after'})
  await expect(target).toHaveCSS('border-top-width', '0px', {pseudo:'after'})
  await expect(target).toHaveCSS('box-shadow', /19px/, {pseudo:'after'})
  await expect(target).toHaveAccessibleName('grass 6')
  await expect(target).toHaveAccessibleDescription(/seconds remaining/)
  await expect(target).toHaveAttribute('aria-details', 'opening-tip')
  await expect(arrow).toHaveCSS('pointer-events', 'none')
  await expect(page.locator('.opening-note')).toHaveText('Fire counters Grass.')
  if (process.env.HINT_CAPTURE)
    await page.screenshot({ path: '.cache/hints-' + test.info().project.name + '.png' })
  await press('#light')
  await expect(page.locator('.board')).toHaveAttribute('data-light', 'day')
  await expect(target).toHaveCSS('box-shadow', /117, 238, 217/, {pseudo:'after'})
  if (process.env.HINT_CAPTURE)
    await page.screenshot({path: '.cache/hints-day-' + test.info().project.name + '.png'})
  await potion.press('Enter')
  await expect(page.locator('.fighter.mine > b')).toHaveText('52 HP')
  await press('.slot[data-slot="1"]')
  await page.clock.fastForward(160)
  await expect(arrow).toHaveCount(0)
  await expect(page.locator('.opening-note')).toBeEmpty()
  await expect(target).toHaveCount(0)
  await page.clock.runFor(450)
  await expect(target).toHaveAccessibleName('grass 6')
  await expect(target).toHaveAccessibleDescription(/seconds remaining/)
  await expect(target).toHaveAttribute('aria-details', 'opening-tip')
  await expect(page.locator('#opening-tip')).toHaveText('Your Fire → their Grass −1')
  await expect(page.locator('.suggestion')).toHaveCount(0)
  await page.clock.runFor(850)
  await expect(page.getByRole('img', { name: 'grass 5' })).toBeVisible()
  await expect(page.locator('.theirs .contact-loss')).toHaveText('−1')
  await expect(page.locator('.mine .contact-origin')).toHaveCount(1)
  await expect(page.locator('#flash')).toHaveText('Your Fire → their Grass 6→5')
  await expect(page.locator('.lane .element-tag:visible')).toHaveCount(2)
  if (process.env.HINT_CAPTURE)
    await page.screenshot({ path: '.cache/contact-' + test.info().project.name + '.png' })
  await page.clock.runFor(1500)
  await expect(page.locator('.contact-loss, .contact-origin')).toHaveCount(0)
})

test('a secured gem recommends saving dice without marking or locking a slot', async ({ page }) => {
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 0, { type: 'throw', slot: 0 }, six)
  advance(state, 6300, six)
  await page.addInitScript(
    ({ key, snapshot }) => localStorage.setItem(key, snapshot),
    { key: soloSaveKey, snapshot: JSON.stringify({ state, cast: [0, 1], level: 'easy' }) },
  )
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
  await page.clock.runFor(250)
  const advice = page.locator('.opening-note.wait-note')
  await expect(advice).toHaveText('Gem secured. Save your dice.')
  await expect(advice).toHaveCSS('pointer-events', 'none')
  await expect(page.locator('.suggestion')).toHaveCount(0)
  const spare = page.locator('.slot[data-slot="1"]')
  await expect(spare).toBeEnabled()
  await spare.press('Enter')
  await page.clock.runFor(100)
  await expect(advice).toHaveCount(0)
})

async function resumeCounter(page: Page, state: State) {
  await page.addInitScript(
    ({ key, snapshot }) => localStorage.setItem(key, snapshot),
    { key: soloSaveKey, snapshot: JSON.stringify({ state, cast: [0, 1], level: 'easy' }) },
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
}

test('the counter guide follows a clipped die without taking control of the tray', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const six = () => .99
  const state = createGame([['ground','electric','grass','ground','electric','generic','grass','fire'], defaultTray], six)
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2600, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(250)
  const note = page.locator('#opening-tip')
  const tray = page.locator('.tray')
  const fire = tray.locator('[data-slot="7"]')
  await expect(note).toHaveText('Fire counters Grass. Swipe left.')
  const arrowDirections = () => note.evaluate(el => ['::before', '::after'].map(
    tip => getComputedStyle(el, tip).scale.startsWith('-') ? 'left' : 'right',
  ))
  await expect(note).toHaveAttribute('data-swipe', 'left')
  await expect.poll(arrowDirections).toEqual(['left', 'left'])
  expect(await tray.evaluate(el => el.scrollLeft)).toBe(0)
  await tray.evaluate(el => { el.scrollLeft = el.scrollWidth })
  await page.clock.runFor(100)
  await expect(note).toHaveText('Fire counters Grass.')
  await expect(note).not.toHaveAttribute('data-swipe')
  await expect(fire).toHaveClass(/mark-left/)
  await page.locator('#sort-hand').press('Enter')
  await page.clock.runFor(100)
  await expect(fire).not.toHaveClass(/mark-left/)
  await tray.evaluate(el => { el.scrollLeft = el.scrollWidth })
  await page.clock.runFor(150)
  await expect(note).toHaveText('Fire counters Grass. Swipe right.')
  await expect(note).toHaveAttribute('data-swipe', 'right')
  await page.clock.runFor(450)
  await expect.poll(arrowDirections).toEqual(['right', 'right'])
  await expect(note).toBeInViewport({ ratio: 1 })
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/swipe-'+test.info().project.name+'.png'})
  await tray.evaluate(el => { el.scrollLeft = 0 })
  await page.clock.runFor(150)
  await expect(note).not.toHaveAttribute('data-swipe')
  await expect(fire.locator('.suggestion')).toBeInViewport({ratio: .95})
  await expect(tray.locator('.away')).toHaveCount(0)
  await page.locator('#sort-hand').press('Enter')
  await expect(note).toHaveText('Fire counters Grass. Swipe left.')
})

test('a rival throw identifies the player die it will weaken before contact', async ({page}) => {
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 0, { type: 'throw', slot: 2 }, six)
  advance(state, 2700, six)
  act(state, 1, { type: 'throw', slot: 1 }, six)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(100)
  await expect(page.locator('#opening-tip')).toHaveText('Their Fire → your Grass −1')
  await expect(page.locator('.mine .counter-recipient')).toHaveAccessibleName('grass 6')
  await expect(page.locator('.tray .suggestion')).toHaveCount(0)
  await page.clock.runFor(800)
  await expect(page.locator('.mine .landing')).toHaveAccessibleName('grass 5')
  await expect(page.locator('.mine .counter-recipient')).toHaveCount(0)
})

test('an incoming weak die retains its warning without lighting an empty landing spot', async ({page}) => {
  const six = () => .99
  const state = createGame([defaultTray,defaultTray],six)
  act(state, 1, {type:'throw', slot:1}, six)
  advance(state, 2700, six)
  act(state, 0, {type:'throw', slot:2}, six)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(100)
  await expect(page.locator('#opening-tip')).toHaveText('Their Fire → your Grass −1')
  await expect(page.locator('.mine .in-air .counter-recipient')).toHaveAttribute('aria-details','opening-tip')
  await expect(page.locator('.theirs .counter-recipient')).toHaveCount(0)
  const halo = page.locator('.mine .counter-recipient')
  await expect(halo).toBeInViewport()
  for (const delay of [0, 250, 250]) {
    if (delay) await page.clock.runFor(delay)
    expect(await halo.evaluate(node => {
      const css = getComputedStyle(node, '::after')
      return [css.content, css.boxShadow, css.animationName]
    })).toEqual(['none', 'none', 'none'])
  }
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/incoming-'+test.info().project.name+'.png'})
  await page.clock.runFor(300)
  await expect(page.locator('.mine .landing')).toHaveAccessibleName('grass 5')
  await expect(page.locator('.mine .landing .contact-loss')).toHaveCount(1)
  await expect(page.locator('.mine .landing')).not.toHaveAttribute('aria-details','opening-tip')
})

test('a full tray gets a timing hint instead of a counter after the gem is lost', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray,defaultTray],six)
  act(state, 1, {type:'throw', slot:2}, six)
  advance(state, 6200, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  const note = page.locator('#opening-tip')
  await expect(note).toHaveText('Save a die for the next gem.')
  await expect(page.locator('.suggestion, .counter-recipient')).toHaveCount(0)
  await expect(page.locator('.tray button:enabled')).toHaveCount(8)
  await expect(note).toBeInViewport({ratio:1})
  await page.clock.runFor(3900)
  await expect(page.locator('#gem-label')).toHaveText('Gem 2 of 6')
  // Grass is still present but will expire before Fire can reach it.
  await expect(note).toBeEmpty()
  await expect(page.locator('.counter-recipient')).toHaveCount(0)
})

for (const leader of [0,1] as const) {
  test('last gem hints respect the redeal with side '+leader+' leading', async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const six = () => .99
    const state = createGame([defaultTray,defaultTray],six)
    advance(state, 50000, six)
    act(state, leader, {type:'throw', slot:2}, six)
    advance(state, 7000, six)
    state.spent[1] = defaultTray.map((_, i) => i)
    await resumeCounter(page, state)
    const note = page.locator('#opening-tip')
    await expect(note).toHaveText(leader === 0 ? 'Your gem. More time adds power.' : 'Their gem. Limit their time.')
    await expect(note).toBeInViewport({ratio:1})
    await page.locator('#light').press('Enter')
    await page.clock.runFor(1750)
    await expect(note).toHaveText('New throws won’t land in time.')
    await expect(page.locator('.suggestion')).toHaveCount(0)
    await expect(page.locator('.tray button:enabled').first()).toBeEnabled()
    await expect(note).toBeInViewport({ratio:1})
    if (leader === 0) {
      const life = await page.locator('.mine .life').boundingBox()
      const band = await note.boundingBox()
      expect(life!.y + life!.height + 1).toBeLessThanOrEqual(band!.y)
    }
    if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/last-'+leader+'-'+test.info().project.name+'.png'})
  })
}

test('a visible duplicate takes the counter arrow without a needless swipe', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const six = () => .99
  const state = createGame([['fire','water','grass','ground','electric','generic','grass','fire'], defaultTray], six)
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 2600, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  const tray = page.locator('.tray')
  for (const slot of [0, 7, 0]) {
    await tray.evaluate((node, end) => { node.scrollLeft = end ? node.scrollWidth : 0 }, slot)
    await page.clock.runFor(150)
    await expect(page.locator('#opening-tip')).toHaveText('Fire counters Grass.')
    const marked = tray.locator('[aria-describedby="opening-tip"]')
    await expect(marked).toHaveAttribute('data-slot', String(slot))
    await expect(marked).toHaveClass(/counter/)
    await expect(marked.locator('.suggestion')).toBeInViewport({ ratio: .95 })
    await expect(tray.locator('.suggestion')).toHaveCount(1)
  }
})

test('steady counter and item cues reuse the live board without selector scans', async ({page}) => {
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six, [['potion'], []])
  state.hp[0] = 38
  act(state, 1, { type: 'throw', slot: 2 }, six)
  advance(state, 3000, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  const target = page.locator('.lane.theirs .counter-recipient')
  const potion = page.locator('#items .recommended')
  await expect(target).toHaveCount(1)
  await expect(potion).toHaveCount(1)
  const reads = await page.evaluateHandle(() => {
    let count = 0
    for (const root of document.querySelectorAll('.zone, #items')) {
      const query = root.querySelector.bind(root)
      root.querySelector = ((selector: string) => {
        if (selector.includes('landing') || selector.includes('data-item')) count++
        return query(selector)
      }) as typeof root.querySelector
    }
    return () => count
  })
  const before = await page.locator('.dial b').textContent()
  await page.clock.runFor(600)
  await expect(page.locator('.dial b')).not.toHaveText(before!)
  await expect(target).toHaveCount(1)
  await expect(potion).toHaveCount(1)
  expect(await reads.evaluate(read => read())).toBe(0)
  await reads.dispose()
  await potion.press('Enter')
  await page.clock.runFor(100)
  await expect(potion).toHaveCount(0)
  await expect(target).toHaveCount(1)
})

test('two available Charms guide the player to the shorter reserve without locking either choice', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six, [['charm','charm'], []])
  state.charmReserve = [[2,1], []]
  advance(state, 2600, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(250)
  const choices = page.locator('#items [data-item="charm"]')
  await expect(choices).toHaveCount(2)
  await expect(choices.first()).toBeEnabled()
  await expect(choices.last()).toBeEnabled()
  await expect(choices.last()).toHaveClass(/recommended/)
  await expect(choices.first()).not.toHaveClass(/recommended/)
  await choices.first().press('Enter')
  await page.clock.runFor(100)
  await expect(choices.first().locator('small')).toHaveText('2 left')
  await expect(choices.last().locator('small')).toHaveText('In reserve')
  await expect(page.locator('#items .recommended')).toHaveCount(0)
})

for (const day of [false, true]) {
  test('silver glow ends at landing and its explanation yields to the next throw, day ' + day, async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const six = () => .99
    const state = createGame([defaultTray, defaultTray], six)
    state.trays[1][0] = 'generic'
    for (const slot of [2,0]) {
      act(state, 1, {type:'throw', slot}, six)
      advance(state, 1300, six)
    }
    act(state, 0, {type:'throw', slot:1}, six)
    advance(state, 550, six)
    state.spent[1] = defaultTray.map((_, i) => i)
    await resumeCounter(page, state)
    if (day) await page.locator('#light').press('Enter')
    await page.clock.runFor(100)
    const note = page.locator('#opening-tip')
    await expect(note).toHaveText('Silver shields their Grass from your Fire.')
    await expect(note).toBeInViewport({ratio:1})
    await expect(page.locator('.theirs .silver-shield')).toHaveAccessibleName('generic 6')
    await expect(page.locator('.counter-recipient, .suggestion')).toHaveCount(0)
    if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/block-'+day+'-'+test.info().project.name+'.png'})
    await page.clock.runFor(800)
    await expect(note).toHaveText('Silver shields their Grass from your Fire.')
    await expect(page.locator('.silver-shield')).toHaveCount(0)
    await expect(page.locator('.theirs .grass .landing')).toHaveAccessibleName('grass 6')
    await page.clock.runFor(600)
    await expect(note).toContainText('Silver')
    if (day) {
      await page.locator('.tray [data-slot="0"]').press('Enter')
      await page.clock.runFor(100)
    } else {
      await page.clock.runFor(570)
      await expect(note).toHaveClass(/shield-fade/)
      await page.clock.runFor(350)
    }
    await expect(note).not.toContainText('Silver')
    await expect(note).not.toHaveClass(/shield-fade/)
  })
}

test('a late silver explanation cannot spill into the next gem', async ({page}) => {
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  state.trays[1][0] = 'generic'
  // Keep the gem contested through the final sample so a decided-gem
  // hint cannot clear the message before the boundary under test.
  advance(state, 4300, six)
  act(state, 0, {type:'throw', slot:2}, six)
  advance(state, 1300, six)
  for (const slot of [2,0]) {
    act(state, 1, {type:'throw', slot}, six)
    advance(state, 1300, six)
  }
  act(state, 0, {type:'throw', slot:1}, six)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  const note = page.locator('#opening-tip')
  await page.clock.runFor(100)
  await expect(note).toContainText('Silver')
  await page.clock.runFor(800)
  await expect(page.locator('.silver-shield')).toHaveCount(0)
  await expect(note).toContainText('Silver')
  await page.clock.runFor(550)
  await expect(note).not.toContainText('Silver')
  await expect(page.locator('.silver-shield, .shield-fade')).toHaveCount(0)
})

test('two potions preview actual healing and update the surviving button in place', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six, [['potion','potion'],[]])
  state.hp[0] = 79
  advance(state, 3000, six)
  await resumeCounter(page, state)
  const buttons = page.locator('#items [data-item=potion]')
  await expect(buttons.locator('small')).toHaveText(['Tap +20 HP','Tap +20 HP'])
  const first = await buttons.first().elementHandle()
  await buttons.last().press('Enter')
  await page.clock.runFor(100)
  await expect(buttons).toHaveCount(1)
  await expect(buttons).toHaveAccessibleDescription(/Restore 1 HP now/)
  await expect(buttons.locator('small')).toHaveText('Tap +1 HP')
  expect(await first!.evaluate(node => node.isConnected)).toBe(true)
  await buttons.press('Enter')
  await page.clock.runFor(100)
  await expect(buttons).toHaveCount(0)
  await expect(page.locator('.fighter.mine')).toContainText('100 HP')
})

for (const reduced of [false, true]) {
  test('a hit interrupts potion light and updates both health meters, reduced ' + reduced, async ({page}) => {
    await page.emulateMedia({reducedMotion: reduced ? 'reduce' : 'no-preference'})
    await page.setViewportSize({width:390,height:844})
    const six = () => .99
    const state = createGame([defaultTray, defaultTray], six, [['potion'],[]])
    state.hp[0] = 92
    state.gems[0].reward = 'damage'
    act(state, 1, {type:'throw', slot:1}, six)
    advance(state, 9100, six)
    state.spent[1] = defaultTray.map((_, i) => i)
    await resumeCounter(page, state)
    if (process.env.HINT_CAPTURE) await page.waitForTimeout(2100)
    const meter = page.getByRole('meter', {name:'Your health'})
    const rival = page.getByRole('meter', {name:'Rival health'})
    await expect(meter).toHaveAttribute('aria-valuenow','92')
    await expect(rival).toHaveAttribute('aria-valuenow','100')
    await page.locator('#items [data-item=potion]').press('Enter')
    await page.clock.runFor(100)
    await expect(meter).toHaveAttribute('aria-valuenow','100')
    const gain = page.locator('.mine .faces em')
    const effects = () => page.locator('.fighter.mine').evaluate(node =>
      node.getAnimations({subtree:true}).filter(a => a.id.startsWith('health-')).map(a => a.id).sort())
    if (!reduced) {
      await expect(gain).toHaveText('+8')
      await expect(gain).toHaveAttribute('aria-hidden','true')
      expect(await effects()).toEqual(['health-gain','health-light'])
      if (process.env.HINT_CAPTURE) {
        await gain.evaluate(node => node.getAnimations().forEach(a => { a.pause(); a.currentTime = 600 }))
        await page.screenshot({path:'.cache/gain-'+test.info().project.name+'.png'})
      }
    } else expect(await effects()).toEqual([])
    await page.clock.runFor(1000)
    await expect(meter).toHaveAttribute('aria-valuenow','77')
    await expect(gain).toHaveText('−23')
    await expect(gain).not.toHaveClass(/recovery/)
    expect(await effects()).toEqual([])
  })
}

test('a healing gem shows its capped gain on the rival while the player takes damage', async ({page}) => {
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:390,height:844})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  state.hp[1] = 94
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  act(state, 1, {type:'throw', slot:1}, six)
  advance(state, 9100, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (...args) {
      const fx = animate.apply(this, args)
      if (fx.id === 'tally-change') {
        fx.pause()
        fx.currentTime = 0
      }
      return fx
    }
  })
  await resumeCounter(page, state)
  await page.locator('#light').press('Enter')
  if (process.env.HINT_CAPTURE) await page.waitForTimeout(3800)
  await page.clock.runFor(950)
  await expect(page.locator('.theirs .faces em')).toHaveText('+6')
  await expect(page.locator('.mine .faces em')).toHaveText('−23')
  await expect(page.getByRole('meter',{name:'Rival health'})).toHaveAttribute('aria-valuenow','100')
  const clear = await page.locator('.faces em').evaluateAll(nodes => nodes.every(node =>
    node.getBoundingClientRect().bottom <= node.parentElement!.querySelector('.gem-count')!.getBoundingClientRect().top))
  expect(clear).toBe(true)
  const lead = page.locator('#lead')
  const flash = page.locator('#flash')
  await expect(page.locator('.word-echo')).toHaveCount(0)
  await expect(page.locator('#reward')).toHaveText('Damage')
  await expect(lead).toHaveCSS('opacity', '0')
  await flash.evaluate(node => {
    const call = node.getAnimations()[0]
    call.pause()
    call.currentTime = 740
  })
  await expect(flash).toHaveCSS('opacity', '1')
  await page.clock.runFor(1600)
  await expect(lead).toHaveCSS('opacity', '0')
  await expect(page.locator('.total.theirs b')).toHaveText('0')
  const readable = await page.locator('.total.theirs b, .fighter > b').evaluateAll(nodes =>
    nodes.map(node => {
      const tally = node.getAnimations().find(a => a.id === 'tally-change')
      return tally && [0, 60, 115, 240, 359].every(ms => {
        tally.currentTime = ms
        return getComputedStyle(node).opacity === '1'
      })
    }))
  expect(readable).toEqual([true, true, true])
  if (process.env.HINT_CAPTURE) {
    await page.locator('.faces em').evaluateAll(nodes => nodes.forEach(node =>
      node.getAnimations().forEach(a => { a.pause(); a.currentTime = 600 })))
    await page.screenshot({path:'.cache/gem-gain-'+test.info().project.name+'.png'})
  }
  await flash.evaluate(node => node.getAnimations()[0].finish())
  await expect(flash).toHaveCSS('opacity', '0')
  await expect(lead).toHaveCSS('opacity', '1')

})

for (const incoming of [false, true]) {
  test(`last pip explains removal of ${incoming ? 'incoming' : 'settled'} Grass on a narrow phone`, async ({page}) => {
    await page.setViewportSize({width:320, height:568})
    const one = () => 0.01
    const state = createGame([defaultTray, defaultTray], one)
    act(state, incoming ? 1 : 0, {type:'throw', slot:incoming ? 1 : 2}, one)
    advance(state, 2700, one)
    act(state, incoming ? 0 : 1, {type:'throw', slot:incoming ? 2 : 1}, one)
    advance(state, 550, one)
    state.spent[1] = defaultTray.map((_, i) => i)
    await resumeCounter(page, state)
    await page.clock.runFor(100)
    await expect(page.locator('#opening-tip')).toHaveText('Their Fire removes your Grass')
    await expect(page.locator('.mine .counter-recipient')).toHaveCount(1)
    await page.clock.runFor(800)
    await expect(page.locator('.mine .landing')).toHaveCount(0)
    const result = page.locator('#flash')
    await expect(result).toHaveText('Their Fire removed your Grass')
    expect(await result.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/last-pip-'+test.info().project.name+'.png'})
  })
}

test('the same Grass die stays lit across a gem change until Fire lands', async ({page}) => {
  await page.setViewportSize({width:375, height:667})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  advance(state, 4500, six)
  act(state, 1, {type:'throw', slot:2}, six)
  advance(state, 4500, six)
  act(state, 0, {type:'throw', slot:1}, six)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(100)
  const target = page.locator('.theirs .counter-recipient')
  await expect(target).toHaveAccessibleName('grass 6')
  const original = await target.elementHandle()
  await page.clock.runFor(450)
  await expect(page.locator('.theirs .gem-count')).toHaveText('1 gem')
  await expect(page.locator('#opening-tip')).toHaveText('Your Fire → their Grass −1')
  expect(await target.evaluate((node, before) => node === before, original)).toBe(true)
  await page.clock.runFor(300)
  await expect(page.locator('.theirs .landing')).toHaveAccessibleName('grass 5')
  await expect(page.locator('.theirs .contact-loss')).toHaveText('−1')
})

test('a lethal reversal points to Void even with just two dice in play', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const state = voidPosition(0)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  const item = page.locator('#items [data-item="void"]')
  await expect(item).toHaveAccessibleDescription('Void prevents a fatal tie.')
  await expect(item).toHaveClass(/recommended/)
  await expect(page.locator('.suggestion')).toHaveCount(0)
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/void-save-'+test.info().project.name+'.png'})
  await page.clock.runFor(650)
  await expect(item).not.toHaveAttribute('aria-describedby', 'opening-tip')
  await expect(item).not.toHaveClass(/recommended/)
  await expect(item).toContainText('Too late')
  await expect(item).toBeEnabled()
})

test('two matching enemy dice identify the numbered target on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const six = () => .99
  const state = createGame([['ground','electric','grass','ground','electric','generic','grass','fire'], defaultTray], six)
  for (const slot of [2, 7]) {
    act(state, 1, { type: 'throw', slot }, six)
    advance(state, state.rolling!.duration, six)
  }
  // The earlier copy leaves during the result, after the second die is hit.
  state.dice[0].expires = state.elapsed + 2650
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(730)
  const note = page.locator('#opening-tip')
  const target = page.locator('.theirs .spot:has(.counter-recipient)')
  await expect(target).toHaveAttribute('data-order', '2')
  await expect(target).toHaveAttribute('title', 'Roll 2, grass 6')
  await expect(target.locator('.landing')).toHaveAccessibleDescription(/^Roll 2, .*seconds remaining/)
  await expect(note).toHaveText('Fire → Grass #2 −1. Swipe left.')
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/pair-'+test.info().project.name+'.png'})
  await page.locator('.tray [data-slot="7"]').press('Enter')
  await page.clock.runFor(720)
  await expect(note).toHaveText('Your Fire → their Grass #2 −1')
  await expect(target).toHaveAttribute('data-order', '2')
  await page.clock.runFor(780)
  await expect(page.locator('.theirs .landing').first()).toHaveAccessibleName('grass 6')
  await expect(page.locator('#flash')).toHaveText('Your Fire → their Grass #2 · 6→5')
  await page.clock.runFor(200)
  await expect(page.locator('#flash')).toHaveCSS('opacity', '1')
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/impact-'+test.info().project.name+'.png'})
  await expect(page.locator('.theirs .landing').last()).toHaveAccessibleName('grass 5')
  await page.clock.runFor(520)
  await expect(page.locator('.theirs .landing')).toHaveCount(1)
  await expect(page.locator('#flash')).toHaveText('Your Fire → their Grass 6→5')
  await expect(page.locator('.theirs .spot')).toHaveAttribute('title', 'grass 5')
  await expect(page.locator('.theirs .landing')).toHaveAccessibleDescription(/^\d+ seconds remaining$/)
})

test('holding a lead replaces the second Fire prompt without disabling the throw', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  act(state, 1, {type:'throw', slot:2}, six)
  advance(state, 2700, six)
  act(state, 0, {type:'throw', slot:1}, six)
  advance(state, 1300, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(250)
  await expect(page.locator('#opening-tip')).toHaveText('Keep Fire for a reply.')
  await expect(page.locator('.suggestion, .counter-recipient')).toHaveCount(0)
  const fire = page.locator('.tray [data-slot="5"]')
  await expect(fire).toBeEnabled()
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/hold-'+test.info().project.name+'.png'})
  await fire.press('Enter')
  await page.clock.runFor(700)
  await expect(page.locator('#opening-tip')).toHaveText('Your Fire → their Grass −1')
})

test('a live lead in the undecided sixth gem explains the redeal instead of saving a counter', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  advance(state, 50000, six)
  act(state, 1, {type:'throw', slot:2}, six)
  advance(state, 2800, six)
  act(state, 0, {type:'throw', slot:1}, six)
  advance(state, 1300, six)
  expect(state.gems[5].control[1]).toBeGreaterThan(state.gems[5].control[0])
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(250)
  const note = page.locator('#opening-tip')
  await expect(note).toHaveText('Fresh dice next round.')
  await expect(page.locator('.suggestion')).toHaveCount(0)
  await expect(page.locator('.tray [data-slot="5"]')).toBeEnabled()
  const gap = await note.evaluate(node => node.getBoundingClientRect().top -
    document.querySelector('.mine .life-seconds')!.getBoundingClientRect().bottom)
  expect(gap).toBeGreaterThan(0)
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/redeal-'+test.info().project.name+'.png'})
  await page.clock.runFor(4400)
  await expect(note).toHaveText('New throws won’t land in time.')
})

for (const holder of [0, 1] as const) {
  test('the zone and the time lead can belong to different players, holder ' + holder, async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const six = () => .99
    const state = createGame([defaultTray, defaultTray], six)
    act(state, holder === 0 ? 1 : 0, {type:'throw', slot:2}, six)
    advance(state, 2800, six)
    act(state, holder, {type:'throw', slot:1}, six)
    advance(state, 1300, six)
    state.spent[1] = defaultTray.map((_, slot) => slot)
    await resumeCounter(page, state)
    const lead = page.locator('#lead')
    await expect(lead).toHaveText(holder === 0
      ? 'You control · Corbeau leads on time'
      : 'Corbeau controls · You lead on time')
    await expect(lead).toBeInViewport({ratio:1})
    expect(await lead.evaluate(node => node.scrollWidth <= node.clientWidth &&
      node.clientHeight < 1.5 * parseFloat(getComputedStyle(node).lineHeight))).toBe(true)
    if (holder === 1) await page.locator('#light').press('Enter')
    await page.clock.runFor(300)
    if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/split-'+holder+'-'+test.info().project.name+'.png'})
    await page.clock.runFor(3800)
    await expect(lead).toHaveText(holder === 0 ? 'You control the zone' : 'Corbeau controls the zone')
  })
}

for (const first of [0, 1] as const) {
  test('equal pips preserve the time leader on a neutral field, first throw ' + first, async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const six = () => .99
    const state = createGame([defaultTray, defaultTray], six)
    act(state, first, {type:'throw', slot:0}, six)
    advance(state, 1500, six)
    act(state, first === 0 ? 1 : 0, {type:'throw', slot:0}, six)
    advance(state, 1300, six)
    state.spent[1] = defaultTray.map((_, slot) => slot)
    await resumeCounter(page, state)
    if (first === 1) await page.locator('#light').press('Enter')
    await page.clock.runFor(1500)
    await expect(page.locator('.zone')).toHaveAttribute('data-control','neutral')
    const lead = page.locator('#lead')
    await expect(lead).toHaveText(first === 0 ? 'Dice tied · You lead on time' : 'Dice tied · Corbeau leads on time')
    await expect(page.locator('.total.mine span')).toHaveText(first === 0 ? '2 s' : '0 s')
    await expect(page.locator('.total.theirs span')).toHaveText(first === 1 ? '2 s' : '0 s')
    expect(await lead.evaluate(node => node.scrollWidth <= node.clientWidth &&
      node.clientHeight < 1.5 * parseFloat(getComputedStyle(node).lineHeight))).toBe(true)
    if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/neutral-'+first+'-'+test.info().project.name+'.png'})
    await page.clock.runFor(5900)
    await expect(lead).toHaveText('Dice tied · No time gained')
  })
}

test('Void clears the dice while the banked time remains visible until the next gem', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six, [['void'], []])
  act(state, 1, {type:'throw', slot:0}, six)
  advance(state, 2400, six)
  expect(act(state, 0, {type:'use', slot:0}, six)).toBe(true)
  advance(state, 1300, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(250)
  await expect(page.locator('.landing')).toHaveCount(0)
  await expect(page.locator('#lead')).toHaveText('Zone empty · Corbeau leads on time')
  await expect(page.locator('.total.theirs span')).toHaveText('3 s')
  await page.clock.runFor(6350)
  await expect(page.locator('#lead')).toHaveText('Tap a die to throw')
})

test('Silver names the protected hand even if the other side threw the shield', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  state.trays[1][0] = 'generic'
  state.trays[0][5] = 'electric'
  for (const [side,slot] of [[0,4],[0,5],[1,0]] as const) {
    expect(act(state, side, {type:'throw', slot}, six)).toBe(true)
    advance(state, 1300, six)
  }
  expect(act(state, 1, {type:'throw', slot:3}, six)).toBe(true)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.clock.runFor(100)
  const note = page.locator('#opening-tip')
  await expect(note).toHaveText('Silver shields your Electric #2 from their Ground.')
  await expect(note).toBeInViewport({ratio:1})
  await expect(page.locator('.theirs .silver-shield')).toHaveCount(1)
  expect(await note.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  const top = (await note.boundingBox())!.y
  const bottom = await page.locator('.mine .life-seconds').evaluateAll(nodes =>
    Math.max(...nodes.map(node => node.getBoundingClientRect().bottom)))
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/shield194-'+test.info().project.name+'.png'})
  expect(top).toBeGreaterThan(bottom)
})

test('Silver follows the protected die when an older copy expires during the explanation', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  state.trays[1][0] = 'generic'
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  advance(state, 2000, six)
  for (const slot of [2,7,0]) {
    expect(act(state, 1, {type:'throw', slot}, six)).toBe(true)
    advance(state, 1300, six)
  }
  // Fire lands at 12.6s. The older Grass expires at 13.3s and the
  // protected copy lasts through the end of the explanation at 14.1s.
  advance(state, 11300 - state.elapsed, six)
  expect(act(state, 0, {type:'throw', slot:1}, six)).toBe(true)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  const note = page.locator('#opening-tip')
  const grass = page.locator('.theirs .spot.grass')
  await page.clock.runFor(950)
  await expect(grass).toHaveCount(2)
  await expect(note).toHaveText('Silver shields their Grass #2 from your Fire.')
  await page.clock.runFor(750)
  await expect(grass).toHaveCount(1)
  await expect(grass).toHaveAttribute('data-order','1')
  await expect(note).toHaveText('Silver shields their Grass from your Fire.', {timeout: 750})
  await page.clock.runFor(750)
  await expect(note).toBeEmpty()
})

test('Silver stays readable across a scoring boundary when the throw lands on it', async ({page}) => {
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  state.trays[1][0] = 'generic'
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  advance(state, 3000, six)
  for (const slot of [2,0]) {
    expect(act(state, 1, {type:'throw', slot}, six)).toBe(true)
    advance(state, 1300, six)
  }
  advance(state, 8700 - state.elapsed, six)
  expect(act(state, 0, {type:'throw', slot:1}, six)).toBe(true)
  advance(state, 550, six)
  expect(state.elapsed + state.rolling!.remain).toBe(10000)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  const note = page.locator('#opening-tip')
  await page.clock.runFor(500)
  await expect(note).toContainText('Silver')
  await expect(note).not.toHaveClass(/shield-fade/)
  await page.clock.runFor(600)
  await expect(page.locator('.theirs .gem-count')).toHaveText('1 gem')
  await expect(page.locator('.silver-shield')).toHaveCount(0)
  await expect(note).toHaveText('Silver shields their Grass from your Fire.')
  await page.clock.runFor(1400)
  await expect(note).not.toContainText('Silver')
})

test('two matching counter dice identify which one weakens the incoming roll', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray,defaultTray],six)
  for (const slot of [1,5]) {
    expect(act(state, 1, {type:'throw', slot}, six)).toBe(true)
    advance(state, 1300, six)
  }
  expect(act(state, 0, {type:'throw', slot:2}, six)).toBe(true)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(100)
  const source = page.locator('.theirs .spot:has(.counter-source)')
  await expect(source).toHaveAttribute('data-order','2')
  await expect(source.locator('.landing')).toHaveAttribute('aria-details','opening-tip')
  await expect(page.locator('.mine .in-air .counter-recipient')).toHaveCount(1)
  await expect(page.locator('#opening-tip')).toHaveText('Their Fire #2 → your Grass −1')
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/source198-'+test.info().project.name+'.png'})
  await page.clock.runFor(800)
  await expect(page.locator('.theirs .counter-source')).toHaveCount(0)
  await expect(page.locator('.theirs .spot:has(.contact-origin)')).toHaveAttribute('data-order','2')
  await expect(page.locator('#flash')).toHaveText('Their Fire #2 → your Grass · 6→5')
  await expect(page.locator('.mine .landing')).toHaveAccessibleName('grass 5')
})

test('the compact day receipt identifies both copies when each hand has duplicates', async ({page,browserName}) => {
  const guide = process.env.DOC_SHOTS && browserName === 'firefox'
  await page.setViewportSize(guide ? {width:390,height:844} : {width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray,defaultTray],six)
  state.trays[0][0] = 'electric'
  state.trays[1][0] = 'ground'
  for (const [side,slot] of [[0,4],[1,3],[1,0]] as const) {
    expect(act(state, side, {type:'throw', slot}, six)).toBe(true)
    advance(state, 1300, six)
  }
  expect(act(state, 0, {type:'throw', slot:0}, six)).toBe(true)
  advance(state, 550, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.locator('#light').press('Enter')
  await page.clock.runFor(100)
  await expect(page.locator('#opening-tip')).toHaveText('Their Ground #3 → your Electric −1')
  await page.clock.runFor(950)
  const receipt = page.locator('#flash')
  await expect(receipt).toHaveText('Their Ground #3 → your Electric #4 · 6→5')
  for (const lane of await page.locator('.zone > .lane').all()) {
    expect(await lane.evaluate(row => {
      const arrow = getComputedStyle(row, '::after')
      const [first, second] = Array.from(row.children, die => die.getBoundingClientRect().left)
      return arrow.clipPath.startsWith('polygon') && arrow.pointerEvents === 'none' &&
        row.getBoundingClientRect().left + parseFloat(arrow.left) + parseFloat(arrow.width) < first && first < second
    })).toBe(true)
  }
  if (guide) {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path:capturePath('docs/screens/counter-pair.png')})
  }
  if (process.env.HINT_CAPTURE) await page.screenshot({path:'.cache/double198-'+test.info().project.name+'.png'})
  expect(await receipt.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
})

test('a duplicate expiring mid-flight leaves one unnumbered counter target', async ({page}) => {
  await page.setViewportSize({width: 320, height: 568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  for (const slot of [2, 7]) {
    expect(act(state, 1, {type: 'throw', slot}, six)).toBe(true)
    advance(state, state.rolling!.duration, six)
  }
  state.dice[0].expires = state.elapsed + 1000
  state.spent[1] = defaultTray.map((_, i) => i)
  await resumeCounter(page, state)
  await page.locator('.tray [data-slot="1"]').press('Enter')
  await page.clock.runFor(720)
  const target = page.locator('.theirs .counter-recipient')
  const id = await target.getAttribute('data-id')
  await expect(target).toHaveAccessibleDescription(/^Roll 2, /)
  await expect(page.locator('#opening-tip')).toHaveText('Your Fire → their Grass #2 −1')
  await page.clock.runFor(420)
  await expect(target).toHaveAttribute('data-id', id!)
  await expect(target).toHaveAccessibleDescription(/^\d+ seconds remaining$/)
  await expect(page.locator('#opening-tip')).toHaveText('Your Fire → their Grass −1')
})

test('wait advice lights only the rival clock that will give you the lead', async ({page, browserName}) => {
  const guide = process.env.DOC_SHOTS && browserName === 'firefox'
  await page.setViewportSize(guide ? {width:390,height:844} : {width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  const heal = state.gems.findIndex(gem => gem.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  for (const [side, slot, roll] of [[1,2,six], [1,7,() => 0], [0,2,() => .55]] as const) {
    expect(act(state, side, {type:'throw', slot}, roll)).toBe(true)
    advance(state, 1300, roll)
  }
  advance(state, 10200 - state.elapsed, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(300)
  const clock = page.locator('.theirs .expiry-guide')
  await expect(clock).toHaveAttribute('data-id', String(state.dice[0].id))
  await expect(clock).toHaveAttribute('aria-details', 'opening-tip')
  await expect(page.locator('#opening-tip')).toHaveText('Wait · their Grass #1 expires.')
  if (guide) {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({path:capturePath('docs/screens/expiry-clock.png')})
  }
  await page.clock.runFor(1300)
  await expect(page.locator('.expiry-guide')).toHaveCount(0)
  await expect(page.locator('.theirs .spot.grass')).toHaveCount(1)
})

test('a one-pip duplicate stays a forecast until the counter lands', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([['ground','fire','grass','ground','fire','generic','grass','electric'], defaultTray], six)
  for (const slot of [0,6]) {
    const roll = slot === 0 ? six : () => 0
    expect(act(state, 1, {type:'throw', slot}, roll)).toBe(true)
    advance(state, state.rolling!.duration, roll)
  }
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  await page.clock.runFor(730)
  const note = page.locator('#opening-tip')
  await expect(note).toHaveText('Electric removes Water #2. Swipe left.')
  await expect(page.locator('.theirs .counter-recipient')).toHaveAccessibleName('water 1')
  expect(await note.evaluate(el => el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))).toBeLessThan(1.1)
  await page.locator('.tray [data-slot="7"]').press('Enter')
  await page.clock.runFor(720)
  await expect(note).toHaveText('Your Electric removes their Water #2')
  await page.clock.runFor(780)
  await expect(page.locator('#flash')).toHaveText('Your Electric removed their Water')
  await expect(page.locator('.theirs .landing')).toHaveAccessibleName('water 6')
})

test('the counter light retires when contact can no longer affect a sample', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const state = createGame([defaultTray, defaultTray], six)
  const heal = state.gems.findIndex(g => g.reward === 'heal')
  ;[state.gems[0], state.gems[heal]] = [state.gems[heal], state.gems[0]]
  advance(state, 1350, six)
  expect(act(state, 1, {type:'throw', slot:2})).toBe(true)
  advance(state, 10050 - state.elapsed, six)
  state.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, state)
  const note = page.locator('#opening-tip')
  await page.clock.runFor(200)
  await expect(note).toHaveText('Fire counters Grass.')
  await page.clock.runFor(550)
  await expect(note).toBeEmpty()
  await expect(page.locator('.counter-recipient, .suggestion')).toHaveCount(0)
  const fire = page.locator('.tray [data-slot="1"]')
  await expect(fire).toBeEnabled()
  await fire.press('Enter')
  await page.clock.runFor(700)
  await expect(note).toHaveText('Your Fire → their Grass −1')
})

test('lost gem still points out a survival counter at 320px',async ({page})=>{
  await page.setViewportSize({width:320,height:568})
  const six = () => .99
  const s = createGame([defaultTray,defaultTray],six)
  s.hp[0] = 18
  act(s,1,{type:'throw',slot:2},six)
  advance(s,6200,six)
  s.spent[1] = defaultTray.map((_,slot)=>slot)
  await resumeCounter(page,s)
  const tip = page.locator('#opening-tip')
  await expect(tip).toHaveText('Fire vs Grass · KO risk')
  await expect(tip).toBeInViewport({ratio:1})
  await expect(page.locator('.theirs .counter-recipient')).toHaveCount(1)
  await expect(page.locator('.tray .suggestion')).toHaveCount(1)
  await page.clock.runFor(1600)
  await expect(tip).toHaveText('Knockout risk this gem.')
  await expect(page.locator('.suggestion, .counter-recipient')).toHaveCount(0)
})

test('survival cue follows Potion into Void as the item slots shift', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const six = () => .99
  const s = createGame([defaultTray, defaultTray], six, [['potion', 'void'], []])
  s.hp[0] = 3
  act(s, 1, { type: 'throw', slot: 2 }, six)
  advance(s, 6200, six)
  s.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, s)
  const tip = page.locator('#opening-tip')
  const item = page.locator('#items .recommended')
  await expect(tip).toHaveText('Use Potion, then Void.')
  await expect(item).toHaveAttribute('data-item', 'potion')
  await expect(item).toHaveAttribute('aria-describedby', 'opening-tip')
  await item.press('Enter')
  await page.clock.runFor(100)
  await expect(tip).toHaveText('Void can stop a knockout.')
  await expect(item).toHaveAttribute('data-item', 'void')
  await expect(item).toHaveAttribute('aria-describedby', 'opening-tip')
  await item.press('Enter')
  await page.clock.runFor(1500)
  await expect(item).toHaveCount(0)
})

test('control bars update on scoring samples and reset together on the next gem', async ({ page }) => {
  const six = () => .99
  const s = createGame([defaultTray, defaultTray], six)
  act(s, 0, { type: 'throw', slot: 2 }, six)
  advance(s, 8100, six)
  s.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, s)
  const bars = page.locator('.ownership i')
  const scales = () => bars.evaluateAll(nodes => nodes.map(node => (node as HTMLElement).style.transform))
  await expect.poll(scales).toEqual(['scaleX(0.8)', 'scaleX(0)'])
  const writes = await page.evaluateHandle(() => {
    const nodes = document.querySelectorAll(".ownership i")
    const count = [0, 0]
    nodes.forEach((node, i) => {
      const style = (node as HTMLElement).style
      Object.defineProperty(style, 'transform', {
        configurable: true,
        get: () => style.getPropertyValue('transform'),
        set: value => { count[i]++; style.setProperty('transform', value) },
      })
    })
    return count
  })
  await page.clock.runFor(1200)
  expect(await scales()).toEqual(['scaleX(0.9)', 'scaleX(0)'])
  expect(await writes.jsonValue()).toEqual([1, 0])
  await page.clock.runFor(1000)
  expect(await scales()).toEqual(['scaleX(0)', 'scaleX(0)'])
  expect(await writes.jsonValue()).toEqual([2, 0])
  await writes.dispose()
})

test('a guaranteed tie points to a Generic die and leaves Void unlit', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const s = createGame([defaultTray, defaultTray], () => .99, [['void'], []])
  s.hp[0] = 15
  s.trays[0][0] = 'generic'
  s.spent[0] = [1, 2, 3, 4, 5, 6, 7]
  act(s, 1, { type: 'throw', slot: 2 })
  advance(s, 6200, () => 0)
  s.spent[1] = defaultTray.map((_, slot) => slot)
  await resumeCounter(page, s)
  await expect(page.locator('#opening-tip')).toHaveText('Try Generic · Save Void.')
  await expect(page.locator('.tray [data-slot="0"] .suggestion')).toHaveCount(1)
  await expect(page.locator('#items .recommended, .counter-recipient')).toHaveCount(0)
  await page.clock.runFor(600)
  await expect(page.locator('#opening-tip')).toHaveText('Knockout risk this gem.')
  await expect(page.locator('.tray .suggestion')).toHaveCount(0)
})
