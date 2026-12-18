import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { act, advance, createGame } from '../src/engine'
import { parseSoloSnapshot, soloSaveKey } from '../src/snapshot'
import { defaultTray } from '../src/types'
import type { Reward, State, Side } from '../src/types'

const six = () => 0.99
const low = () => 0.01

function heldGem(reward: Reward, side: Side = 0) {
  const game = createGame([defaultTray, defaultTray], six)
  const other = game.gems.findIndex((g) => g.reward === reward)
  const first = game.gems[0]
  game.gems[0] = game.gems[other]
  game.gems[other] = first
  act(game, side, { type: 'throw', slot: 0 }, six)
  advance(game, 9800, six)
  return game
}
async function load(page: Page, state: State, roll = 0.99) {
  const save = JSON.stringify({ cast: [0, 3], level: 'easy', state })
  expect(parseSoloSnapshot(save, 4)).toBeTruthy()
  const epoch = new Date('2026-01-01T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 1000))
  await page.addInitScript(
    ({ key, save, roll }) => {
      if (!sessionStorage.getItem('prepared')) {
        localStorage.setItem(key, save)
        sessionStorage.setItem('prepared', 'yes')
      }
      Math.random = () => roll
    },
    { key: soloSaveKey, save, roll },
  )
  await page.goto('/')
  await resume(page)
}
async function resume(page: Page) {
  await page.locator('#solo').click({ force: true })
  await page.locator('#continue').click({ force: true })
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(3100)
}
const snapshot = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state as State, soloSaveKey)
const tap = (page: Page, key: string) => page.keyboard.press(key)

test('a roll leaves the hand immediately and keeps its place across save and reload', async ({ page }) => {
  await load(page, createGame([defaultTray, defaultTray], six))
  const tray = page.locator('.board .tray')
  for (const key of ['1', '2', '3', '4', '5']) await tap(page, key)
  await expect(page.locator('.queued')).toHaveCount(3)
  await expect(tray.locator('button').nth(3)).toBeDisabled()
  expect((await snapshot(page)).spent[0]).toEqual([0, 1, 2])
  await page.clock.fastForward(325)
  await expect(page.locator('.spot.in-air')).toHaveCount(1)
  await expect(page.locator('.total.mine b')).toHaveText('0')
  await expect(tray.locator('button').nth(3)).toBeEnabled()
  await tap(page, '4')
  await expect(page.locator('.queued')).toHaveCount(4)
  expect((await snapshot(page)).spent[0]).toEqual([0, 1, 2, 3])
  await tap(page, 'Escape')
  await page.locator('#save-exit').click({ force: true })
  const saved = await snapshot(page)
  expect(saved.rolling?.rolled).toBe(6)
  expect(saved.queue).toHaveLength(3)
  await page.reload()
  await resume(page)
  await page.clock.fastForward(400)
  await expect(page.locator('.total.mine b')).toHaveText('6')
  await expect(page.locator('#lead')).toHaveText('You control the zone')
  await expect(tray.locator('button.away')).toHaveCount(4)
  await expect(tray.locator('button:enabled')).toHaveCount(0)
  await page.clock.fastForward(500)
  await expect(tray.locator('button:enabled')).toHaveCount(4)
  await expect(page.locator('.total.mine span')).toHaveText('1 s')
})

test('a granted die fills an empty recess and the same hotkey throws the new die', async ({ page }) => {
  await load(page, heldGem('grant-generic'))
  await page.clock.fastForward(245)
  const newDie = page.locator('button.slot').first()
  await expect(newDie).toBeEnabled()
  await expect(newDie).toHaveAccessibleName('Throw generic die 1')
  await expect(page.locator('#timeline [role=listitem]').first()).toHaveAccessibleName(
    /Generic die · you claimed 100% · mythic/,
  )
  await expect(page.locator('.fighter.theirs>b')).toHaveText('77 HP')
  await tap(page, '1')
  expect((await snapshot(page)).spent[0]).toEqual([0, 8])
  await page.clock.fastForward(1330)
  await expect(page.locator('.lane.mine .spot.generic .landing')).toHaveAttribute('aria-label', 'generic 6')
})

