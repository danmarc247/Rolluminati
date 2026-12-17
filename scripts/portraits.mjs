import { firefox, chromium, webkit } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
const size = process.argv[2] || '390x844'
const app = process.argv[3] || 'firefox'
const [width, height] = size.split('x').map(Number)
if (width >= height) throw Error('Use a portrait viewport')
const dest = process.env.OUT || '.cache/' + app + size
await mkdir(dest, { recursive: true })
const browser = await { firefox, chromium, webkit }[app].launch(
  app === 'firefox'
    ? { firefoxUserPrefs: { 'media.volume_scale': '0.0' } }
    : app === 'chromium'
      ? { args: ['--mute-audio'] }
      : {},
)
try {
  const p = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    reducedMotion: 'no-preference',
  })
  p.on('pageerror', (e) => console.error(e))
  p.on('response', (r) => {
    if (r.status() >= 400) console.error(r.status(), r.url())
  })
  await p.goto(process.env.URL || 'http://127.0.0.1:5182')
  const snap = async (label) => {
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(500)
    await p.screenshot({ path: dest + '/' + label + '.png' })
  }
  const click = (id) => p.locator('#' + id).click()
  await p.waitForTimeout(800)
  console.log(await p.locator('.paper img').evaluateAll((imgs) => imgs.map((im) => im.currentSrc)))
  for (const theme of ['night', 'day']) {
    if (theme === 'day') {
      await click('eclipse')
      await p.waitForTimeout(3800)
    }
    await snap(theme)
    await click('settings')
    await snap(theme + '-settings')
    await click('credits')
    await p.locator('.credits').waitFor()
    await p.waitForTimeout(720)
    await snap(theme + '-credits')
    await click('return')
    await click('done')
    await click('solo')
    await p.waitForTimeout(1000)
    await click('animal')
    await snap(theme + '-cast')
    if (theme === 'night') {
      await click('back-home')
      await p.waitForTimeout(1150)
    }
  }
  await click('begin')
  await p.locator('.board.live').waitFor()
  await p.locator('.slot').nth(7).click()
  await p.waitForTimeout(1000)
  await snap('day-table')
  await click('light')
  await p.waitForTimeout(3700)
  await p.locator('.slot').nth(0).click()
  await p.waitForTimeout(550)
  await snap('night-table')
  console.log('renderer', await p.locator('.zone').getAttribute('class'))
} finally {
  await browser.close()
}
