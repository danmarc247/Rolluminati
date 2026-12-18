import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type MusicRamp = { file: string; to: number; time: number; scheduledAt: number }
type Bridge = { file: string; start: number; offset: number }
type PianoGraph = { file: string; shelf: number | null; hallSeconds: number | null }

declare global {
  interface Window {
    transitionProbe: {
      ramps: MusicRamp[]
      bridges: Bridge[]
      decoded: string[]
      piano: () => PianoGraph[]
      media: () => { file: string; ready: number; paused: boolean; error: number | null }[]
    }
  }
}

async function probe(page: Page) {
  await page.addInitScript(() => {
    const ramps: MusicRamp[] = []
    const bridges: Bridge[] = []
    const decoded: string[] = []
    const inputs: { source: MediaElementAudioSourceNode; element: HTMLMediaElement }[] = []
    const connections = new WeakMap<AudioNode, AudioNode[]>()
    const encodedFiles = new WeakMap<ArrayBuffer, string>()
    const sampleFiles = new WeakMap<AudioBuffer, string>()
    const mute = new WeakMap<AudioContext, GainNode>()
    const file = (src: string) => new URL(src, location.href).pathname.split('/').at(-1) ?? ''
    const chain = (node: AudioNode | undefined) => node && connections.get(node)?.[0]
    const levels = (source: AudioNode) => {
      const afterLevel = chain(chain(source))
      const eq = afterLevel instanceof BiquadFilterNode ? afterLevel : undefined
      return { fade: eq ? chain(eq) : afterLevel, eq }
    }

    window.transitionProbe = {
      ramps,
      bridges,
      decoded,
      media: () =>
        inputs.map(({ element }) => ({
          file: file(element.src),
          ready: element.readyState,
          paused: element.paused,
          error: element.error?.code ?? null,
        })),
      piano: () =>
        inputs.map(({ source, element }) => {
          const { eq } = levels(source)
          const hall = eq && connections.get(eq)?.find((node) => node instanceof ConvolverNode)
          return {
            file: file(element.currentSrc || element.src),
            shelf: eq?.gain.value ?? null,
            hallSeconds: hall instanceof ConvolverNode ? (hall.buffer?.duration ?? null) : null,
          }
        }),
    }

    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      // WebKit requires muted media when a palette's new player starts after
      // image decoding or the casting dwell has left the trusted gesture.
      this.muted = true
      return play.call(this)
    }

    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value: function (this: AudioNode, to: AudioNode | AudioParam, ...args: number[]) {
        if (to instanceof AudioNode) connections.set(this, [...(connections.get(this) ?? []), to])
        if (this.context instanceof AudioContext && to === this.context.destination) {
          let sink = mute.get(this.context)
          if (!sink) {
            sink = this.context.createGain()
            sink.gain.value = 0
            Reflect.apply(connect, sink, [to])
            mute.set(this.context, sink)
          }
          return Reflect.apply(connect, this, [sink, ...args])
        }
        return Reflect.apply(connect, this, [to, ...args])
      },
    })
    const createGain = AudioContext.prototype.createGain
    AudioContext.prototype.createGain = function () {
      const node = createGain.call(this)
      const param = node.gain
      // Keep the inspected AudioParam wrapper stable across WebKit getter calls.
      Object.defineProperty(node, 'gain', { get: () => param })
      const ramp = param.linearRampToValueAtTime
      param.linearRampToValueAtTime = function (value, time) {
        const input = inputs.find(({ source }) => levels(source).fade === node)
        if (input)
          ramps.push({
            file: file(input.element.currentSrc || input.element.src),
            to: value,
            time,
            scheduledAt: node.context.currentTime,
          })
        return ramp.call(this, value, time)
      }
      return node
    }
    const createSource = AudioContext.prototype.createMediaElementSource
    AudioContext.prototype.createMediaElementSource = function (element) {
      const source = createSource.call(this, element)
      inputs.push({ source, element })
      return source
    }
    const fetchResource = window.fetch
    window.fetch = async (...args) => {
      const response = await fetchResource(...args)
      const name = file(response.url)
      if (/^(eclipse|daybreak)\.(ogg|mp3)$/.test(name)) {
        const bytes = response.arrayBuffer.bind(response)
        response.arrayBuffer = async () => {
          const buffer = await bytes()
          encodedFiles.set(buffer, name)
          return buffer
        }
      }
      return response
    }
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = function (...args) {
      const name = encodedFiles.get(args[0])
      const signature = !name && new TextDecoder().decode(args[0].slice(0, 100))
      const local = signature && signature.includes('Rolluminati recorded signals')
      return decode.apply(this, args).then((sample) => {
        if (name) {
          sampleFiles.set(sample, name)
          decoded.push(name)
        } else if (local) sampleFiles.set(sample, 'recorded-signals.mp3')
        return sample
      })
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const name = this.buffer && sampleFiles.get(this.buffer)
      if (name) bridges.push({ file: name, start: args[0] ?? 0, offset: args[1] ?? 0 })
      return start.apply(this, args)
    }
  })
  await page.goto('/')
}

