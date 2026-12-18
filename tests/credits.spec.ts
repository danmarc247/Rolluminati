import { test, expect } from '@playwright/test'
import { defaultTray } from '../src/types'

test('all six credits have matching roles and names in both prints', async ({ page }) => {
  await page.addInitScript((tray) => localStorage.setItem('rolluminati.1', JSON.stringify({
    tray, difficulty: 'easy', animal: 0, opponent: 1, effects: false, music: false, ambience: false,
    wins: 0, losses: 0, inventory: [], cover: 'nocturne', field: 'eclipse', reduce: true,
  })), defaultTray)
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  await page.locator('#credits').press('Enter')
  const rows = page.locator('.credits dl div')
  await expect(rows).toHaveCount(6)
  await expect(rows.nth(4).locator('dt')).toHaveText('Yelling at the machines')
  await expect(rows.nth(4).locator('dd')).toHaveText('Coalbucket')
  await expect(page.locator('.credits .portrait')).toHaveCount(4)
  await page.evaluate(() => document.fonts.ready)
  for(const light of ['night','day']) {
    if(light==='day') {
      await page.locator('#panel-sky').press('Enter')
      await expect(page.locator('html')).toHaveClass(/daylight/)
    }
    for(const [width,height] of [[320,568],[390,844],[430,932]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      const details=await rows.evaluateAll(rows=>rows.map(row=>{
        const role=row.querySelector('dt')!
        const name=row.querySelector('dd')!
        const roleText=document.createRange()
        roleText.selectNodeContents(role)
        const box=name.getBoundingClientRect()
        const text=roleText.getBoundingClientRect()
        const ink=getComputedStyle(name)
        return {
          font:[ink.fontSize, ink.fontWeight, ink.fontFamily, ink.color],
          lines:roleText.getClientRects().length, gap:box.left-text.right, edge:box.right,
          overflow: row.scrollWidth - row.clientWidth,
        }
      }))
      for(const row of details){
        expect(row.font).toEqual(details[0].font)
        expect(row.lines, JSON.stringify({row,width,light})).toEqual(1)
        expect(row.gap).toBeGreaterThan(4)
        expect(row.edge).toBeCloseTo(details[0].edge, 0)
        expect(row.overflow).toBeLessThanOrEqual(1)
      }
      const overflow = await page.locator('#panel').evaluate(p => p.scrollHeight - p.clientHeight)
      expect(overflow).toBeLessThanOrEqual(1)
      if(process.env.CREDIT_CAPTURES) await page.screenshot({path:`.cache/credits/${light}-${width}.png`})
    }
  }
  await page.locator('#return').press('Enter')
  await expect(page.locator('#heading')).toHaveText('Settings')
})

test('compact Settings keeps Done and the credits link in view in both palettes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  const panel = page.locator('#panel')
  const credits = panel.getByRole('button', { name: 'Music & credits', exact: true })
  const done = panel.getByRole('button', { name: 'Done', exact: true })
  for (const light of ['night', 'day']) {
    if (light === 'day') await panel.locator('#panel-sky').press('Enter')
    await expect(page.locator('html')).toHaveClass(light === 'day' ? /\bdaylight\b/ : /^(?!.*\bdaylight\b)/)
    await page.evaluate(() => document.fonts.ready)
    await expect.poll(() => panel.evaluate((node) => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1)
    await expect.poll(() => panel.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1)
    for (const button of [panel.getByRole('button', { name: 'Read the rules', exact: true }), credits, done]) {
      await expect(button).toBeInViewport({ ratio: 1 })
      const bounds = await button.boundingBox()
      expect(bounds?.height).toBeGreaterThanOrEqual(44)
    }
    await credits.press('Enter')
    await expect(panel.getByRole('heading', { name: 'The credits' })).toBeFocused()
    await panel.getByRole('button', { name: 'Settings', exact: true }).press('Enter')
    await expect(credits).toBeFocused()
  }
  await done.press('Enter')
  await expect(panel).toBeHidden()
})

test('credits returns to the opener after a viewport shrink, Escape or close button', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:390,height:844})
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  const credits = page.locator('#credits')
  for (const exit of ['Escape', 'close', 'return']) {
    await credits.press('Enter')
    await page.setViewportSize({width:320,height:420})
    if (exit === 'Escape') await page.keyboard.press('Escape')
    else await page.locator('#' + exit).press('Enter')
    await expect(credits).toBeFocused()
    await expect(credits).toBeInViewport({ratio:0.99})
    await page.keyboard.press('Tab')
    await expect(page.locator('#done')).toBeFocused()
  }
})

test('muted score discloses the next-track action and keeps its title through credits', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  const track = page.locator('#track')
  const next = page.locator('#next-track')
  const music = page.locator('#music-switch')
  await page.locator('#settings').press('Enter')
  for (const day of [false,true]) {
    if (day) await page.locator('#panel-sky').press('Enter')
    await expect(next).toHaveAccessibleName('Next track')
    const original = await track.getAttribute('title')
    await expect(next).toHaveAccessibleDescription('Now playing. ' + original)
    await music.press('Enter')
    await expect(next).toHaveAccessibleName('Turn music on and play next track')
    await expect(next.locator('small')).toHaveText('Music off · Play next')
    await expect(next).toHaveAccessibleDescription('Selected. ' + original)
    await page.locator('#credits').press('Enter')
    await page.locator('#return').press('Enter')
    await expect(next).toHaveAccessibleDescription('Selected. ' + original)
    await expect(music).toHaveAttribute('aria-checked','false')
    await next.press('Enter')
    await expect(music).toHaveAttribute('aria-checked','true')
    await expect(track).not.toHaveAttribute('title',original!)
    await expect(next).toHaveAccessibleDescription('Now playing. ' + await track.getAttribute('title'))
    await expect(next).toBeFocused()
    await expect(page.locator('#done')).toBeInViewport({ratio:.99})
  }
})

test('keyboard focus follows the round controls at the narrowest width', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  await page.locator('#credits').press('Enter')
  for (const id of ['panel-sky','close']) {
    const control = page.locator('#'+id)
    await control.focus()
    await expect(control).toHaveCSS('border-radius','50%')
    await expect(control).toHaveCSS('outline-width','2px')
    await expect(control).toBeInViewport({ratio:1})
  }
})
