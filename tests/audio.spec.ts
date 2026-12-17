import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type ControlPlayback = { file: string; offset: number; duration: number }
type AudioProbe = { decoded: string[]; plays: ControlPlayback[]; tones: OscillatorType[] }
type Theme = 'day' | 'night'

declare global {
  interface Window {
    audioProbe: AudioProbe
  }
}

async function probeControls(page: Page) {
  await page.clock.install()
  await page.addInitScript(() => {
    window.audioProbe = { decoded: [], plays: [], tones: [] }
    const encoded = new WeakMap<ArrayBuffer, string>()
    const decoded = new WeakMap<AudioBuffer, string>()

    // Keep the real browser graph running at zero output, even in projects
    // whose browser does not support a command-line mute flag.
    const muted = new WeakMap<BaseAudioContext, GainNode>()
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value: function (this: AudioNode, destination: AudioNode | AudioParam, ...ports: number[]) {
        if (this.context instanceof AudioContext && destination === this.context.destination) {
          let sink = muted.get(this.context)
          if (!sink) {
            sink = this.context.createGain()
            sink.gain.value = 0
            Reflect.apply(connect, sink, [destination])
            muted.set(this.context, sink)
          }
          return Reflect.apply(connect, this, [sink, ...ports])
        }
        return Reflect.apply(connect, this, [destination, ...ports])
      },
    })

    const fetchResource = window.fetch
    window.fetch = async (...args) => {
      const response = await fetchResource(...args)
      const file = new URL(response.url, location.href).pathname.split('/').at(-1)
      if (
        file &&
        /^(?:(?:controls|latch)-(?:day|night)|(?:dice|chamber)-(?:day|night)-[1-5])\.(ogg|mp3)$/.test(file)
      ) {
        const original = response.arrayBuffer.bind(response)
        response.arrayBuffer = async () => {
          const bytes = await original()
          encoded.set(bytes, file)
          return bytes
        }
      }
      return response
    }

    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = function (...args) {
      const file = encoded.get(args[0])
      return decode.apply(this, args).then((sample) => {
        if (file) {
          decoded.set(sample, file)
          window.audioProbe.decoded.push(file)
        }
        return sample
      })
    }

    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file) window.audioProbe.plays.push({ file, offset: args[1] ?? 0, duration: args[2] ?? 0 })
      return start.apply(this, args)
    }
    const startTone = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      window.audioProbe.tones.push(this.type)
      return startTone.apply(this, args)
    }
  })
  await page.goto('/')
}

const controls = (page: Page) =>
  page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('controls-')))
const latches = (page: Page) =>
  page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('latch-')))
const toneCount = (page: Page) => page.evaluate(() => window.audioProbe.tones.length)
const ready = (page: Page, theme: Theme, bank: 'controls' | 'latch' = 'controls') =>
  expect
    .poll(() =>
      page.evaluate(
        (stem) => window.audioProbe.decoded.some((file) => file.startsWith(`${stem}.`)),
        `${bank}-${theme}`,
      ),
    )
    .toBe(true)
const beat = (page: Page) => page.clock.fastForward(260)
const slot = 0.64
const latchSlot = 0.8

async function expectTake(page: Page, theme: Theme, family: number) {
  await expect
    .poll(async () => {
      const current = (await controls(page)).at(-1)
      if (!current) return undefined
      return {
        theme: current.file.split('.')[0],
        family: Math.floor(Math.round(current.offset / slot) / 4),
        duration: current.duration,
      }
    })
    .toEqual({ theme: `controls-${theme}`, family, duration: slot })
}

async function onlyLatch(page: Page, theme: Theme, activate: () => Promise<void>) {
  const before = (await latches(page)).length
  const generic = (await controls(page)).length
  const tones = await toneCount(page)
  await activate()
  await beat(page)
  const takes = (await latches(page)).slice(before)
  expect(takes).toHaveLength(1)
  const [take] = takes
  expect(take.file).toMatch(new RegExp(`^latch-${theme}\\.(ogg|mp3)$`))
  expect(take.duration).toBe(latchSlot)
  const index = Math.round(take.offset / latchSlot)
  expect(take.offset).toBeCloseTo(index * latchSlot, 5)
  expect(await controls(page)).toHaveLength(generic)
  expect(await toneCount(page)).toBe(tones)
  return index
}

async function warmSettings(page: Page, theme: Theme) {
  await page.locator('#settings').press('Enter')
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  // The cold opening may use the short synthesized latch while the file decodes.
  await ready(page, theme, 'latch')
  await ready(page, theme)
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
}

