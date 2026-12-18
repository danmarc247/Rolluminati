import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'

const epoch = new Date('2026-01-01T00:00:00Z')
const cue = 'data-gesture'
const moving = 'data-moving'
const stepMs = 9000

test.use({ reducedMotion: 'no-preference' })

test('only the exposed cover plate moves between dissolves', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/audio/**', (route) => route.abort())
  await page.goto('/')
  const cover = page.locator('.cover.paired')
  const night = cover.locator('.paper > .players .portrait-motion .muzzle')
  const day = cover.locator('.day-print .portrait-motion .muzzle')
  const poppy = cover.locator('.day-print .portrait-motion [data-poppy="footnote"] i')
  const sky = cover.locator('#eclipse')
  const expectRest = async (light: 'night' | 'day') => {
    await expect(night).toHaveCSS('animation-play-state', light === 'night' ? 'running' : 'paused')
    await expect(day).toHaveCSS('animation-play-state', light === 'day' ? 'running' : 'paused')
    await expect(poppy).toHaveCSS('animation-play-state', light === 'day' ? 'running' : 'paused')
  }
  await expectRest('night')
  for (const light of ['day', 'night'] as const) {
    await sky.press('Enter')
    await expect(sky).toHaveAccessibleName(light === 'day' ? 'Switch to night' : 'Switch to day')
    await expect(night).toHaveCSS('animation-play-state', 'running')
    await expect(day).toHaveCSS('animation-play-state', 'running')
    await expect(sky).toBeEnabled({ timeout: 8000 })
    await expectRest(light)
  }
})

async function freeze(page: Page) {
  await page.route('**/audio/**', (route) => route.abort())
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
}

async function gestures(page: Page, portraits: Locator, count: number, prefix: string) {
  const decks: Set<string>[] = Array.from({ length: await portraits.count() }, () => new Set())
  for (let turn = 0; turn < count; turn++) {
    // One gesture can finish in each clock jump. Its next timeout is
    // scheduled from the new clock time, so later gestures are never skipped.
    await page.clock.fastForward(stepMs)
    const frames = await portraits.evaluateAll((nodes) =>
      nodes.map((node) => ({
        key: node.getAttribute('data-gesture'),
        moved: node
          .querySelector('.portrait-gesture')
          ?.getAnimations()
          .some(
            (animation) =>
              animation.effect instanceof KeyframeEffect &&
              animation.effect.getKeyframes().some((frame) => frame.transform !== 'none'),
          ),
      })),
    )
    frames.forEach(({ key, moved }, index) => {
      expect(key).toMatch(new RegExp(`^${prefix}-`))
      expect(moved).toBe(true)
      decks[index].add(key!)
    })
  }
  expect(decks.map((deck) => deck.size)).toEqual(decks.map(() => count))
  return decks
}

for (const day of [false, true]) {
  test(`casting shuffles all idle and attention gestures in ${day ? 'day' : 'night'} mode`, async ({
    page,
  }) => {
    await freeze(page)
    await page.goto('/')
    await page.locator('#solo').click({ force: true })
    const animals = page.locator('.casting .animal')
    const castPortraits = animals.locator('.portrait')
    const enabled = page.locator('.casting .portrait[data-moving]')
    if (day) await page.locator('#cast-sky').click()
    await expect(page.locator('html')).toHaveClass(day ? /\bdaylight\b/ : /^(?!.*\bdaylight\b)/)
    await page.mouse.move(2, 2)
    await expect(enabled).toHaveCount(4)
    const idle = await gestures(page, castPortraits, 10, 'casting')

    for (let id = 0; id < 4; id++) {
      const animal = animals.nth(id)
      const portrait = animal.locator('.portrait')
      // Wait until the reveal has settled and the live card itself receives input.
      await animal.hover()
      await expect(portrait).toHaveAttribute('data-attentive', '')
      const [invitations] = await gestures(page, portrait, 6, 'attention')
      for (const invitation of invitations)
        expect(idle[id].has(invitation.replace(/^attention-/, 'casting-'))).toBe(false)
      await page.mouse.move(2, 2)
      await expect(portrait).not.toHaveAttribute('data-attentive', '')
      await expect(portrait).not.toHaveAttribute(cue, /^attention-/)
      await page.clock.fastForward(1100)
      await expect(portrait).toHaveAttribute(cue, /^casting-/)
    }
  })
}

test('casting attention responds to keyboard and touch, then stops completely in reduced motion', async ({
  page,
}) => {
  await freeze(page)
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  const animals = page.locator('.casting .animal')
  const first = animals.first()
  const portrait = first.locator('.portrait')
  await expect(page.locator('.casting .portrait[data-moving]')).toHaveCount(4)
  // Keyboard focus must request the same invitation as a pointer.
  await page.locator('#opponent').focus()
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  await expect(portrait).toHaveAttribute('data-attentive', '')
  await page.clock.fastForward(500)
  await expect(portrait).toHaveAttribute(cue, /^attention-/)
  await first.dispatchEvent('pointermove', { pointerType: 'mouse', clientX: 90, clientY: 210 })
  await first.dispatchEvent('pointerout', { pointerType: 'mouse' })
  await expect(first).toBeFocused()
  await expect(portrait).not.toHaveAttribute('data-attentive', '')
  await expect(portrait).not.toHaveAttribute(cue, /^attention-/)

  await first.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 90, clientY: 210 })
  await page.clock.fastForward(500)
  await expect(portrait).toHaveAttribute(cue, /^attention-/)
  await page.clock.fastForward(1800)
  await expect(portrait).not.toHaveAttribute('data-attentive', '')
  await expect(portrait).not.toHaveAttribute(cue, /^attention-/)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.casting .portrait[data-moving], .casting .portrait[data-gesture]')).toHaveCount(
    0,
  )
  expect(
    await portrait.locator('.portrait-breath').evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('none')
  await page.clock.fastForward(stepMs)
  await expect(page.locator('.casting .portrait[data-gesture]')).toHaveCount(0)
})

test('the real duel maps a lead and HP thresholds onto the four combat mood layers', async ({ page }) => {
  await freeze(page)
  const opening = createGame([defaultTray, defaultTray], () => 0)
  opening.hp = [100, 18]
  const lead = createGame([defaultTray, defaultTray], () => 0)
  lead.hp = [90, 43]
  lead.spent[1] = defaultTray.map((_, slot) => slot)
  act(lead, 0, { type: 'throw', slot: 0 }, () => 0.9)
  advance(lead, 6300, () => 0)
  expect(lead.gems[0].control[0]).toBe(6)
  await page.addInitScript(
    ({ key, opening, lead }) => {
      const state = new URL(location.href).searchParams.has('lead') ? lead : opening
      localStorage.setItem(key, JSON.stringify({ state, cast: [0, 1], level: 'easy' }))
    },
    { key: soloSaveKey, opening, lead },
  )
  const player = page.locator('.fighter.mine .portrait[data-moving]')
  const rival = page.locator('.fighter.theirs .portrait[data-moving]')

  for (const [url, playerMood, rivalMood] of [
    ['/', null, '3'],
    ['/?lead', '1', '2'],
  ] as const) {
    await page.goto(url)
    await page.getByRole('button', { name: 'Resume duel' }).click({ force: true })
    await page.getByRole('button', { name: 'Continue duel' }).click({ force: true })
    await expect(player).toHaveCount(1)
    await expect(rival).toHaveCount(1)
    if (playerMood === null) await expect(player).not.toHaveAttribute('data-face', /[1-3]/)
    else await expect(player).toHaveAttribute('data-face', playerMood)
    await expect(rival).toHaveAttribute('data-face', rivalMood)
    await page.clock.fastForward(1100)
    await expect(player).toHaveAttribute(cue, /^match-/)
    await expect(rival).toHaveAttribute(cue, /^match-/)
  }
})

test('every combat mood plays a full 48-gesture deck for each animal in each palette', async ({ page }) => {
  test.setTimeout(100_000)
  await freeze(page)
  await page.goto('/')
  await page.locator('#solo').click({ force: true })
  await expect(page.locator('.casting .portrait')).toHaveCount(4)
  // Use copies of the production portrait markup outside the casting
  // screen. A fixed stage isolates the motion scheduler from CPU turns
  // and lets four dozen gestures elapse without advancing combat.
  await page.evaluate(() => {
    const copies = [...document.querySelectorAll<HTMLElement>('.casting .portrait')].map(
      (node) => node.cloneNode(true) as HTMLElement,
    )
    const stage = document.querySelector<HTMLElement>('#stage')!
    stage.replaceChildren()
    const sample = document.createElement('section')
    sample.className = 'board'
    sample.style.cssText =
      'display:grid;grid-template-columns:repeat(2, 1fr);justify-items:center;gap:12px;padding:24px;align-content:start'
    for (const copy of copies) {
      copy.removeAttribute('data-moving')
      copy.removeAttribute('data-gesture')
      copy.removeAttribute('data-attentive')
      sample.append(copy)
    }
    stage.append(sample)
  })
  const portraits = page.locator('#stage .board .portrait')
  await expect(page.locator('#stage .board .portrait[data-moving]')).toHaveCount(4)
  for (const day of [false, true]) {
    for (const mood of [0, 1, 2, 3]) {
      await page.evaluate(
        ({ day, mood }) => {
          document.documentElement.classList.toggle('daylight', day)
          document.querySelectorAll<HTMLElement>('#stage .portrait').forEach((node) => {
            node.dataset.face = String(mood)
          })
        },
        { day, mood },
      )
      // Palette/face changes allow the old gesture to finish first.
      await gestures(page, portraits, 48, 'match')
    }
  }
  await portraits.first().evaluate((el) => {
    el.style.transform = 'translateY(2000px)'
  })
  await expect(portraits.first()).not.toHaveAttribute(moving, '')
  await expect(portraits.first()).not.toHaveAttribute(cue)
  await expect(page.locator('#stage .board .portrait[data-moving]')).toHaveCount(3)
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.locator('#stage .portrait[data-moving], #stage .portrait[data-gesture]')).toHaveCount(0)
})

test('a change of temper passes through half-light and keeps the last requested face', async ({ page }) => {
  await page.route('**/audio/**', (r) => r.abort())
  await page.goto('/#atelier')
  const fox = page.locator('.atelier-portrait').first()
  await fox.scrollIntoViewIfNeeded()
  const blend = await fox.evaluate((button: HTMLElement) => {
    button.click()
    button.click()
    button.click()
    const stack = button.querySelectorAll<HTMLElement>('.portrait')
    const clock = stack[1].getAnimations().find((a) => a.id === 'expression-change')!
    const duration = Number(clock.effect!.getTiming().duration)
    clock.pause()
    clock.currentTime = duration / 2
    const intermediate = Number(getComputedStyle(stack[1]).opacity)
    const eyes = stack[1].querySelector('.portrait-night .portrait-eye')!.getAnimations().length
    for (let i = 0; i < 4; i++) button.click()
    const faces = Array.from(stack, (layer) => layer.dataset.face)
    clock.finish()
    return { duration, intermediate, eyes, faces }
  })
  expect(blend.duration).toBeGreaterThan(1000)
  expect(blend.intermediate).toBeGreaterThan(0.1)
  expect(blend.intermediate).toBeLessThan(0.95)
  expect(blend.eyes).toBeGreaterThan(1)
  expect(blend.faces).toEqual(['0', '1'])
  await expect(fox.locator('.portrait[aria-hidden="false"]')).toHaveAttribute('data-face', '3')
  await expect(fox.locator('.portrait').nth(1)).toHaveCSS('opacity', '0')
})

test('casting rests under the kit dialogs while editor enamel stays alive', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  const actors = page.locator('.casting .portrait[data-moving]')
  const loops = (selector: string) => page.locator(selector).evaluate(node =>
    node.getAnimations({subtree:true}).filter(animation =>
      animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity
    ).length)
  await expect(actors).toHaveCount(4)
  for (const id of ['edit-dice', 'edit-items', 'mode']) {
    await page.locator('#'+id).press('Enter')
    await expect(actors).toHaveCount(0)
    await expect.poll(() => loops('.casting')).toBe(0)
    if (id === 'edit-dice') {
      await expect.poll(() => loops('#panel .palette')).toBeGreaterThan(0)
      await page.locator('#panel-sky').press('Enter')
      await expect(page.locator('html')).toHaveClass(/daylight/)
      await expect.poll(() => loops('.casting')).toBe(0)
    }
    await page.locator('#close').press('Enter')
    await expect(actors).toHaveCount(4)
    await expect.poll(() => loops('.casting .kit')).toBeGreaterThan(0)
  }
})

test('all four casting gestures resume at the same pose after editing items', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  const poses = page.locator('.casting .portrait[data-gesture] .portrait-gesture')
  await expect(poses).toHaveCount(4)
  const motions = await page.evaluateHandle(() =>
    Array.from(document.querySelectorAll('.casting .portrait-gesture'), node => node.getAnimations()[0]))
  await page.locator('#edit-items').press('Enter')
  await expect(page.locator('#panel')).toBeVisible()
  const states = () => motions.evaluate(list => list.map(a => a.playState))
  await expect.poll(states,{timeout:1500}).toEqual(Array(4).fill('paused'))
  const times = () => motions.evaluate(list => list.map(a => Number(a.currentTime)))
  await motions.evaluate(list => Promise.all(list.map(a => a.ready)).then(() => true))
  const parked = await times()
  await page.evaluate(() => new Promise<void>(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  expect(await times()).toEqual(parked)
  await page.locator('#close').press('Enter')
  await expect.poll(states).toEqual(Array(4).fill('running'))
  await expect.poll(async () => (await times()).every((t,i) => t > parked[i])).toBe(true)
  await motions.dispose()
})

test('quick pause holds both combat poses through a menu visit and resumes the same throw', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await freeze(page)
  const state = createGame([defaultTray,defaultTray], () => .99)
  state.spent[1] = defaultTray.map((_,i) => i)
  advance(state, 3000, () => .99)
  await page.addInitScript(({key,state}) => localStorage.setItem(key,
    JSON.stringify({state,cast:[2,3],level:'easy'})), {key:soloSaveKey,state})
  await page.goto('/')
  await page.locator('#solo').click({force:true})
  await page.locator('#continue').click({force:true})
  await expect(page.locator('.fighter .portrait[data-moving]')).toHaveCount(2)
  await page.clock.fastForward(3100)
  await page.keyboard.press('1')
  await page.clock.fastForward(650)
  await expect(page.locator('.spot.in-air')).toHaveCount(1)
  const gestures = await page.evaluateHandle(() => Array.from(
    document.querySelectorAll('.fighter .portrait[data-moving] .portrait-gesture'),
    node => node.getAnimations()[0]))
  const states = () => gestures.evaluate(list => list.map(a => a.playState))
  await expect.poll(states).toEqual(['running','running'])
  await page.keyboard.press('p')
  await expect.poll(states,{timeout:1500}).toEqual(['paused','paused'])
  await page.locator('#table-menu').press('Enter')
  await page.clock.fastForward(12000)
  expect(await states()).toEqual(['paused','paused'])
  await expect(page.locator('.spot.in-air')).toHaveCount(1)
  await page.locator('#resume').press('Enter')
  await page.clock.fastForward(100)
  await expect.poll(states).toEqual(['running','running'])
  await page.clock.fastForward(700)
  await expect(page.locator('.spot.in-air')).toHaveCount(0)
  await expect(page.locator('.lane.mine .spot.water')).toHaveCount(1)
  await gestures.dispose()
})

test('a sustained lead animates one print and holds the laugh on quick pause', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await freeze(page)
  const state = createGame([defaultTray, defaultTray], () => .99)
  state.spent[1] = defaultTray.map((_, i) => i)
  act(state, 0, {type:'throw', slot:0}, () => .99)
  advance(state, 6000, () => .99)
  await page.addInitScript(({key,state}) => localStorage.setItem(key,
    JSON.stringify({state,cast:[0,1],level:'easy'})), {key:soloSaveKey,state})
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  await page.locator('#continue').press('Enter')
  await page.clock.fastForward(3100)
  const prints = page.locator('.fighter.mine[data-temper=frenzy] .portrait-turn')
  const poses = () => prints.evaluateAll(nodes => nodes.map(node => {
    const css = getComputedStyle(node)
    return css.animationName + ':' + css.animationPlayState
  }).sort())
  const active = ['silent-laugh:paused','silent-laugh:running']
  await expect.poll(poses).toEqual(active)
  await page.keyboard.press('p')
  await expect.poll(poses).toEqual(['silent-laugh:paused','silent-laugh:paused'])
  await page.keyboard.press('p')
  await expect.poll(poses).toEqual(active)
})

test('a late Fire counter interrupts the laugh with a single recoil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const state = createGame([defaultTray, defaultTray], () => .99)
  act(state, 0, { type: 'throw', slot: 2 })
  advance(state, 8200, () => 0)
  act(state, 1, { type: 'throw', slot: 1 })
  advance(state, 800, () => .99)
  await page.addInitScript(({ key, state }) => localStorage.setItem(key,
    JSON.stringify({ state, cast: [0, 1], level: 'easy' })), { key: soloSaveKey, state })
  await page.goto('/')
  await page.locator('#solo').press('Enter')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.locator('#continue').press('Enter')
  await expect(page.locator(".board")).toBeVisible()
  await page.clock.fastForward(3100)
  const fighter = page.locator('.fighter.mine')
  await expect(fighter).toHaveAttribute('data-temper', 'frenzy')
  await page.clock.runFor(1100)
  await expect(fighter).toHaveAttribute('data-temper', 'startled')
  const recoil = fighter.locator('.portrait[data-moving] .portrait-turn')
  await expect(recoil).toHaveCSS('animation-name', 'broken-laugh')
  await expect(recoil).toHaveCSS('animation-iteration-count', '1')
  await page.clock.runFor(1300)
  await expect(fighter).not.toHaveAttribute('data-temper', 'startled')
})

test('Feather closes both prints before the rise and releases them on the next study', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#atelier')
  const fox = page.locator('.atelier-portrait').first()
  await fox.scrollIntoViewIfNeeded()
  const result = await fox.evaluate((card: HTMLElement) => {
    for (let i = 0; i < 8; i++) card.click()
    const active = () => card.getAnimations({ subtree: true }).filter(a => a.id.startsWith('feather-'))
    const rises = active().filter(a => a.id === 'feather-rise')
    const lids = active().filter(a => a.id === 'feather-blink')
    const samples = [.4, .66].map(phase => {
      for (const motion of active()) {
        motion.pause()
        motion.currentTime = 1540 * phase
      }
      return getComputedStyle(card.querySelector('.portrait-eye')!).scale
    })
    card.click()
    return { counts: [rises.length, lids.length], samples, remaining: active().length }
  })
  expect(result.counts).toEqual([2, 4])
  expect(result.samples[0]).toContain('0.06')
  expect(result.samples[1]).toContain('1.18')
  expect(result.remaining).toBe(0)
  await expect(fox).toHaveAttribute('data-temper', 'composed')
})