test('holding below target allows a steal and a saved wager resumes with its rolls intact', async ({
  page,
}) => {
  const game = heldGem('wager')
  advance(game, 200, () => 0.46)
  expect(game.wager?.target).toBe(11)
  await load(page, game, 0.54)
  await tap(page, 'r')
  await tap(page, 'r')
  await expect(page.locator('.bet-total')).toHaveText('4 / 11')
  await tap(page, 'Escape')
  await page.locator('#save-exit').click({ force: true })
  await page.reload()
  await resume(page)
  await expect(page.locator('.bet-total')).toHaveText('4 / 11')
  await expect(page.getByRole('img', { name: 'Roll 1 of 3, showing 4' }).locator('i')).toHaveCount(4)
  await expect(page.locator('.bet-rolls .empty')).toHaveCount(2)
  await tap(page, 'h')
  await expect(page.locator('.stake')).toContainText('Steal attempt')
  await expect(page.locator('.bet-guide')).toContainText('You held at 4.')
  await expect(page.locator('#hold')).toHaveCount(0)
  await page.clock.fastForward(1450)
  await expect(page.locator('#wager')).toBeHidden()
  await expect(page.locator('#heading')).toHaveText('Wager stolen')
  await expect(page.locator('#panel')).toContainText('Blaireau stole the wager. No damage was dealt.')
  await expect(page.locator('#panel')).toContainText('Prize won · Revive Feather')
  await expect(page.locator('#wager-continue')).toBeFocused()
  await expect(page.locator('#wager-continue')).toHaveCSS('text-decoration-line', 'none')
  await expect(page.locator('#wager-continue')).toHaveCSS('text-align', 'center')
  await tap(page, 'Enter')
  await expect(page.locator('#flash')).toContainText('Blaireau stole')
  await expect(page.locator('.fighter.theirs>b')).toHaveText('100 HP')
  expect((await snapshot(page)).inventory).toEqual([[], ['feather']])
})

test('a human steal cannot hold and stops at the first higher legal total', async ({ page }) => {
  const game = heldGem('wager', 1)
  advance(game, 200, () => 0.46)
  act(game, 1, { type: 'wager' })
  act(game, 1, { type: 'roll' }, low)
  act(game, 1, { type: 'hold' })
  await load(page, game)
  await expect(page.locator('.stake h2')).toHaveText('Steal the item')
  await tap(page, 'h')
  await expect(page.locator('.stake')).toBeVisible()
  await tap(page, 'r')
  await expect(page.locator('#wager')).toBeHidden()
  await expect(page.locator('#panel')).toContainText('You stole the wager. No damage was dealt.')
  await expect(page.locator('#panel')).toContainText('Prize won · Revive Feather')
  await page.locator('#wager-continue').press('Enter')
  await expect(page.locator('#flash')).toContainText('You stole')
  expect((await snapshot(page)).hp).toEqual([100, 100])
  expect((await snapshot(page)).inventory).toEqual([['feather'], []])
})