const capture = (page: Page) =>
  page.evaluate(() => ({
    ramps: window.transitionProbe.ramps,
    bridges: window.transitionProbe.bridges,
    decoded: window.transitionProbe.decoded,
    piano: window.transitionProbe.piano(),
    media: window.transitionProbe.media(),
  }))
const byStem = (file: string, stem: string) => file.split('.')[0] === stem
const select = (ramps: MusicRamp[], stem: string, to: number) =>
  ramps.filter((ramp) => byStem(ramp.file, stem) && ramp.to === to).at(-1)

async function handoff(
  page: Page,
  bridge: string,
  destination: string | ((file: string) => boolean),
  trigger: () => Promise<void>,
  outgoing?: string,
) {
  const prior = await capture(page)
  // The cold daybreak path can play the inlined harp when the full piano
  // recording misses the entrance. Warm changes must use their primary bridge.
  const allowsFallback = bridge === 'daybreak' && outgoing === undefined
  const bridgeStart = (plays: Bridge[]): number | undefined => {
    if (plays.length === 1 && byStem(plays[0].file, bridge)) return plays[0].start
    if (
      allowsFallback &&
      plays.length === 6 &&
      plays.every((play) => byStem(play.file, 'recorded-signals') && play.offset === 1.28) &&
      plays.every((play, index) => !index || play.start > plays[index - 1].start)
    ) return plays[0].start - 0.02
  }
  const destinationRamp = (ramps: MusicRamp[], to: number) =>
    ramps.findLast(
      (ramp) =>
        ramp.to === to &&
        (typeof destination === 'string' ? byStem(ramp.file, destination) : destination(ramp.file)),
    )
  await trigger()
  await expect
    .poll(async () => {
      const state = await capture(page)
      return {
        played: bridgeStart(state.bridges.slice(prior.bridges.length)) !== undefined,
        arrived: !!destinationRamp(state.ramps.slice(prior.ramps.length), 1),
      }
    })
    .toEqual({ played: true, arrived: true })
    .catch(async (error) => {
      await test
        .info()
        .attach('audio-graph', { body: JSON.stringify(await capture(page)), contentType: 'application/json' })
      throw error
    })

  const state = await capture(page)
  const start = bridgeStart(state.bridges.slice(prior.bridges.length))
  expect(start).toBeDefined()
  const ramps = state.ramps.slice(prior.ramps.length)
  const end = destinationRamp(ramps, 1)!
  const rise = destinationRamp(ramps, 0)!
  expect(rise.file).toBe(end.file)
  expect(rise.time - start!).toBeCloseTo(1.57, 1)
  expect(end.time - start!).toBeCloseTo(2.68, 1)
  if (outgoing) {
    const depart = select(ramps, outgoing, 0)!
    expect(start! - depart.time).toBeCloseTo(0.06, 1)
    expect(depart.time - depart.scheduledAt).toBeCloseTo(0.86, 1)
  }
  return state
}

test('a cold daybreak uses the recorded bridge before bringing up the destination piano', async ({
  page,
}) => {
  await probe(page)
  expect((await capture(page)).decoded).toEqual([])
  const state = await handoff(page, 'daybreak', 'vesper-waltz', () => page.locator('#eclipse').click())
  expect(state.piano.some((track) => byStem(track.file, 'moonlight'))).toBe(false)
  expect(state.piano.find((track) => byStem(track.file, 'vesper-waltz'))).toMatchObject({
    shelf: null,
    hallSeconds: null,
  })
})

test('warm cover and casting switches leave a dip between the correctly voiced piano tracks', async ({
  page,
}) => {
  await probe(page)
  await page.locator('#settings').click()
  await expect
    .poll(async () => (await capture(page)).decoded.map((name) => name.split('.')[0]).sort())
    .toEqual(['daybreak', 'eclipse'])
  await expect.poll(async () => !!select((await capture(page)).ramps, 'moonlight', 1)).toBe(true)
  await page.keyboard.press('Escape')

  let release: () => void = () => {}
  const holdMedia = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/audio\/vesper-waltz\.(?:ogg|mp3)$/, async (route) => {
    await holdMedia
    await route.continue()
  })
  const before = (await capture(page)).ramps.length
  const state = await handoff(
    page,
    'daybreak',
    'vesper-waltz',
    async () => {
      try {
        await page.locator('#eclipse').click()
        // The muted destination cannot start playing while its request is held.
        // The old piece still needs to start fading straight away.
        await expect
          .poll(async () => !!select((await capture(page)).ramps.slice(before), 'moonlight', 0))
          .toBe(true)
        expect(select((await capture(page)).ramps.slice(before), 'vesper-waltz', 1)).toBeUndefined()
      } finally {
        release()
      }
    },
    'moonlight',
  )
  expect(state.piano.find((track) => byStem(track.file, 'moonlight'))).toMatchObject({
    shelf: expect.closeTo(-2.35),
    hallSeconds: expect.closeTo(0.93),
  })
  await handoff(page, 'eclipse', 'moonlight', () => page.locator('#eclipse').click(), 'vesper-waltz')
  await page.locator('#solo').click()
  await expect(page.locator('.casting')).toBeVisible()
  await expect.poll(async () => !!select((await capture(page)).ramps, 'nocturne2', 1)).toBe(true)
  await handoff(page, 'daybreak', 'elation6', () => page.locator('#cast-sky').click(), 'nocturne2')
})

