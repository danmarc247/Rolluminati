import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type Bed = { file: string; startedAt: number; stops: number[] }

declare global {
  interface Window {
    ambienceBeds: Bed[]
    ambienceAccents: string[]
    ambienceScore: typeof import('../src/sound').sound
  }
}

async function observeAmbience(page: Page) {
  await page.clock.install()
  await page.clock.pauseAt(new Date(Date.now() + 1_000))
  await page.addInitScript(() => {
    window.ambienceBeds = []
    window.ambienceAccents = []
    const encoded = new WeakMap<ArrayBuffer, string>()
    const decoded = new WeakMap<AudioBuffer, string>()
    const playing = new WeakMap<AudioBufferSourceNode, Bed>()
    const output = new WeakMap<AudioContext, GainNode>()
    const fetchResource = window.fetch
    window.fetch = async (...args) => {
      const input = args[0]
      const path = new URL(input instanceof Request ? input.url : input, location.href).pathname
      const bed = /\/audio\/(ambience-(?:day|night)(?:-bed-[23]|-pause|-[1-7])?)\.(?:ogg|mp3)$/.exec(path)
      const response = await fetchResource(...args)
      if (bed) {
        const read = response.arrayBuffer.bind(response)
        response.arrayBuffer = async () => {
          const bytes = await read()
          encoded.set(bytes, bed[1])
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
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value(this: AudioNode, destination: AudioNode | AudioParam, ...args: number[]) {
        const { context } = this
        if (context instanceof AudioContext && destination === context.destination) {
          let silence = output.get(context)
          if (!silence) {
            silence = context.createGain()
            silence.gain.value = 0
            Reflect.apply(connect, silence, [destination])
            output.set(context, silence)
          }
          return Reflect.apply(connect, this, [silence, ...args])
        }
        return Reflect.apply(connect, this, [destination, ...args])
      },
    })
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file && this.loop) {
        const bed = { file, startedAt: args[0] ?? 0, stops: [] }
        playing.set(this, bed)
        window.ambienceBeds.push(bed)
      } else if (file) window.ambienceAccents.push(file)
      return start.apply(this, args)
    }
    const stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.stop = function (...args) {
      playing.get(this)?.stops.push(args[0] ?? 0)
      return stop.apply(this, args)
    }
  })
  await page.goto('/')
  await page.locator('#settings').press('Enter')
  await page.evaluate(async (url) => {
    const { sound }: typeof import('../src/sound') = await import(url)
    window.ambienceScore = sound
    sound.setMusic(false)
    sound.setEffects(false)
  }, '/src/sound.ts')
  await page.clock.fastForward(1_500)
}

const beds = (page: Page) => page.evaluate(() => window.ambienceBeds)

async function expectBeds(page: Page, files: string[]) {
  await expect.poll(async () => (await beds(page)).map((bed) => bed.file)).toEqual(files)
}

test('each lighting alternates among three beds with eight-second handoffs', async ({ page }) => {
  test.setTimeout(60_000)
  await observeAmbience(page)
  const expected: string[] = []
  for (const theme of ['night', 'day']) {
    if (theme === 'day') {
      await page.evaluate(() => window.ambienceScore.setDay(true))
      await page.clock.fastForward(1_500)
    }
    expected.push(`ambience-${theme}`)
    await expectBeds(page, expected)
    await page.clock.fastForward(44_000)
    expect(await beds(page)).toHaveLength(expected.length)
    for (const variant of [2, 3]) {
      await page.clock.fastForward(76_000)
      expected.push(`ambience-${theme}-bed-${variant}`)
      await expectBeds(page, expected)
      const played = await beds(page)
      expect(played.at(-2)?.stops.at(-1)).toBeCloseTo(played.at(-1)!.startedAt + 8, 2)
    }
  }
})

test('disabling ambience invalidates an alternate bed still loading', async ({ page }) => {
  test.setTimeout(60_000)
  let release = () => {}
  let completed = Promise.resolve()
  let requested = false
  const waiting = new Promise<void>((resolve) => { release = resolve })
  await page.route(/\/audio\/ambience-night-bed-2\.(?:ogg|mp3)$/, async (route) => {
    requested = true
    completed = waiting.then(() => route.continue())
    await completed
  })
  try {
    await observeAmbience(page)
    await expectBeds(page, ['ambience-night'])
    await page.clock.fastForward(76_000)
    await expect.poll(() => requested).toBe(true)
    await page.evaluate(() => window.ambienceScore.setAmbience(false))
    release()
    await completed
    await page.clock.fastForward(76_000)
    await expectBeds(page, ['ambience-night'])
    expect((await beds(page))[0].stops).toHaveLength(1)
    await page.evaluate(() => {
      window.ambienceScore.setDay(true)
      window.ambienceScore.setAmbience(true)
    })
    await page.clock.fastForward(1_500)
    await expectBeds(page, ['ambience-night', 'ambience-day'])
  } finally {
    release()
  }
})

test('both rooms schedule the new recorded accent without immediately repeating it', async ({ page }) => {
  await observeAmbience(page)
  await expectBeds(page, ['ambience-night'])
  await page.evaluate(() => { Math.random = () => .999 })
  const heard = () => page.evaluate(() => window.ambienceAccents)
  await page.clock.fastForward(16_000)
  await expect.poll(heard).toEqual(['ambience-night-7'])
  await page.clock.fastForward(26_000)
  await expect.poll(heard).toEqual(['ambience-night-7', 'ambience-night-6'])

  await page.evaluate(() => window.ambienceScore.setDay(true))
  await page.clock.fastForward(1_500)
  await expectBeds(page, ['ambience-night', 'ambience-day'])
  await page.clock.fastForward(16_000)
  await expect.poll(heard).toEqual(['ambience-night-7', 'ambience-night-6', 'ambience-day-7'])
})

test('pause changes sky without accents and retires its loop on resume', async ({page}) => {
  await observeAmbience(page)
  const expected = ['ambience-night']
  await expectBeds(page, expected)
  for (const file of ['ambience-night-pause', 'ambience-day-pause', 'ambience-day']) {
    await page.evaluate(name => {
      const sound = window.ambienceScore
      if (name === 'ambience-day-pause') sound.setDay(true)
      else sound.suspend(name.endsWith('-pause'))
    }, file)
    await page.clock.fastForward(100)
    expected.push(file)
    await expectBeds(page, expected)
    expect((await beds(page)).at(-2)?.stops).toHaveLength(1)
    if (file.endsWith('-pause')) {
      await page.clock.fastForward(80_000)
      await expectBeds(page, expected)
      expect(await page.evaluate(() => window.ambienceAccents)).toEqual([])
    }
  }
})