test('a bust costs no HP and gives the rival an exact-target steal', async ({ page }) => {
  const game = heldGem('wager')
  advance(game, 200, () => 0.23)
  expect(game.wager?.target).toBe(8)
  act(game, 0, { type: 'wager' })
  act(game, 0, { type: 'roll' }, six)
  await load(page, game, 0.54)
  await tap(page, 'r')
  await expect(page.locator('.bet-guide')).toContainText('You busted at 10 (6 + 4). Blaireau must match 8')
  await expect(page.locator('.fighter.mine>b')).toHaveText('100 HP')
  expect((await snapshot(page)).wager).toMatchObject({ bank: 0, phase: 'steal-turn' })

  await page.clock.fastForward(725)
  await expect(page.locator('.bet-total')).toHaveText('4 / 8')
  await page.clock.fastForward(725)
  await expect(page.locator('#wager')).toBeHidden()
  await expect(page.locator('#heading')).toHaveText('Wager stolen')
  await expect(page.locator('.wager-receipt')).toContainText('4 + 4 = 8 · Target 8')
  await expect(page.locator('.wager-receipt')).toContainText('Prize won · Healing Potion')
  expect((await snapshot(page)).hp).toEqual([100, 100])
  expect((await snapshot(page)).inventory).toEqual([[], ['potion']])
  await tap(page, 'Escape')
  await page.clock.fastForward(1800)
  await expect(page.locator('#heading')).toHaveText('Wager stolen')
  await expect(page.locator('#clock')).toHaveText('0:50')
  await tap(page, 'Enter')
  await page.clock.fastForward(1150)
  await expect(page.locator('#clock')).toHaveText('0:49')
})

test('a steal that goes over after a hold leaves both duelists at full HP with no item', async ({ page }) => {
  const game = heldGem('wager', 1)
  advance(game, 200, () => 0.4)
  act(game, 1, { type: 'wager' })
  act(game, 1, { type: 'roll' }, six)
  act(game, 1, { type: 'hold' })
  await load(page, game)
  await expect(page.locator('.bet-guide')).toContainText('Blaireau held at 6. Beat 6 without going over 10')
  await tap(page, 'r')
  await expect(page.locator('.bet-total')).toHaveText('6 / 10')
  await tap(page, 'r')
  await expect(page.locator('#heading')).toHaveText('Steal failed')
  const proceed = page.locator('#wager-continue')
  await expect(proceed).toBeFocused()
  await expect(proceed).toHaveCSS('text-decoration-line','none')
  await expect(proceed).toHaveCSS('text-align','center')
  if (process.env.RECEIPT_CAPTURE) await page.screenshot({path: '.cache/receipt-'+test.info().project.name+'.png'})
  await expect(page.locator('.wager-receipt')).toContainText('Neither duelist took damage or won the item.')
  await expect(page.locator('.wager-receipt')).toContainText('6 + 6 = 12 · Target 10 · Bank 6')
  expect((await snapshot(page)).hp).toEqual([100, 100])
  expect((await snapshot(page)).inventory).toEqual([[], []])
})

for (const safe of [false, true]) {
  const title = safe ? 'Safe Strike' : 'Wager won'
  test(`a lethal ${title} waits for acknowledgment before showing the knockout`, async ({ page }) => {
    const game = heldGem('wager')
    game.hp[1] = 4
    advance(game, 200, () => 0)
    await load(page, game)
    if (safe) await tap(page, 'h')
    else {
      await tap(page, 'r')
      await tap(page, 'r')
    }
    await expect(page.locator('#heading')).toHaveText(title)
    await expect(page.locator('#panel')).toContainText('dealt 4 HP damage')
    await expect(page.locator('#panel')).toContainText(safe ? 'No prize.' : 'Healing Potion')
    await page.clock.fastForward(2000)
    await expect(page.locator('#heading')).toHaveText(title)
    await expect(page.locator('.outcome')).toHaveCount(0)
    await page.locator('#wager-continue').press('Enter')
    await page.clock.fastForward(925)
    await expect(page.locator('.outcome')).toContainText('Renard wins in round 1.')
    expect(await page.evaluate((k) => localStorage.getItem(k), soloSaveKey)).toBeNull()
  })
}

test('knockout clears the save and rematch resets damage, hand and timer', async ({ page }) => {
  const game = heldGem('damage')
  game.hp[1] = 7
  await load(page, game)
  await page.clock.fastForward(300)
  await page.clock.fastForward(925)
  await expect(page.locator('.outcome')).toContainText('Renard wins in round 1.')
  await expect(page.locator('.outcome .round-record li b')).toHaveText(['You'])
  expect(await page.evaluate((k) => localStorage.getItem(k), soloSaveKey)).toBeNull()
  await page.locator('#again').click({ force: true })
  await page.clock.fastForward(3100)
  await expect(page.locator('.fighter.theirs>b')).toHaveText('100 HP')
  await expect(page.locator('.slot:enabled')).toHaveCount(8)
  await expect(page.locator('#clock')).toHaveText('1:00')
})

