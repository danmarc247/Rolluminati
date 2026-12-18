import { expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { defaultTray } from '../src/types'

async function waitForGesture(page: Page, ornament: Locator, gesture: 'mouth' | 'wing' | 'fingers' | 'head') {
  await expect.poll(async () => {
    await page.clock.fastForward(400)
    return await ornament.getAttribute('data-gesture') ?? ''
  }, { intervals: [20, 40, 100], timeout: 8000 }).toMatch(new RegExp('\\b' + gesture + '\\b'))
  // Move off the zero-displacement first frame into the eased gesture.
  await page.clock.fastForward(400)
}

function swatch(ornament: Locator, region: [number, number, number, number]) {
  return ornament.evaluate((node: HTMLCanvasElement, region) => {
    const { data } = node.getContext('2d')!.getImageData(...region)
    let hash = 0
    for (let i = 0; i < data.length; i += 4) {
      hash = Math.imul(hash, 31) + data[i]
      hash = Math.imul(hash, 31) + data[i + 1]
      hash = Math.imul(hash, 31) + data[i + 2]
    }
    return hash
  }, region)
}

async function expectRegistration(ornament: Locator, left: number, top: number, width: number, height: number) {
  const measured = await ornament.evaluate((node) => {
    const paper = node.closest('.paper')!.getBoundingClientRect()
    const detail = node.getBoundingClientRect()
    return {
      x: (detail.left - paper.left) / paper.width,
      y: (detail.top - paper.top) / paper.height,
      width: detail.width / paper.width,
      height: detail.height / paper.height,
    }
  })
  expect(measured.x).toBeCloseTo(left, 3)
  expect(measured.y).toBeCloseTo(top, 3)
  expect(measured.width).toBeCloseTo(width, 3)
  expect(measured.height).toBeCloseTo(height, 3)
}

test('night ornament mouth and wing move autonomously while the artwork stays registered', async ({ page }) => {
  test.setTimeout(45_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript((tray) => {
    Math.random = () => 0.25
    localStorage.setItem('rolluminati.1', JSON.stringify({
      tray, difficulty: 'easy', animal: 0, opponent: 1, music: false, ambience: false, effects: false,
      reduce: false, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [],
    }))
  }, defaultTray)
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 10_000))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const ornament = page.locator('.corner-ornament')
  await expect.poll(async () => {
    await page.clock.fastForward(250)
    return page.evaluate(() => document.querySelector('.corner-ornament')?.getAttribute('width'))
  }).toBe('134')
  await expectRegistration(ornament, 718 / 864, 1658 / 1821, 134 / 864, 91 / 1821)
  const mouth = await swatch(ornament, [10, 55, 24, 21])
  const wing = await swatch(ornament, [64, 15, 58, 38])

  await waitForGesture(page, ornament, 'mouth')
  if (process.env.ORNAMENT_PROOF) await page.screenshot({ path: test.info().outputPath('mouth.png') })
  expect(await swatch(ornament, [10, 55, 24, 21])).not.toBe(mouth)
  expect(await swatch(ornament, [64, 15, 58, 38])).toBe(wing)
  await waitForGesture(page, ornament, 'wing')
  if (process.env.ORNAMENT_PROOF) await page.screenshot({ path: test.info().outputPath('wing.png') })
  expect(await swatch(ornament, [64, 15, 58, 38])).not.toBe(wing)
  expect(await swatch(ornament, [10, 55, 24, 21])).toBe(mouth)

  // Background the page mid-gesture. On return the drawing should rest
  // until its next scheduled gesture, without replaying missed frames.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(ornament).toHaveCSS('opacity', '0')
  await page.clock.fastForward(60_000)
  await expect(ornament).not.toHaveAttribute('data-gesture', /\S/)
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(250)
  await expect(ornament).not.toHaveAttribute('data-gesture', /\S/)
  await waitForGesture(page, ornament, 'mouth')
  expect(await swatch(ornament, [10, 55, 24, 21])).not.toBe(mouth)

  await page.setViewportSize({ width: 1250, height: 830 })
  await expect(ornament).toHaveAttribute('width', '127')
  await expectRegistration(ornament, 1444 / 1586, 840 / 992, 127 / 1586, 78 / 992)
  await waitForGesture(page, ornament, 'mouth')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(ornament).toHaveCSS('opacity', '0')
  await page.clock.fastForward(30_000)
  await expect(ornament).not.toHaveAttribute('data-gesture', /\S/)
})

