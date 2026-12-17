import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type ControlPlayback = { file: string; offset: number; duration: number }
type AudioProbe = { decoded: string[]; plays: ControlPlayback[] }

declare global {
  interface Window {
    audioProbe: AudioProbe
  }
}

async function probeControls(page: Page) {
  await page.clock.install()
  await page.addInitScript(() => {
    window.audioProbe = { decoded: [], plays: [] }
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
      if (file && /^(?:controls-(?:day|night)|dice-(?:day|night)-[1-5])\.(ogg|mp3)$/.test(file)) {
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
  })
  await page.goto('/')
}

const controls = (page: Page) =>
  page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('controls-')))
const ready = (page: Page, theme: 'day' | 'night') =>
  expect
    .poll(() =>
      page.evaluate(
        (day) => window.audioProbe.decoded.some((file) => file.startsWith(`controls-${day}.`)),
        theme,
      ),
    )
    .toBe(true)
const beat = (page: Page) => page.clock.fastForward(260)
const slot = 0.64

async function expectTake(page: Page, theme: 'day' | 'night', family: number) {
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

test('real controls select the correct foley and switch to the other lazy bank', async ({ page }) => {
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
  await page.locator('#settings').click()
  await expectTake(page, 'day', 3) // entrance after the day bank is decoded
})

test('sound effects opt-out suppresses control playback and survives reload', async ({ page }) => {
  await probeControls(page)
  await page.locator('#settings').click()
  await ready(page, 'night')
  await beat(page)
  const effects = page.getByRole('switch', { name: 'Sound effects' })
  await effects.click()
  await expect(effects).toHaveAttribute('aria-checked', 'false')
  const mutedCount = (await controls(page)).length
  await beat(page)
  await page.getByRole('button', { name: 'Music & credits' }).click()
  await expect(page.getByRole('heading', { name: 'The credits' })).toBeVisible()
  await beat(page)
  expect(await controls(page)).toHaveLength(mutedCount)

  await page.reload()
  await page.locator('#settings').click()
  await expect(effects).toHaveAttribute('aria-checked', 'false')
  await beat(page)
  await page.getByRole('slider', { name: 'CPU difficulty' }).press('ArrowLeft')
  expect(await controls(page)).toEqual([])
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
  await page.mouse.move(1, 1)
  await page.clock.fastForward(2000)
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
  await page.keyboard.press('Space')
  await expectTake(page, 'night', 4)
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