test('the enabled elemental counter catches light and its rim clears on use', async ({ page }) => {
  const game = createGame([defaultTray, defaultTray], six)
  act(game, 1, { type: 'throw', slot: 0 }, six)
  advance(game, 3300, six)
  await load(page, game)
  const slot = page.locator('.slot.electric')
  await expect(slot).toBeEnabled()
  await expect(slot.locator('.tile')).toHaveCSS('filter', /drop-shadow/)
  await slot.click({ force: true })
  await expect(slot).toBeDisabled()
  await expect(slot.locator('.tile')).not.toHaveCSS('filter', /drop-shadow/)
})

test('a quick CPU safe strike stays readable until the player continues', async ({ page }) => {
  const game = heldGem('wager', 1)
  advance(game, 200, six)
  await load(page, game)
  await page.clock.fastForward(800)
  await expect(page.locator('#heading')).toHaveText('Safe Strike')
  await expect(page.locator('.wager-receipt')).toContainText('Blaireau dealt 23 HP damage')
  await expect(page.locator('.wager-receipt strong')).toHaveText('Your HP · 100 → 77')
  await page.locator('#wager-continue').dispatchEvent('keydown', { key: 'Enter', repeat: true })
  await page.clock.fastForward(60_000)
  await expect(page.locator('#wager-continue')).toBeFocused()
  await expect(page.locator('#wager-continue')).toHaveCSS('text-decoration-line', 'none')
  await expect(page.locator('#wager-continue')).toHaveCSS('text-align', 'center')
  await expect(page.locator('#clock')).toHaveText('0:50')
  await tap(page, 'Enter')
  await page.clock.fastForward(1100)
  await expect(page.locator('#clock')).toHaveText('0:49')
})

for (const steal of [false, true]) {
  test('full inventory explains the missing prize before a ' + (steal ? 'steal' : 'stake'), async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const game = heldGem('wager', steal ? 1 : 0)
    game.inventory[0] = ['void','charm']
    advance(game, 200, low)
    const damage = game.wager!.damage
    if (steal) {
      act(game, 1, {type:'wager'})
      act(game, 1, {type:'roll'}, low)
      act(game, 1, {type:'hold'})
    }
    await load(page,game)
    const stake = page.locator('.stake')
    await expect(stake).toContainText('Your inventory is full. You can’t keep the Healing Potion.')
    await expect(stake).toBeInViewport({ratio:.99})
    if (process.env.WAGER_CAPTURE) await page.screenshot({path:'.cache/full-'+steal+'-'+test.info().project.name+'.png'})
    if (!steal) {
      await expect(stake).toContainText(`Safe Strike guarantees ${damage} damage.`)
      await expect(page.locator('#accept')).toHaveAccessibleDescription(/inventory is full/)
      await tap(page,'r')
    }
    await expect(page.locator('#roll')).toHaveAccessibleDescription(/inventory is full/)
    await tap(page,'r')
    await expect(page.locator('#panel')).toContainText('Inventory full. The item was left behind.')
    await page.locator('#wager-continue').press('Enter')
    const saved = await snapshot(page)
    expect(saved.inventory[0]).toEqual(['void','charm'])
    expect(saved.hp).toEqual([100, steal ? 100 : 100 - damage])
  })
}

