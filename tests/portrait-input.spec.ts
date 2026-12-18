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
    const grass = field.locator('.grass')
    const enamel = await grass.elementHandle()
    const pip = await grass.locator('i').last().elementHandle()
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
    expect(await enamel!.evaluate(node => node.isConnected)).toBe(true)
    expect(await pip!.evaluate(node => node.isConnected)).toBe(true)
    if (size.width === 393) {
      await expect(grass.locator('i')).toHaveCount(1)
      await expect.poll(() => grass.evaluate(node => {
        const die = node.getBoundingClientRect()
        const dot = node.querySelector('i')!.getBoundingClientRect()
        return Math.hypot(dot.x + dot.width/2 - die.x - die.width/2,
          dot.y + dot.height/2 - die.y - die.height/2)
      })).toBeLessThan(1)
    }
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

test('the first Fire moves the surviving pip exactly one cell and leaves the silver die still', async ({page}) => {
  await page.setViewportSize({width:320,height:568})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/audio/**', route => route.abort())
  await page.goto('/')
  await page.locator('#learn').press('Enter')
  await page.getByRole('button',{name:'Throw water die 1',exact:true}).press('Enter')
  await page.locator('#tutorial-next').press('Enter')
  const poses = await page.locator('.tutorial-duel').evaluate(field => {
    const grass = field.querySelector('.grass')!
    const silver = field.querySelector('.generic[aria-label="generic die showing 5"]')!
    const pip = grass.querySelector('i:last-child')!
    const read = () => {
      const die = grass.getBoundingClientRect()
      const dot = pip.getBoundingClientRect()
      return [dot.x + dot.width/2 - die.x - die.width/2,
        dot.y + dot.height/2 - die.y - die.height/2, silver.getBoundingClientRect().x]
    }
    const before = read()
    document.querySelector<HTMLButtonElement>('#tutorial-fire')!.click()
    const slide = pip.getAnimations().find(a => a.id === 'lesson-pip-center')!
    slide.pause()
    return [before, ...[0,335,505].map(time => { slide.currentTime = time; return read() })]
  })
  const [before, start, middle, end] = poses
  for (const axis of [0,1]) {
    expect(before[axis]).toBeGreaterThan(3)
    expect(Math.abs(start[axis]-before[axis])).toBeLessThan(1)
    expect(Math.abs(middle[axis]-before[axis]/2)).toBeLessThan(1)
    expect(Math.abs(end[axis])).toBeLessThan(1)
  }
  expect(poses.every(pose => pose[2] === before[2])).toBe(true)
})

test('survival counter keeps the four corners and centres the fifth pip', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  for (const id of ['#learn', '.tutorial-tray button', '#tutorial-next', '#tutorial-fire', '#tutorial-fire',
    '#tutorial-next', '#tutorial-wait', '#tutorial-survive']) await page.locator(id).first().press('Enter')
  const poses = await page.locator('.tutorial-duel').evaluate(field => {
    const grass = field.querySelector('.grass')!
    const pips = grass.querySelectorAll('i')
    const position = (i: number) => {
      const pip = pips[i].getBoundingClientRect()
      const box = grass.getBoundingClientRect()
      return [pip.x + pip.width / 2 - box.x - box.width / 2, pip.y + pip.height / 2 - box.y - box.height / 2]
    }
    const corners = () => [0, 1, 4, 5].map(position)
    const before = corners()
    document.querySelector<HTMLButtonElement>('#tutorial-fire')!.click()
    const slide = pips[3].getAnimations().find(a => a.id === 'lesson-pip-center')!
    slide.pause()
    const path = [0, 335, 505].map(time => { slide.currentTime = time; return position(3) })
    return { before, after: corners(), path }
  })
  expect(poses.before).toEqual(poses.after)
  const [start, middle, end] = poses.path
  expect(start[0]).toBeGreaterThan(3)
  expect(Math.abs(middle[0] - start[0] / 2)).toBeLessThan(1)
  expect(Math.abs(end[0])).toBeLessThan(1)
  expect(poses.path.every(point => Math.abs(point[1]) < 1)).toBe(true)
  await expect(page.locator('.tutorial-die.grass i')).toHaveCount(5)
})
