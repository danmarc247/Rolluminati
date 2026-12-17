import { expect, test, type Locator } from '@playwright/test'

// Use real touch events in mobile WebKit. Firefox uses the desktop keyboard
// path at a narrow window width. Neither run pretends to be a hardware device.
for (const size of [{width:375,height:635},{width:393,height:852},{width:430,height:932}]) {
  test(`animated tutorial and rulebook navigation at ${size.width}×${size.height}`, async ({page,browserName})=>{
    test.skip(browserName==='chromium','Desktop pointer flows are exercised separately')
    const touch = browserName==='webkit'
    await page.setViewportSize(size)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.route('**/audio/**',route=>route.abort())
    const errors:string[]=[]
    page.on('pageerror',error=>errors.push(error.message))
    const activate = async (target:Locator) => {
      await expect(target).toBeVisible()
      if (touch) await target.tap()
      else await target.press('Enter')
    }
    const byId = (id:string)=>activate(page.locator('#'+id))
    await page.goto('/')
    await byId('learn')
    await activate(page.getByRole('button',{name:'Throw water die 1',exact:true}))
    await byId('tutorial-next')
    const field = page.locator('.tutorial-duel')
    await expect(field).toHaveCSS('border-left-width','0px')
    await expect(field).toHaveCSS('border-right-width','0px')
    await expect(field).toHaveCSS('box-shadow','none')
    const original = await page.locator('.tutorial-duelist .portrait').first().elementHandle()
    const result = page.locator('.tutorial-result')
    // Track distinct feedback animations even when both taps land within one fade.
    await result.evaluate(el=>{
      const seen = new Set<Animation>()
      const observe = () => {
        if (!el.isConnected) return
        for (const effect of el.getAnimations()) if(effect.id==='lesson-ink') seen.add(effect)
        el.setAttribute('data-ink-count',String(seen.size))
        if(seen.size<2) requestAnimationFrame(observe)
      }
      observe()
    })
    await byId('tutorial-fire')
    await expect(result).toHaveAttribute('data-ink-count','1')
    await expect(page.locator('.tutorial-line').first().locator('.tutorial-die')).toHaveCount(1)
    await expect(page.getByRole('img',{name:'grass die showing 1'})).toHaveCount(1)
    await byId('tutorial-fire')
    await expect(result).toHaveAttribute('data-ink-count','2')
    await expect(result).toContainText('Grass disappeared at 0')
    await expect(page.locator('.tutorial-line .grass')).toHaveCount(0)
    await expect(page.locator('.tutorial-line .fire')).toHaveCount(2)
    await expect(page.getByRole('img',{name:'generic die showing 5'})).toBeVisible()
    expect(await original!.evaluate(el=>el.isConnected)).toBe(true)
    await byId('close')
    await byId('settings')
    await byId('settings-rules')
    await byId('panel-sky')
    // Simulate changing available height as browser controls reappear.
    await page.setViewportSize({...size,height:size.height-60})
    await expect(page.locator('#rule-back')).toBeInViewport({ratio:1})
    await byId('rule-back')
    await expect(page.locator('#settings-rules')).toBeFocused()
    await expect(page.locator('#panel-sky')).toHaveAccessibleName('Switch to night')
    await byId('done')
    await expect(page.locator('[data-panel-curtain]')).toHaveCount(0)
    await expect(page.locator('#panel')).toBeHidden()
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
}