for (const face of [1,2,3,4,5,6]) {
  test('wager face ' + face + ' is distinct from unused rolls', async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const game = heldGem('wager')
    advance(game, 200, six)
    await load(page, game, (face - .5) / 6)
    const wells = page.getByRole('group', {name:'Wager rolls'})
    await expect(wells.locator('.empty')).toHaveCount(3)
    await expect(wells.locator('i')).toHaveCount(0)
    await tap(page,'r')
    await tap(page,'r')
    const die = wells.getByRole('img', {name:'Roll 1 of 3, showing ' + face})
    await expect(die.locator('i')).toHaveCount(face)
    await expect(die.locator('i').first()).toBeVisible()
    await expect(wells.locator('.empty')).toHaveCount(2)
    if (face === 1 || face === 6) {
      await tap(page,'r')
      await expect(wells.locator('i')).toHaveCount(face * 2)
      await expect(wells.locator('.empty')).toHaveCount(1)
      if (process.env.WAGER_CAPTURE) await page.screenshot({path:'.cache/pips-'+face+'-'+test.info().project.name+'.png'})
    }
  })
}

for (const width of [320, 390]) {
  test(`wager controls stay under the finger when one short at ${width}px`, async ({page, browserName}) => {
    const touch = browserName === 'webkit'
    if (touch) await page.emulateMedia({reducedMotion:'no-preference'})
    await page.setViewportSize({width, height: width === 320 ? 568 : 844})
    const game = heldGem('wager')
    advance(game, 200, () => .28)
    expect(game.wager?.target).toBe(9)
    await load(page, game, .54)
    await tap(page, 'r')
    const roll = page.locator('#roll')
    const hold = page.locator('#hold')
    await page.clock.runFor(900)
    if (touch) await expect.poll(async () => {
      await page.clock.runFor(100)
      return roll.evaluate(button => {
        const r = button.getBoundingClientRect()
        return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      })
    }).toBe(true)
    if (touch) await page.locator('#wager').evaluate(async box => {
      await Promise.allSettled(box.getAnimations({subtree:true})
        .filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished))
    })
    const buttons = await page.locator('.stake button').elementHandles()
    const before = await Promise.all([roll.boundingBox(), hold.boundingBox()])
    const rollAgain = () => touch
      ? page.touchscreen.tap(before[0]!.x + before[0]!.width / 2, before[0]!.y + before[0]!.height / 2)
      : roll.press('Enter')
    await rollAgain()
    if (touch) await page.clock.runFor(350)
    await expect(hold).toBeEnabled()
    const face = await page.locator('.bet-rolls span').first().elementHandle()
    await rollAgain()
    if (touch) await page.clock.runFor(350)
    await expect(page.locator('.bet-total')).toHaveText('8 / 9')
    await expect(page.locator('.stake p')).toContainText('Roll a 1 to win')
    await page.clock.runFor(900)
    const after = await Promise.all([roll.boundingBox(), hold.boundingBox()])
    for (const i of [0,1]) {
      expect.soft(Math.abs(after[i]!.y - before[i]!.y)).toBeLessThan(1)
      expect.soft(await buttons[i].evaluate(el => el.isConnected)).toBe(true)
    }
    expect(await face!.evaluate(el => el.isConnected)).toBe(true)
    if (!touch) await expect(roll).toBeFocused()
    await hold.press('Enter')
    await expect(page.locator('.stake')).toContainText('Steal attempt')
  })
}

test('a bonus in a hidden recess lights the correct edge without scrolling the hand', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const game = createGame([defaultTray,defaultTray],six)
  const index = game.gems.findIndex(g => g.reward === 'grant-generic')
  ;[game.gems[0],game.gems[index]] = [game.gems[index],game.gems[0]]
  act(game,0,{type:'throw',slot:7},six)
  advance(game,9800,six)
  await load(page,game)
  const tray = page.locator('.board .tray')
  const track = page.locator('.board .tray-track')
  await page.clock.fastForward(245)
  await expect(track).toHaveClass(/bonus-right/)
  expect(await tray.evaluate(t => t.scrollLeft)).toBe(0)
  await tray.evaluate(t => { t.scrollLeft = t.scrollWidth })
  await expect(track).not.toHaveClass(/bonus-right/)
  await expect(tray.locator('[data-granted]')).toBeInViewport({ratio:.95})
  await tray.evaluate(t => { t.scrollLeft = 0 })
  await expect(track).toHaveClass(/bonus-right/)
  await tap(page,'8')
  await expect(track).not.toHaveClass(/bonus-right/)
  expect((await snapshot(page)).spent[0]).toEqual([7,8])
})

