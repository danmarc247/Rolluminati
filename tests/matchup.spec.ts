import { expect, test } from '@playwright/test'
import { elements } from '../src/types'
import { beats } from '../src/engine'

test('editor previews both directions of pip loss for every face without spending a die', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  await page.locator('#solo').click()
  await page.locator('#edit-dice').click()
  const guide = page.locator('.matchup')
  for (const die of elements) {
    await page.locator('[data-pick="' + die + '"]').focus()
    await expect(guide).toHaveAttribute('data-die', die)
    const faces = await guide.locator('span:not(.tile)').allTextContents()
    expect(faces).toEqual([elements.find(a => beats(a,die)),die,elements.find(b => beats(die,b))].filter(Boolean))
    expect(await guide.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await expect(guide).toContainText('No elemental damage')
  await page.locator('[data-pick="grass"]').click()
  await expect(guide).toHaveAttribute('data-die','grass')
  await page.locator('.edit-grid button').nth(1).click()
  await expect(guide).toHaveAttribute('data-die','fire')
})