test('real controls select the correct foley and switch to the other lazy bank', async ({ page }) => {
  test.setTimeout(60_000)
  const transfers: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.includes('/audio/controls-')) transfers.push(path)
  })
  await probeControls(page)
  await expect(page.locator('#settings')).toBeVisible()
  expect(transfers).toEqual([])

  await page.locator('#settings').click()
  await ready(page, 'night')
  expect(transfers.every((path) => path.includes('controls-night.'))).toBe(true)
  await beat(page)

  await page.getByRole('button', { name: 'Music & credits' }).click()
  await expect(page.getByRole('heading', { name: 'The credits' })).toBeVisible()
  await expectTake(page, 'night', 0) // brass
  await beat(page)

  await page.locator('#return').click()
  await expectTake(page, 'night', 4) // return
  await beat(page)

  const slider = page.getByRole('slider', { name: 'CPU difficulty' })
  await slider.press('ArrowLeft')
  await expect(slider).toHaveAttribute('aria-valuetext', 'easy')
  await expectTake(page, 'night', 2) // notch
  await beat(page)

  await page.getByRole('switch', { name: 'Music' }).click()
  await expectTake(page, 'night', 1) // switch
  await beat(page)
  await page.getByRole('button', { name: 'Done' }).click()

  const toggle = page.locator('#eclipse')
  await toggle.click()
  await expect(toggle).toHaveAccessibleName('Switch to night')
  await page.clock.fastForward(3700)
  expect(transfers.some((path) => path.includes('controls-day.'))).toBe(false)
  await page.locator('#settings').click()
  await ready(page, 'day')
  await beat(page)
  await page.getByRole('button', { name: 'Music & credits' }).click()
  await expectTake(page, 'day', 0)
  await beat(page)
  await page.locator('#return').click()
  await beat(page)
  await page.getByRole('button', { name: 'Done' }).click()
  await beat(page)
  await page.locator('#solo').click()
  await expectTake(page, 'day', 3) // entrance after the day bank is decoded
})

test('Settings alternates both latch takes per direction without a second generic sound', async ({
  page,
}) => {
  await probeControls(page)
  expect(await latches(page)).toEqual([])
  for (const theme of ['night', 'day'] as const) {
    if (theme === 'day') {
      await page.locator('#eclipse').press('Enter')
      await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to night')
      await page.clock.fastForward(3700)
    }
    await warmSettings(page, theme)
    const pulls: number[] = []
    const catches: number[] = []
    for (const dismiss of ['#done', '#close', 'Escape']) {
      pulls.push(await onlyLatch(page, theme, () => page.locator('#settings').press('Enter')))
      await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
      catches.push(
        await onlyLatch(page, theme, () =>
          dismiss === 'Escape' ? page.keyboard.press(dismiss) : page.locator(dismiss).press('Enter'),
        ),
      )
      await expect(page.locator('#panel')).toBeHidden()
    }
    expect([...new Set(pulls)].sort()).toEqual([0, 1])
    expect(pulls[2]).toBe(pulls[0])
    expect([...new Set(catches)].sort()).toEqual([2, 3])
    expect(catches[2]).toBe(catches[0])
  }
})

test('opening Settings from a paused duel uses the same latch and leaves the duel paused', async ({
  page,
}) => {
  await probeControls(page)
  await warmSettings(page, 'night')
  await page.locator('#solo').press('Enter')
  await page.locator('#begin').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(4000)
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
  await page.locator('#table-menu').press('Enter')
  await expect(page.getByRole('heading', { name: 'Duel paused' })).toBeVisible()
  const clock = page.locator('#clock')
  const remaining = await clock.innerText()
  expect([0, 1]).toContain(await onlyLatch(page, 'night', () => page.locator('#options').press('Enter')))
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  expect([2, 3]).toContain(await onlyLatch(page, 'night', () => page.locator('#done').press('Enter')))
  await expect(page.getByRole('heading', { name: 'Duel paused' })).toBeVisible()
  await page.clock.fastForward(1500)
  await expect(clock).toHaveText(remaining)
})