test('night flute player articulates the fingers and nods while keeping the flute in place', async ({ page }) => {
  test.setTimeout(45_000)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.addInitScript((tray) => {
    Math.random = () => 0.25
    localStorage.setItem('rolluminati.1', JSON.stringify({
      tray, difficulty: 'easy', animal: 0, opponent: 1, music: false, ambience: false, effects: false,
      reduce: false, cover: 'nocturne', field: 'eclipse', wins: 0, losses: 0, inventory: [],
    }))
  }, defaultTray)
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({ time: epoch })
  await page.clock.pauseAt(new Date(epoch.getTime() + 10_000))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const ornament = page.locator('.flute-ornament')
  await expect.poll(async () => {
    await page.clock.fastForward(250)
    return page.evaluate(() => document.querySelector('.flute-ornament')?.getAttribute('width'))
  }).toBe('75')
  await expectRegistration(ornament, 60 / 864, 1686 / 1821, 75 / 864, 68 / 1821)
  const fingers = await swatch(ornament, [46, 38, 24, 17])
  const head = await swatch(ornament, [13, 13, 22, 18])
  const fluteBell = await swatch(ornament, [65, 53, 6, 8])

  await waitForGesture(page, ornament, 'fingers')
  if (process.env.ORNAMENT_PROOF) await page.screenshot({ path: test.info().outputPath('flute-fingers.png') })
  expect(await swatch(ornament, [46, 38, 24, 17])).not.toBe(fingers)
  expect(await swatch(ornament, [13, 13, 22, 18])).toBe(head)
  expect(await swatch(ornament, [65, 53, 6, 8])).toBe(fluteBell)
  await waitForGesture(page, ornament, 'head')
  if (process.env.ORNAMENT_PROOF) await page.screenshot({ path: test.info().outputPath('flute-head.png') })
  expect(await swatch(ornament, [13, 13, 22, 18])).not.toBe(head)
  expect(await swatch(ornament, [46, 38, 24, 17])).toBe(fingers)
  expect(await swatch(ornament, [65, 53, 6, 8])).toBe(fluteBell)

  await page.setViewportSize({ width: 1250, height: 830 })
  await expect(ornament).toHaveAttribute('width', '76')
  await expectRegistration(ornament, 76 / 1586, 850 / 992, 76 / 1586, 70 / 992)
  await waitForGesture(page, ornament, 'fingers')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(ornament).toHaveCSS('opacity', '0')
  await page.clock.fastForward(30_000)
  await expect(ornament).not.toHaveAttribute('data-gesture', /\S/)
})

test('the bird beside the candle nods and ruffles its wing independently', async ({page}) => {
  await page.setViewportSize({width:393,height:657})
  await page.emulateMedia({reducedMotion:'no-preference'})
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(epoch.getTime()+1000))
  await page.goto('/')
  const bird = page.locator('.bird-ornament')
  await expect(bird).toHaveAttribute('width','106')
  await expectRegistration(bird,742/864,932/1821,106/864,128/1821)
  const head = await swatch(bird,[62,34,32,28])
  const wing = await swatch(bird,[22,78,33,23])
  await waitForGesture(page,bird,'head')
  expect(await swatch(bird,[62,34,32,28])).not.toBe(head)
  expect(await swatch(bird,[22,78,33,23])).toBe(wing)
  await waitForGesture(page,bird,'wing')
  expect(await swatch(bird,[22,78,33,23])).not.toBe(wing)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(bird).toHaveCSS('opacity','0')
})

test('opening Settings holds the bird mid-gesture and resumes from that pose', async ({page}) => {
  await page.setViewportSize({width:390,height:844})
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.route('**/audio/**', route => route.abort())
  const epoch = new Date('2026-01-03T00:00:00Z')
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(epoch.getTime()+1000))
  await page.goto('/')
  const bird = page.locator('.bird-ornament')
  await waitForGesture(page,bird,'head')
  const neck: [number,number,number,number] = [62,34,32,28]
  const pose = await swatch(bird,neck)
  const cover = page.locator('.cover.paired')
  await cover.evaluate(node => node.setAttribute('data-faint-plate','night'))
  await page.clock.runFor(250)
  expect(await swatch(bird,neck)).toBe(pose)
  await cover.evaluate(node => node.setAttribute('data-faint-plate','day'))
  await page.locator('#settings').press('Enter')
  await expect(page.locator('.cover.paired')).toHaveAttribute('data-motion-asleep','')
  await page.clock.fastForward(30_000)
  await expect(bird).toHaveCSS('opacity','1')
  expect(await swatch(bird,neck)).toBe(pose)
  await page.locator('#done').press('Enter')
  await page.clock.runFor(280)
  await expect(bird).toHaveAttribute('data-gesture', /head/)
  expect(await swatch(bird,neck)).not.toBe(pose)
})