test('the left bonus light respects the live hints switch', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await load(page,heldGem('grant-generic'))
  await page.clock.fastForward(245)
  const track = page.locator('.board .tray-track')
  await page.locator('.board .tray').evaluate(t => { t.scrollLeft = t.scrollWidth })
  await expect(track).toHaveClass(/bonus-left/)
  for (const enabled of [false,true]) {
    await page.locator('#table-menu').press('Enter')
    await page.locator('#options').press('Enter')
    await page.getByRole('switch',{name:'Hints',exact:true}).press('Enter')
    await page.locator('#done').press('Enter')
    await page.locator('#resume').press('Enter')
    await page.clock.fastForward(120)
    await expect(track).toHaveClass(/more-left/)
    if (enabled) await expect(track).toHaveClass(/bonus-left/)
    else await expect(track).not.toHaveClass(/bonus-left/)
  }
})

for (const sorted of [false,true]) {
  test('a second bonus preserves the first die and its hotkey, sorted=' + sorted, async ({page}) => {
    await page.setViewportSize({width:320,height:568})
    const game = createGame([defaultTray,defaultTray],six)
    for (const [i,reward] of ['grant-generic','grant-random'].entries()) {
      const index = game.gems.findIndex(g => g.reward === reward)
      ;[game.gems[i],game.gems[index]] = [game.gems[index],game.gems[i]]
    }
    game.spent[1] = defaultTray.map((_,i) => i)
    act(game,0,{type:'throw',slot:7},six)
    advance(game,9800,six)
    await load(page,game)
    await page.clock.fastForward(245)
    const tray = page.locator('.board .tray')
    const first = tray.locator('[data-slot="8"]')
    await expect(first).toBeEnabled()
    if (sorted) await page.locator('#sort-hand').press('Enter')
    const order = () => tray.locator('button').evaluateAll(nodes => nodes.map(n => Number(n.getAttribute('data-slot'))))
    const before = await order()
    await tap(page,String(before.indexOf(0)+1))
    await first.focus()
    await page.clock.runFor(10100)
    await expect(tray.locator('[data-slot="9"]')).toBeEnabled()
    expect(await order()).toEqual(before.map(slot => slot === 0 ? 9 : slot))
    await expect(first).toBeFocused()
    const position = before.indexOf(8)+1
    await expect(first).toHaveAccessibleName('Throw generic die ' + position)
    await tap(page,'Escape')
    await page.locator('#save-exit').click({force:true})
    await page.reload()
    await resume(page)
    expect(await order()).toEqual(before.map(slot => slot === 0 ? 9 : slot))
    await expect(page.locator('#sort-hand')).toHaveAttribute('aria-pressed',String(sorted))
    await expect(first).toHaveAccessibleName('Throw generic die ' + position)
    await tap(page,String(position))
    expect((await snapshot(page)).spent[0]).toEqual([7,0,8])
  })
}