test('sound effects opt-out suppresses controls and latches and survives reload', async ({ page }) => {
  await probeControls(page)
  await page.locator('#settings').click()
  await ready(page, 'night')
  await ready(page, 'night', 'latch')
  await beat(page)
  const effects = page.getByRole('switch', { name: 'Sound effects' })
  await effects.click()
  await expect(effects).toHaveAttribute('aria-checked', 'false')
  const mutedCount = (await controls(page)).length
  const mutedLatches = (await latches(page)).length
  const mutedTones = await toneCount(page)
  await page.locator('#done').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#settings').press('Enter')
  await beat(page)
  await page.getByRole('button', { name: 'Music & credits' }).click()
  await expect(page.getByRole('heading', { name: 'The credits' })).toBeVisible()
  await beat(page)
  expect(await controls(page)).toHaveLength(mutedCount)
  expect(await latches(page)).toHaveLength(mutedLatches)
  expect(await toneCount(page)).toBe(mutedTones)

  await page.reload()
  const reloadedTones = await toneCount(page)
  await page.locator('#settings').click()
  await expect(effects).toHaveAttribute('aria-checked', 'false')
  await beat(page)
  await page.getByRole('slider', { name: 'CPU difficulty' }).press('ArrowLeft')
  await page.locator('#close').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#settings').press('Enter')
  await beat(page)
  expect(await controls(page)).toEqual([])
  expect(await latches(page)).toEqual([])
  expect(await toneCount(page)).toBe(reloadedTones)
  expect(await page.evaluate(() => window.audioProbe.decoded)).toEqual([])

  await beat(page)
  await effects.click()
  await expect(effects).toHaveAttribute('aria-checked', 'true')
  await beat(page)
  await page.getByRole('button', { name: 'Music & credits' }).click()
  await ready(page, 'night')
  await beat(page)
  await page.locator('#return').click()
  await expectTake(page, 'night', 4)
})

test('hover audio respects dwell and its shared cooldown, keyboard focus stays quiet', async ({ page }) => {
  test.skip(Boolean(test.info().project.use.hasTouch), 'Mouse hover is unavailable in the touch project')
  await probeControls(page)
  await page.locator('#settings').click()
  await ready(page, 'night')
  await ready(page, 'night', 'latch')
  await page.mouse.move(1, 1)
  await page.clock.fastForward(2000)
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500))
  const before = (await controls(page)).length
  const done = page.getByRole('button', { name: 'Done' })
  const credits = page.getByRole('button', { name: 'Music & credits' })

  await done.hover()
  await page.clock.runFor(120)
  expect(await controls(page)).toHaveLength(before)
  await page.clock.runFor(100)
  await expectTake(page, 'night', 5)
  await credits.hover()
  await page.clock.runFor(220)
  expect(await controls(page)).toHaveLength(before + 1)

  await page.mouse.move(1, 1)
  await page.clock.fastForward(1600)
  await credits.hover()
  await page.clock.runFor(220)
  await expect.poll(async () => (await controls(page)).length).toBe(before + 2)

  await page.mouse.move(1, 1)
  await page.clock.fastForward(1800)
  await page.keyboard.press('Tab')
  await done.focus()
  await expect(done).toBeFocused()
  await expect.poll(() => done.evaluate((button) => button.matches(':focus-visible'))).toBe(true)
  await page.clock.runFor(220)
  expect(await controls(page)).toHaveLength(before + 2)
  expect([2, 3]).toContain(await onlyLatch(page, 'night', () => page.keyboard.press('Space')))
})

test('dice throws lazy-load the matching sampled bank and play a sprite take', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname
    if (path.includes('/audio/dice-')) requests.push(path)
  })
  await probeControls(page)
  await page.locator('#solo').click()
  await page.locator('#begin').click()
  await expect(page.locator('.board')).toBeVisible()
  expect(requests).toEqual([])

  await page.clock.fastForward(4000)
  const die = page.locator('.board .tray button.slot:not([disabled])').first()
  await expect(die).toBeEnabled()
  await die.click()
  await expect
    .poll(() => page.evaluate(() => window.audioProbe.decoded.some((file) => file.startsWith('dice-night-'))))
    .toBe(true)
  expect(requests.every((path) => path.includes('/audio/dice-night-'))).toBe(true)

  await page.clock.fastForward(540)
  await expect(die).toBeEnabled()
  await die.click()
  await expect
    .poll(() =>
      page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('dice-night-'))),
    )
    .toEqual([expect.objectContaining({ duration: 0.92 })])
  const [take] = await page.evaluate(() =>
    window.audioProbe.plays.filter((play) => play.file.startsWith('dice-night-')),
  )
  expect(take.offset).toBeCloseTo(Math.round(take.offset / 0.92) * 0.92, 4)
  expect(take.offset).toBeLessThan(7 * 0.92)
})

test('control of the table plays the recorded chamber section', async ({ page }) => {
  await probeControls(page)
  await page.locator('#solo').click()
  await page.locator('[data-level=easy]').click()
  await page.locator('#begin').click()
  await expect
    .poll(() =>
      page.evaluate(() => window.audioProbe.decoded.some((file) => file.startsWith('chamber-night-1.'))),
    )
    .toBe(true)
  await page.clock.fastForward(4000)
  await page.locator('.board .tray button.slot').first().click()
  await page.clock.fastForward(800)
  // The board waits for a stable lead before it cues the chamber players.
  await page.clock.fastForward(250)
  await expect
    .poll(() =>
      page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('chamber-night-1.'))),
    )
    .toContainEqual(expect.objectContaining({ duration: 1.56 }))
})
