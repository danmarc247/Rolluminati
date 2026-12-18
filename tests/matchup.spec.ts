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

test('temporary previews return to the selected slot and unchanged dice keep their enamel', async ({page}) => {
  await page.setViewportSize({width:375,height:667})
  await page.goto('/')
  await page.locator('#solo').click()
  await page.locator('#edit-dice').click()
  const guide = page.locator('.matchup')
  const slots = page.locator('.edit-grid button')
  const first = await slots.first().elementHandle()
  const last = await slots.last().locator('.tile').elementHandle()
  await slots.nth(1).press('Enter')
  const water = page.locator('[data-pick="water"]')
  await water.dispatchEvent('pointerenter', {pointerType:'mouse'})
  await expect(guide).toHaveAttribute('data-die','water')
  await water.dispatchEvent('pointerleave', {pointerType:'mouse'})
  await expect(guide).toHaveAttribute('data-die','fire')
  await water.focus()
  await expect(guide).toHaveAttribute('data-die','water')
  await page.locator('#reset').focus()
  await expect(guide).toHaveAttribute('data-die','fire')
  await water.click()
  await expect(slots.nth(1)).toHaveAccessibleName('Slot 2, water')
  await expect(slots.nth(2)).toHaveAttribute('aria-pressed','true')
  expect(await first!.evaluate(node => node.isConnected)).toBe(true)
  expect(await last!.evaluate(node => node.isConnected)).toBe(true)
})
