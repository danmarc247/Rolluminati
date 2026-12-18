import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type WildlifeTake = { file: string; offset: number; duration: number }

declare global {
  interface Window {
    wildlifeTakes: WildlifeTake[]
    wildlifeReads: string[]
    wildlifeRequests: string[]
    wildlifeStops: { file: string; seconds: number }[]
  }
}

async function probeWildlife(page: Page) {
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1_000))
  await page.addInitScript(() => {
    window.wildlifeTakes = []
    window.wildlifeReads = []
    window.wildlifeRequests = []
    window.wildlifeStops = []
    const encoded = new WeakMap<ArrayBuffer, string>()
    const decoded = new WeakMap<AudioBuffer, string>()
    const sinks = new WeakMap<AudioContext, GainNode>()
    const connect = AudioNode.prototype.connect
    // Exercise the real decode and playback path without audible output.
    AudioNode.prototype.connect = function (
      this: AudioNode,
      destination: AudioNode | AudioParam,
      ...ports: number[]
    ) {
      if (this.context instanceof AudioContext && destination === this.context.destination) {
        let sink = sinks.get(this.context)
        if (!sink) {
          sink = this.context.createGain()
          sink.gain.value = 0
          Reflect.apply(connect, sink, [destination])
          sinks.set(this.context, sink)
        }
        return Reflect.apply(connect, this, [sink, ...ports])
      }
      return Reflect.apply(connect, this, [destination, ...ports])
    }

    const fetchResource = window.fetch
    window.fetch = async (...args) => {
      const input = args[0]
      const url = input instanceof Request ? input.url : input
      const file = new URL(url, location.href).pathname.split('/').at(-1)
      const isWildlife = file && /^animal-[0-3](?:-b)?\.(ogg|mp3)$/.test(file)
      if (isWildlife) window.wildlifeRequests.push(file)
      const response = await fetchResource(...args)
      if (isWildlife) {
        const read = response.arrayBuffer.bind(response)
        response.arrayBuffer = async () => {
          const bytes = await read()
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
        if (file) decoded.set(sample, file)
        return sample
      })
    }
    const getChannelData = AudioBuffer.prototype.getChannelData
    AudioBuffer.prototype.getChannelData = function (channel) {
      const file = decoded.get(this)
      if (file) window.wildlifeReads.push(file)
      return getChannelData.call(this, channel)
    }
    const stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file) window.wildlifeStops.push({file, seconds: when - this.context.currentTime})
      return stop.call(this, when)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file) window.wildlifeTakes.push({ file, offset: args[1] ?? 0, duration: args[2] ?? 0 })
      return start.apply(this, args)
    }
  })
  await page.goto('/')
}

const cards = (page: Page) => page.locator('.casting .cast button.animal')
const takes = (page: Page) => page.evaluate(() => window.wildlifeTakes)
const requests = (page: Page) => page.evaluate(() => window.wildlifeRequests)
const effects = (page: Page) => page.getByRole('switch', { name: 'Sound effects' })

async function openCast(page: Page) {
  await page.locator('#solo').press('Enter')
  await expect(cards(page)).toHaveCount(4)
  // Let the cast entrance cue finish before trying an animal voice.
  await page.clock.fastForward(700)
}

async function expectTake(page: Page, count: number, id: number) {
  await expect.poll(async () => (await takes(page)).length).toBe(count)
  const take = (await takes(page))[count - 1]
  expect(take.file).toMatch(new RegExp(`^animal-${id}(?:-b)?\\.(ogg|mp3)$`))
  expect(take.duration).toBe(2)
  expect([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]).toContain(take.offset)
}

test('cast dwell skips passed cards and a selection coalesces with its preview', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await probeWildlife(page)
  await openCast(page)
  const cast = cards(page)
  if (test.info().project.use.hasTouch) {
    await cast.nth(1).tap()
  } else {
    // Send enter/leave directly so a moving portrait or cursor coordinate
    // rounding cannot affect the dwell boundary under the mocked clock.
    await cast.nth(0).dispatchEvent('pointerenter', { pointerType: 'mouse' })
    await page.clock.runFor(90)
    await cast.nth(0).dispatchEvent('pointerleave', { pointerType: 'mouse' })
    await cast.nth(1).dispatchEvent('pointerenter', { pointerType: 'mouse' })
    await page.clock.runFor(150)
  }
  await expectTake(page, 1, 1)
  expect((await requests(page)).every((file) => file.startsWith('animal-1'))).toBe(true)
  await cast.nth(1).press('Enter')
  await expect(cast.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.clock.runFor(150)
  expect(await takes(page)).toHaveLength(1)

  for (const [index, id] of [2, 3, 0].entries()) {
    await cast.nth(id).press('Enter')
    await expect(cast.nth(id)).toHaveAttribute('aria-pressed', 'true')
    await expectTake(page, index + 2, id)
  }
  await page.clock.runFor(850)
  await cast.nth(1).press('Enter')
  await expectTake(page, 5, 1)
  const [first, , , , latest] = await takes(page)
  expect([latest.file, latest.offset]).not.toEqual([first.file, first.offset])
})

test('room cards preview on keyboard focus and select without repeating that voice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await probeWildlife(page)
  await page.locator('#duel').press('Enter')
  const room = page.locator('.room-players button.animal')
  await expect(room).toHaveCount(4)
  await room.nth(0).focus()
  await page.keyboard.press('Tab')
  await expect(room.nth(1)).toBeFocused()
  await page.clock.runFor(130)
  await expectTake(page, 1, 1)
  expect((await requests(page)).every((file) => file.startsWith('animal-1'))).toBe(true)
  await page.keyboard.press('Enter')
  await expect(room.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.clock.runFor(150)
  expect(await takes(page)).toHaveLength(1)
  await room.nth(3).press('Enter')
  await expect(room.nth(3)).toHaveAttribute('aria-pressed', 'true')
  await expectTake(page, 2, 3)
})

