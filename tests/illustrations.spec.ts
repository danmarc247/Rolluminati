import { buildNumber } from '../src/build'
import { test, expect } from '@playwright/test'

for (const [width, height] of [[320,568],[390,844],[430,932]]) {
  test(`rule buttons and illustrated walkthrough at ${width}×${height}`, async ({page, browserName}) => {
    test.setTimeout(60000)
    await page.setViewportSize({width,height})
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.route('**/audio/**', route => route.abort())
    await page.goto('/')
    const click = (id:string) => page.locator('#'+id).click()
    const press = (name:string) => page.getByRole('button',{name,exact:true}).click()
    async function shot(name:string) {
      if (!process.env.DOC_SHOTS || browserName !== 'firefox' || width !== 390) return
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500)
      await page.screenshot({path:`docs/screens/${name}.png`})
    }
    async function check(id:string, name:string) {
      if (id === 'settings-rules') await expect(page.locator('#panel')).toContainText('Build '+buildNumber)
      const button=page.locator('#'+id)
      await button.scrollIntoViewIfNeeded()
      await page.evaluate(() => document.fonts.ready)
      await expect(button).toBeInViewport({ratio:1})
      const metrics=await button.evaluate(el=>{
        const text=Array.from(el.childNodes).find(n=>n.nodeType===3 && n.textContent?.includes('Read the rules'))!
        const r=document.createRange()
        r.selectNodeContents(text)
        const box=el.getBoundingClientRect(), ink=r.getBoundingClientRect()
        const icon=el.querySelector('svg')?.getBoundingClientRect()
        const siblings=Array.from(el.parentElement!.children).filter(n=>n!==el && n.matches('button,.tutorial-actions'))
        return {lines:r.getClientRects().length, height:box.height,
          edge: Math.min((icon?.left??ink.left)-box.left,box.right-ink.right),
          gap: Math.min(100,...siblings.map(n=>{const b=n.getBoundingClientRect()
            return Math.max(b.left-box.right,box.left-b.right,b.top-box.bottom,box.top-b.bottom)}))}
      })
      expect(metrics.lines).toBe(1)
      expect(metrics.height).toBeGreaterThanOrEqual(44)
      expect(metrics.edge).toBeGreaterThanOrEqual(id==='rulebook'||name==='paused'?28:4)
      expect(metrics.gap).toBeGreaterThanOrEqual(0)
      await shot(name)
    }
    await page.locator('#solo').waitFor()
    await shot('night')
    await click('settings')
    await check('settings-rules','settings')
    await click('done')
    await click('eclipse')
    await shot('day')
    await click('learn')
    await press('Throw water die 1')
    await press('Next lesson')
    await press('Throw Fire')
    const arrow = page.locator('.lesson-contact')
    await expect(arrow).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const order = await page.locator('.tutorial-duel').evaluate(field => {
      const row = ['.fire', '.lesson-contact', '.grass', '.generic'].map(selector =>
        field.querySelector(selector)!.getBoundingClientRect())
      return row.every((box, i) => (!i || row[i-1].right <= box.left) &&
        Math.abs(box.top + box.height/2 - row[1].top - row[1].height/2) < 2)
    })
    expect(order).toBe(true)
    await shot('contact')
    await press('Throw Fire again')
    await expect(arrow).toHaveCSS('opacity','0')
    await expect(page.locator('.tutorial-duel .grass')).toHaveCount(0)
    await press('Next lesson')
    await shot('wait')
    await press('Wait')
    await press('Next lesson')
    await press('Throw and start clock')
    await press('Next lesson')
    await press('Stake')
    await press('Roll')
    await press('Hold')
    await press('Practice stealing')
    await press('Roll')
    await press('Roll')
    await shot('steal')
    await press('Next lesson')
    await press('Use Potion')
    await check('rulebook','items')
    await press('Main menu')
    await click('solo')
    await shot('campaign')
    await click('begin')
    await page.locator('.board.live').waitFor()
    await page.locator('.slot').first().click()
    await page.waitForTimeout(1100)
    await shot('table')
    await click('table-menu')
    await click('options')
    await check('settings-rules','paused')
  })
}
