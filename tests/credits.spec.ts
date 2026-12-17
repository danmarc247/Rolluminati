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