test('muting sound effects keeps all four cast previews silent', async ({ page }) => {
  await probeWildlife(page)
  await page.locator('#settings').press('Enter')
  await expect(effects(page)).toHaveAttribute('aria-checked', 'true')
  await effects(page).press('Enter')
  await expect(effects(page)).toHaveAttribute('aria-checked', 'false')
  await page.locator('#done').press('Enter')
  await openCast(page)

  for (const card of await cards(page).all()) {
    await card.press('Enter')
    await expect(card).toHaveAttribute('aria-pressed', 'true')
    // Advance past both dwell and coalescing windows.
    await page.clock.fastForward(850)
  }
  expect(await takes(page)).toEqual([])
  expect(await requests(page)).toEqual([])
})

test('Blaireau’s jaw movement selects the feeding bank and skips a gesture interrupted before its peak', async ({
  page,
}) => {
  await probeWildlife(page)
  await openCast(page)
  await page.clock.fastForward(10_000)
  const start = () =>
    page.evaluate(async (url) => {
      const { sound }: typeof import('../src/sound') = await import(url)
      const marker = document.body.dataset
      marker.jaw = 'moving'
      delete marker.voiceReady
      sound.whisper(3, {
        accent: 'quiet',
        peakMs: 1200,
        active: () => {
          marker.voiceReady = 'decoded'
          return marker.jaw === 'moving'
        },
      })
    }, '/src/sound.ts')
  await start()
  await expect(page.locator('body')).toHaveAttribute('data-voice-ready', 'decoded')
  expect(await takes(page)).toHaveLength(0)
  await page.clock.runFor(1300)
  await expectTake(page, 1, 3)
  expect((await takes(page))[0].file).toMatch(/^animal-3-b\./)
  await page.clock.fastForward(16_000)
  await start()
  await expect(page.locator('body')).toHaveAttribute('data-voice-ready', 'decoded')
  await page.evaluate(() => delete document.body.dataset.jaw)
  await page.clock.runFor(1400)
  expect(await takes(page)).toHaveLength(1)
})

test('nine hare previews use distinct gentle recordings even with a repeated random draw', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await probeWildlife(page)
  await openCast(page)
  await page.evaluate(() => { Math.random = () => 0 })
  const hare = cards(page).nth(2)
  for (let count = 1; count <= 9; count++) {
    await hare.press('Enter')
    await expectTake(page, count, 2)
    await page.clock.fastForward(950)
  }
  const recordings = (await takes(page)).map(({ file, offset }) =>
    (file.includes('-b.') ? 10 : 0) + offset / 2,
  )
  expect(new Set(recordings).size).toBe(9)
  const banks = new Set((await takes(page)).map(take => take.file))
  expect(await page.evaluate(() => window.wildlifeReads)).toEqual([...banks])
  expect(recordings).not.toContain(9)
  expect(recordings).not.toContain(17)
})

test('a selection fades an idle animal and its voice yields to the next scene', async ({page}) => {
  await probeWildlife(page)
  await openCast(page)
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.whisper(3)
  }, '/src/sound.ts')
  await expectTake(page,1,3)
  await cards(page).nth(2).press('Enter')
  await expectTake(page,2,2)
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.whisper(0)
    sound.stage('table')
  }, '/src/sound.ts')
  const stops = await page.evaluate(() => window.wildlifeStops)
  expect(stops).toHaveLength(2)
  expect(stops[0].file).toMatch(/^animal-3/)
  expect(stops[0].seconds).toBeCloseTo(.14,1)
  expect(stops[1].file).toMatch(/^animal-2/)
  expect(stops[1].seconds).toBeCloseTo(.26,1)
  expect(await takes(page)).toHaveLength(2)
})

test('a pending idle gesture cannot speak over a deliberate selection', async ({page}) => {
  await probeWildlife(page)
  await openCast(page)
  await page.clock.fastForward(10_000)
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.whisper(3, {accent:'quiet', peakMs:2400, active:() => {
      document.body.dataset.pendingCall = 'ready'
      return true
    }})
  }, '/src/sound.ts')
  await expect(page.locator('body')).toHaveAttribute('data-pending-call','ready')
  await cards(page).nth(1).press('Enter')
  await expectTake(page,1,1)
  await page.clock.runFor(2500)
  expect(await takes(page)).toHaveLength(1)
})

test('theme changes and effects mute release active calls without suppressing a fresh tap', async ({page}) => {
  await probeWildlife(page)
  await openCast(page)
  const fox = cards(page).first()
  await fox.press('Enter')
  await expectTake(page,1,0)
  await page.locator('#cast-sky').press('Enter')
  await expect(page.locator('#cast-sky')).toHaveAccessibleName('Switch to night')
  await fox.press('Enter')
  await expectTake(page,2,0)
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.setEffects(false)
    sound.setEffects(true)
  }, '/src/sound.ts')
  const stops = await page.evaluate(() => window.wildlifeStops)
  expect(stops).toHaveLength(2)
  expect(stops[0].seconds).toBeCloseTo(.26,1)
  expect(stops[1].seconds).toBeCloseTo(.08,1)
  await fox.press('Enter')
  await expectTake(page,3,0)
})
