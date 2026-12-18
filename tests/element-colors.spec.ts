import { capturePath } from '../scripts/portraits'
import { test, expect } from '@playwright/test'

// The original picker's purple Ground label differs from the brown combat face.
// The production minifier shortens hex tokens and emits named colors.
function resolvedDieColor(el: Element) {
  const value = getComputedStyle(el).getPropertyValue('--die').trim()
  if (!CSS.supports('color', value)) return ''
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.fillStyle = value
  return ctx.fillStyle
}

const colors = {
  water: '#66aaff',
  fire: '#cf1935',
  grass: '#228b22',
  ground: '#8b4513',
  electric: '#ffff00',
  generic: '#cccccc',
}

test('practice and loadout retain the combat palette in both lights', async ({ page, browserName }) => {
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const press = async (id: string) => page.locator(id).press('Enter')
  const capture = async (name: string) => {
    if (process.env.TUTORIAL_CAPTURES) await page.screenshot({ path: `.cache/lessons/${name}.png` })
  }
  for (const light of ['night', 'day']) {
    if (light === 'day') {
      await press('#eclipse')
      await expect(page.locator('html')).toHaveClass(/daylight/)
    }
    await press('#learn')
    await capture(light + '-throw')
    const electric = page.locator('.tutorial-tray .tile.electric')
    await expect(electric.locator('svg')).toBeVisible()
    await press('button[data-slot="4"]')
    const roll = page.locator('.tutorial-die.electric')
    expect(await roll.evaluate(resolvedDieColor)).toBe(
      colors.electric,
    )
    await expect(roll.locator('i')).toHaveCSS('background-color', 'rgb(40, 27, 10)')
    await press('#tutorial-next')
    await capture(light + '-counter')
    await press('#tutorial-fire')
    await press('#tutorial-fire')
    await press('#tutorial-next')
    await capture(light + '-wait')
    await press('#close')
    await press('#solo')
    await press('#edit-dice')
    if (process.env.DOC_SHOTS && browserName === 'firefox') {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({path: capturePath(`docs/screens/${light}-palette.png`)})
    }
    await capture(light + '-palette')
    await expect(page.locator('.palette .tile.fire .ruby-glaze')).toHaveCSS('mix-blend-mode', 'screen')
    await expect(page.locator('.palette .tile.ground .ruby-glaze')).toHaveCount(0)
    for (const [name, color] of Object.entries(colors)) {
      const tile = page.locator('.palette .tile.' + name)
      expect(await tile.evaluate(resolvedDieColor)).toBe(color)
    }
    await press('#close')
    await press('#back-home')
  }
})

test('the first practice throw leaves the tray and lands below the CPU reserve', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/')
  await page.locator('#learn').press('Enter')
  const field = page.locator('.practice-field')
  await expect(field.locator('.practice-reserve .tile')).toHaveCount(8)
  await expect(field.locator('.practice-lane .tutorial-die')).toHaveCount(0)
  const slot = page.locator('.tutorial-tray [data-slot="7"]')
  await slot.press('Enter')
  await expect(slot).toHaveClass(/spent/)
  await expect(page.locator('.tutorial-tray .tutorial-die')).toHaveCount(0)
  const roll = field.locator('.local .tutorial-die')
  await expect(roll).toHaveAccessibleName('grass die showing 1')
  await expect(field.locator('.rival')).toContainText('No dice in play')
  await expect(field.locator('.local')).toContainText('You control the zone')
  await expect(page.locator('#tutorial-next')).toBeInViewport({ratio:.98})
  const [reserve, rival, mine, hand] = await page.locator('.practice-reserve, .practice-lane, .tutorial-tray')
    .evaluateAll(rows => rows.map(row => row.getBoundingClientRect().toJSON()))
  expect(reserve.bottom).toBeLessThanOrEqual(rival.top + 1)
  expect(rival.bottom).toBeLessThanOrEqual(mine.top + 1)
  expect(mine.bottom).toBeLessThanOrEqual(hand.top)
})