for (const sorted of [false,true]) test('resuming a scrolled hand on a narrower phone, sorted=' + sorted, async ({page}) => {
  await page.setViewportSize({width:360,height:720})
  const game = createGame([defaultTray,defaultTray],six)
  advance(game,3000,six)
  await load(page,game)
  const tray = page.locator('.board .tray')
  const sort = page.locator('#sort-hand')
  const ours = () => tray.locator('.slot').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-element')))
  const theirs = () => page.locator('.cpu-supply .tile').evaluateAll(nodes => nodes.map(n => n.classList[1]))
  const grouped = ['water','water','fire','fire','grass','grass','ground','electric']
  if (sorted) await sort.press('Enter')
  await tray.evaluate(t => { t.scrollLeft = t.scrollWidth })
  await expect(page.locator('.board .tray-track')).toHaveClass(/more-left/)
  await tap(page,'Escape')
  await page.locator('#save-exit').click({force:true})
  await page.setViewportSize({width:320,height:568})
  await page.reload()
  await resume(page)
  expect(await ours()).toEqual(sorted ? grouped : defaultTray)
  expect(await theirs()).toEqual(sorted ? grouped : defaultTray)
  await expect(tray.locator('.slot').last()).toBeInViewport({ratio:.95,timeout:1500})
  if (!sorted) await sort.press('Enter')
  await sort.press('Enter')
  expect(await ours()).toEqual(defaultTray)
  expect(await theirs()).toEqual(defaultTray)
  await expect(tray.locator('.slot').first()).toBeInViewport({ratio:.95})
})

for (const scenario of [
  { bank: true, rolls: [.4, .4], tip: 'Roll 1–4', won: true },
  { bank: false, rolls: [.4, .4], tip: 'Roll 4', won: true },
  { bank: false, rolls: [0, 0], tip: 'No face can win', won: false },
]) test('last steal face guide · ' + scenario.tip, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const game = heldGem('wager', 1)
  advance(game, 200, () => .4)
  act(game, 1, { type: 'wager' })
  act(game, 1, { type: 'roll' }, six)
  act(game, 1, { type: scenario.bank ? 'hold' : 'roll' }, six)
  for (const roll of scenario.rolls) act(game, 0, { type: 'roll' }, () => roll)
  await load(page, game, .55)
  const guide = page.locator('.bet-guide')
  await expect(guide).toContainText(scenario.bank ? 'held at 6.' : 'busted at 12 (6 + 6).')
  await expect(guide).toContainText(scenario.won ? 'One roll left. You need ' + scenario.tip.slice(5) : 'Last roll. ' + scenario.tip)
  await expect(page.locator('#roll')).toBeInViewport({ ratio: .98 })
  await tap(page, 'r')
  await expect(page.locator('#heading')).toHaveText(scenario.won ? 'Wager stolen' : 'Steal failed')
  expect((await snapshot(page)).hp).toEqual([100, 100])
})

for (const day of [false, true]) test('three-roll bank keeps the steal button anchored · ' + (day ? 'day' : 'night'), async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  const game = heldGem('wager', 1)
  game.inventory[0] = ['charm', 'potion']
  advance(game, 200, six)
  act(game, 1, {type:'wager'})
  for (const value of [.7, .7, .7]) act(game, 1, {type:'roll'}, () => value)
  await load(page, game, .99)
  if (day) {
    await page.locator('#light').press('Enter')
    await expect(page.locator('.board')).toHaveAttribute('data-light', 'day')
  }
  await page.evaluate(() => document.fonts.ready)
  const roll = page.locator('#roll')
  const guide = page.locator('.bet-guide')
  const start = await roll.boundingBox()
  const claim = await guide.locator('.bet-claim').elementHandle()
  const initialClaim = await claim!.boundingBox()
  for (const text of ['Three rolls left.', 'Two rolls left.', 'One roll left. You need 4']) {
    await expect(guide).toContainText('Blaireau banked at 15 (5 + 5 + 5).')
    await expect(guide).toContainText(text)
    await expect(roll).toBeInViewport({ratio:.99})
    expect(await roll.boundingBox()).toEqual(start)
    expect(await claim!.boundingBox()).toEqual(initialClaim)
    if (process.env.PRACTICE_PROOF) await page.screenshot({path:'.cache/bank-'+day+'-'+text[0]+text[1]+'-'+test.info().project.name+'.png'})
    await roll.press('Enter')
  }
  await expect(page.locator('#heading')).toHaveText('Steal failed')
})
