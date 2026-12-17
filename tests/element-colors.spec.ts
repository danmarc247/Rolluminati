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
  fire: '#ff6666',
  grass: '#228b22',
  ground: '#8b4513',
  electric: '#ffff00',
  generic: '#cccccc',
}

test('practice and loadout retain the combat palette in both lights', async ({ page }) => {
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
    await capture(light + '-palette')
    for (const [name, color] of Object.entries(colors)) {
      const tile = page.locator('.palette .tile.' + name)
      expect(await tile.evaluate(resolvedDieColor)).toBe(color)
    }
    await press('#close')
    await press('#back-home')
  }
})