test('the live table swaps to the matching duel palette after its bridge', async ({ page }) => {
  await probe(page)
  await page.locator('#solo').click()
  await page.locator('#begin').click()
  await expect(page.locator('.board')).toHaveClass(/\blive\b/)
  const duelNight = /^(nocturne|nocturne[3-9]|nocturne10)\.(ogg|mp3)$/
  const duelDay = /^(elation|elation[2-5789]|elation10)\.(ogg|mp3)$/
  await expect
    .poll(async () => (await capture(page)).ramps.some((ramp) => ramp.to === 1 && duelNight.test(ramp.file)))
    .toBe(true)
  const night = (await capture(page)).ramps.findLast((ramp) => ramp.to === 1 && duelNight.test(ramp.file))!
  await handoff(
    page,
    'daybreak',
    (file) => duelDay.test(file),
    () => page.locator('#light').click(),
    night.file.split('.')[0],
  )
})

test('muting during daybreak shortens the departing piano even before the next track loads', async ({ page }) => {
  await probe(page)
  await page.locator('#settings').click()
  await expect.poll(async () => !!select((await capture(page)).ramps, 'moonlight', 1)).toBe(true)
  const before = (await capture(page)).ramps.length
  // Issue both changes in one task, before the next media playing event.
  await page.evaluate(async () => {
    const path = '/src/sound.ts'
    const { sound } = await import(path)
    sound.setDay(true)
    sound.setMusic(false)
  })
  const ramps = (await capture(page)).ramps.slice(before)
  const departure = select(ramps, 'moonlight', 0)!
  expect(departure.time - departure.scheduledAt).toBeCloseTo(.15, 2)
  await expect.poll(async () => (await capture(page)).media.every(m => m.paused)).toBe(true)
  expect(select((await capture(page)).ramps.slice(before), 'vesper-waltz', 1)).toBeUndefined()
})

test('a failed first day switch releases the night score without a false bridge and allows retry', async ({page}) => {
  await probe(page)
  const sky = page.locator('#eclipse')
  await page.locator('.day-print picture img').evaluate((image: HTMLImageElement) => {
    const decode = image.decode.bind(image)
    image.decode = async () => {
      image.decode = decode
      throw new DOMException('Interrupted daylight decode', 'EncodingError')
    }
  })
  const ambience = page.waitForRequest(/\/audio\/ambience-night\.(ogg|mp3)$/, {timeout: 6000}).catch(() => undefined)
  await sky.click()
  await expect(page.getByText('This light could not be loaded.')).toBeVisible()
  await expect(sky).toHaveAccessibleName('Switch to day')
  await expect.poll(async () => !!select((await capture(page)).ramps, 'moonlight', 1)).toBe(true)
  expect(await ambience).toBeTruthy()
  const restored = await capture(page)
  expect(restored.bridges).toEqual([])
  expect(restored.media.find(item => byStem(item.file, 'vesper-waltz'))?.paused).toBe(true)
  await handoff(page, 'daybreak', 'vesper-waltz', () => sky.click(), 'moonlight')
})

test('leaving a pending first switch starts the current cast score and ignores late daylight', async ({page}) => {
  await probe(page)
  const release = await page.locator('.day-print picture img').evaluateHandle((image: HTMLImageElement) => {
    let finish!: () => void
    const gate = new Promise<void>(resolve => { finish = resolve })
    image.decode = () => gate
    return finish
  })
  await page.locator('#eclipse').click()
  await expect(page.locator('#eclipse')).toBeDisabled()
  await page.locator('#solo').click()
  await expect(page.locator('.casting')).toBeVisible()
  await release.evaluate(finish => finish())
  await expect.poll(async () => !!select((await capture(page)).ramps, 'nocturne2', 1)).toBe(true)
  const state = await capture(page)
  expect(select(state.ramps, 'vesper-waltz', 1)).toBeUndefined()
  expect(state.bridges.filter(play => byStem(play.file, 'daybreak'))).toEqual([])
  await expect(page.locator('#cast-sky')).toHaveAccessibleName('Switch to day')
})