for (const day of [false, true]) {
  test('optional silver shield preserves both Grass pips in ' + (day ? 'day' : 'night'), async ({page}) => {
    await page.setViewportSize(day ? {width:390,height:844} : {width:320,height:568})
    await page.goto('/')
    const press = async (id: string) => page.locator(id).press('Enter')
    if (day) await press('#eclipse')
    await press('#learn')
    await press('button[data-slot="1"]')
    await press('#tutorial-next')
    await press('#tutorial-fire')
    await press('#tutorial-fire')
    await expect(page.locator('#tutorial-next')).toBeFocused()
    await expect(page.locator('#tutorial-swap')).toBeInViewport()
    await press('#tutorial-swap')
    await expect(page.locator('#tutorial-fire')).toBeFocused()
    const field = page.locator('.tutorial-duel')
    const grass = field.locator('.grass')
    const silver = field.locator('.generic[aria-label*="5"]')
    await expect(silver).toBeVisible()
    await expect(grass).toBeVisible()
    expect((await silver.boundingBox())!.x).toBeLessThan((await grass.boundingBox())!.x)
    await press('#tutorial-fire')
    await expect(field.locator('.fire i')).toHaveCount(1)
    expect(await field.locator('.fire').first().evaluate(resolvedDieColor)).toBe(colors.fire)
    await expect(grass.locator('i')).toHaveCount(2)
    await expect(silver.locator('i')).toHaveCount(5)
    await expect(page.locator('.tutorial-result')).toContainText('Raven leads 7 to 1')
    if (process.env.TUTORIAL_CAPTURES) await page.screenshot({path:'.cache/shield-'+day+'-'+test.info().project.name+'.png'})
    await press('#tutorial-next')
    await expect(page.getByRole('heading', {name:'When to wait'})).toBeVisible()
  })
}

test('practice groups both hands without changing the throw behind each tile', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  await page.locator('#learn').press('Enter')
  const sort = page.locator('#tutorial-sort')
  const hand = page.locator('.tutorial-tray button')
  const reserve = page.locator('.practice-reserve .tile')
  await expect(sort).toBeInViewport({ratio:.98})
  await sort.click()
  await expect(sort).toHaveText('Original')
  await expect(hand.nth(1)).toHaveAttribute('data-slot','6')
  await expect(hand.nth(1)).toHaveAccessibleName('Throw water die 2')
  await expect(reserve.nth(1)).toHaveClass(/water/)
  await expect(page.locator('.tutorial-result')).toContainText('matching elements')
  await sort.click()
  await expect(hand.nth(1)).toHaveAttribute('data-slot','1')
  await expect(hand.nth(1)).toHaveAccessibleName('Throw fire die 2')
  await expect(reserve.nth(1)).toHaveClass(/fire/)
  await sort.click()
  await hand.nth(1).click()
  await expect(page.locator('.practice-roll .tutorial-die')).toHaveAccessibleName('water die showing 1')
  await expect(page.locator('.tutorial-tray .spent')).toHaveAttribute('data-slot','6')
  await expect(sort).toHaveCount(0)
  await expect(page.locator('#tutorial-next')).toBeInViewport({ratio:.98})
})

test('portrait practice teaches a scrollable hand and resets its position on sort', async ({page,browserName}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  await page.locator('#learn').press('Enter')
  const hand = page.locator('.tutorial-tray')
  const track = page.locator('.practice-hand .tray-track')
  await expect(track).toBeVisible()
  await expect(track).toHaveClass(/more-right/)
  await expect(page.locator('.practice-swipe')).toBeVisible()
  const last = hand.locator('button').last()
  await expect(last).not.toBeInViewport()
  await hand.evaluate(el => {el.scrollLeft = el.scrollWidth})
  await expect(last).toBeInViewport({ratio:.97})
  await expect(track).toHaveClass(/more-left/)
  await expect(track).not.toHaveClass(/more-right/)
  await page.locator('#tutorial-sort').press('Enter')
  await expect(track).not.toHaveClass(/more-left/)
  await expect(hand.locator('button').first()).toBeInViewport({ratio:.97})
  await hand.evaluate(el => {el.scrollLeft = el.scrollWidth})
  const element = await last.getAttribute('aria-label')
  if (browserName === 'webkit') await last.tap()
  else await last.press('Enter')
  await expect(page.locator('.practice-roll .tutorial-die')).toHaveAccessibleName(element!.split(' ')[1] + ' die showing 1')
})
