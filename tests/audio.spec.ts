import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type ControlPlayback = { file: string; offset: number; duration: number }
type AudioProbe = { motifStops: number[]; stops: { end: number; fade: number }[]; throws: number[]; decoded: string[]; plays: ControlPlayback[] }
type Theme = 'day' | 'night'
const fallbackBank = 'recorded-signals.mp3'

declare global {
  interface Window {
    audioProbe: AudioProbe
  }
}

async function probeControls(page: Page) {
  await page.clock.install()
  await page.addInitScript((fallbackBank) => {
    window.audioProbe = { motifStops: [], stops: [], throws: [], decoded: [], plays: [] }
    const encoded = new WeakMap<ArrayBuffer, string>()
    const decoded = new WeakMap<AudioBuffer, string>()
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      return play.call(this)
    }

    // Keep the real browser graph running at zero output, even in projects
    // whose browser does not support a command-line mute flag.
    const muted = new WeakMap<BaseAudioContext, GainNode>()
    const trims = new WeakMap<AudioBufferSourceNode, GainNode>()
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value: function (this: AudioNode, destination: AudioNode | AudioParam, ...ports: number[]) {
        if (this instanceof AudioBufferSourceNode && destination instanceof GainNode)
          trims.set(this, destination)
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
        /^(?:(?:controls|latch)-(?:day|night)|(?:day-)?throw(?:-soft|-takes|-[234])?|(?:dice|chamber)-(?:day|night)-[1-5]|daybreak|eclipse)\.(ogg|mp3)$/.test(file)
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
      // The bank is inlined, so it only has the MP3's authored ID3 title
      // to distinguish it from the fetched recordings.
      const signature = new TextDecoder().decode(args[0].slice(0, 100))
      const file = encoded.get(args[0]) ??
        (signature.includes('Rolluminati recorded signals') ? fallbackBank : undefined)
      return decode.apply(this, args).then((sample) => {
        if (file) {
          decoded.set(sample, file)
          window.audioProbe.decoded.push(file)
        }
        return sample
      })
    }

    const fades = new WeakMap<AudioParam, number>()
    const ramp = AudioParam.prototype.linearRampToValueAtTime
    AudioParam.prototype.linearRampToValueAtTime = function (value, end) {
      if (value === 0) fades.set(this, end)
      return ramp.call(this, value, end)
    }
    const stop = AudioBufferSourceNode.prototype.stop
    AudioBufferSourceNode.prototype.stop = function (when = 0) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file === fallbackBank) window.audioProbe.motifStops.push(when - this.context.currentTime)
      if (file?.startsWith('dice-')) {
        const gain = trims.get(this)?.gain
        const now = this.context.currentTime
        window.audioProbe.stops.push({end: when - now, fade: (gain && fades.get(gain) || 0) - now})
      }
      return stop.call(this, when)
    }
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      const file = this.buffer && decoded.get(this.buffer)
      if (file && /^(?:dice-|(?:day-)?throw)/.test(file))
        window.audioProbe.throws.push(trims.get(this)?.gain.value ?? 1)
      if (file) window.audioProbe.plays.push({ file, offset: args[1] ?? 0, duration: args[2] ?? 0 })
      return start.apply(this, args)
    }
  }, fallbackBank)
  await page.goto('/')
}

const controls = (page: Page) =>
  page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('controls-')))
const latches = (page: Page) =>
  page.evaluate(() => window.audioProbe.plays.filter((play) => play.file.startsWith('latch-')))
const fallbackSignals = (page: Page) =>
  page.evaluate((file) => window.audioProbe.plays.filter((play) => play.file === file), fallbackBank)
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
  const fallbackCount = (await fallbackSignals(page)).length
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
  expect(await fallbackSignals(page)).toHaveLength(fallbackCount)
  return index
}

async function warmSettings(page: Page, theme: Theme) {
  await page.locator('#settings').press('Enter')
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  // Cold opening can play two recorded log drum contacts while the latch decodes.
  await ready(page, theme, 'latch')
  await ready(page, theme)
  await page.keyboard.press('Escape')
  await expect(page.locator('#panel')).toBeHidden()
}

test('a late Settings sprite uses recorded log drum contacts and never duplicates the opening', async ({
  page,
}) => {
  // The trusted cover gesture can also play harp progress notes from this bank.
  const logDrumOffsets = async () => (await fallbackSignals(page))
    .map(({ offset }) => offset)
    .filter((offset) => offset === 0 || offset === slot)
  let release!: () => void
  const delayed = new Promise<void>((resolve) => { release = resolve })
  await page.route(/\/audio\/latch-night\.(?:ogg|mp3)$/, async (route) => {
    await delayed
    await route.continue()
  })
  try {
    await probeControls(page)
    // Warm the inlined bank on a trusted gesture without requesting Settings.
    await page.mouse.click(30, 24)
    await expect.poll(() =>
      page.evaluate((bank) => window.audioProbe.decoded.includes(bank), fallbackBank),
    ).toBe(true)
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500))
    await page.locator('#settings').press('Enter')
    // One large clock step models a timer handler delayed by main-thread work.
    await page.clock.fastForward(320)
    await expect.poll(logDrumOffsets).toEqual([slot, 0])
    expect(await latches(page)).toEqual([])
    expect(await controls(page)).toEqual([])
    release()
    await ready(page, 'night', 'latch')
    expect(await latches(page)).toEqual([])
    expect(await logDrumOffsets()).toEqual([slot, 0])
    expect([2, 3]).toContain(await onlyLatch(page, 'night', () => page.locator('#done').press('Enter')))
  } finally {
    release()
  }
})

test('a late daybreak bridge plays the bundled harp once and ignores the arriving piano sample', async ({
  page,
}) => {
  let release!: () => void
  const delayed = new Promise<void>((resolve) => { release = resolve })
  await page.route(/\/audio\/daybreak\.(?:ogg|mp3)$/, async (route) => {
    await delayed
    await route.continue()
  })
  try {
    await probeControls(page)
    await page.locator('#eclipse').press('Enter')
    await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to night')
    await page.clock.fastForward(1_100)
    await expect.poll(async () => (await fallbackSignals(page)).map((play) => play.offset))
      .toEqual(Array(6).fill(1.28))
    expect((await fallbackSignals(page)).every((play) => play.duration > 0 && play.duration < 0.64))
      .toBe(true)
    release()
    await expect.poll(() =>
      page.evaluate(() => window.audioProbe.decoded.some((file) => file.startsWith('daybreak.'))),
    ).toBe(true)
    const plays = await page.evaluate(() => window.audioProbe.plays)
    expect(plays.filter((play) => play.file.startsWith('daybreak.'))).toEqual([])
    expect(await fallbackSignals(page)).toHaveLength(6)
  } finally {
    release()
  }
})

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
  await expect(page.getByRole('link', { name: 'Versilian Studios' }))
    .toHaveAttribute('href', 'https://versilian-studios.com/vsco-community/')
  await expect(page.getByRole('link', { name: 'All music, sources and licences' }))
    .toHaveAttribute('href', '/credits.txt')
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
  const mutedFallbacks = (await fallbackSignals(page)).length
  await page.locator('#done').press('Enter')
  await expect(page.locator('#panel')).toBeHidden()
  await page.locator('#settings').press('Enter')
  await beat(page)
  await page.getByRole('button', { name: 'Music & credits' }).click()
  await expect(page.getByRole('heading', { name: 'The credits' })).toBeVisible()
  await beat(page)
  expect(await controls(page)).toHaveLength(mutedCount)
  expect(await latches(page)).toHaveLength(mutedLatches)
  expect(await fallbackSignals(page)).toHaveLength(mutedFallbacks)

  await page.reload()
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
  expect(await fallbackSignals(page)).toEqual([])
  expect(await page.evaluate((bank) => window.audioProbe.decoded.filter((file) => file !== bank), fallbackBank))
    .toEqual([])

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

for (const theme of ['night', 'day'] as const) {
  test(theme + ' tray sorting cycles brass recordings and suppresses rapid repeats', async ({page}) => {
    await probeControls(page)
    await warmSettings(page, 'night')
    if (theme === 'day') {
      await page.locator('#eclipse').press('Enter')
      await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to night')
      await page.clock.fastForward(3700)
    }
    await page.locator('#solo').press('Enter')
    await ready(page, theme)
    await page.locator('#begin').press('Enter')
    await expect(page.locator('.board')).toBeVisible()
    await page.clock.fastForward(4000)
    const sort = page.locator('#sort-hand')
    const before = (await controls(page)).length
    for (let i = 0; i < 8; i++) {
      await sort.evaluate(button => {
        if (!(button instanceof HTMLButtonElement)) throw new Error('Missing sort control')
        button.click()
        button.click()
      })
      await beat(page)
    }
    const sounds = (await controls(page)).slice(before)
    expect(sounds).toHaveLength(8)
    for (const sound of sounds) expect(sound.file.split('.')[0]).toBe('controls-' + theme)
    const takes = sounds.map(sound => Math.round(sound.offset / slot))
    for (const start of [0, 4]) expect(takes.slice(start, start + 4).sort()).toEqual([0,1,2,3])
    expect(takes[3]).not.toBe(takes[4])
    await page.locator('#table-menu').press('Enter')
    await page.locator('#options').press('Enter')
    await page.getByRole('switch', {name:'Sound effects'}).press('Enter')
    await page.locator('#done').press('Enter')
    await page.keyboard.press('Escape')
    await expect(sort).toBeVisible()
    await beat(page)
    const muted = (await controls(page)).length
    const order = await sort.getAttribute('aria-pressed')
    await sort.press('Enter')
    await expect(sort).not.toHaveAttribute('aria-pressed', order!)
    await beat(page)
    expect(await controls(page)).toHaveLength(muted)
  })
}

for (const day of [false, true]) {
  test(`practice throw strength survives the switch to felt recordings, day ${day}`, async ({page}) => {
    await probeControls(page)
    await page.locator('#solo').click()
    const throwAt = (strength: number) => page.evaluate(async ({url, strength, day}) => {
      const {sound}: typeof import('../src/sound') = await import(url)
      sound.setDay(day)
      sound.cue('throw', strength)
    }, {url:'/src/sound.ts', strength, day})
    const levels = () => page.evaluate(() => window.audioProbe.throws)
    await throwAt(.7)
    await expect.poll(levels).toHaveLength(1)
    expect((await levels())[0]).toBeCloseTo(.63 * .7, 5)
    await expect.poll(() => page.evaluate(theme => window.audioProbe.decoded.some(
      file => file.startsWith('dice-' + theme + '-')), day ? 'day' : 'night')).toBe(true)
    await page.clock.fastForward(550)
    await throwAt(.65)
    await expect.poll(levels).toHaveLength(2)
    expect((await levels())[1]).toBeCloseTo(.94 * .65, 5)
    await page.clock.fastForward(550)
    await throwAt(1)
    expect((await levels())[2]).toBeCloseTo(.94, 5)
  })
}

for (const theme of ['night', 'day'] as const) {
  test(`${theme} throws recover from a missing felt bank without replaying the throw`, async ({ page }) => {
    let unavailable = ''
    await page.route(new RegExp(`dice-${theme}-[1-5]\\.(ogg|mp3)`), route => {
      const file = route.request().url().split('/').pop()!.split('.')[0]
      unavailable ||= file
      return file === unavailable ? route.abort() : route.continue()
    })
    await probeControls(page)
    await page.locator('#solo').click()
    const roll = () => page.evaluate(async ({ url, theme }) => {
      const { sound }: typeof import('../src/sound') = await import(url)
      sound.setDay(theme === 'day')
      sound.cue('throw')
    }, { url: '/src/sound.ts', theme })
    await roll()
    const bank = 'dice-' + theme + '-'
    await expect.poll(() => page.evaluate(prefix =>
      window.audioProbe.decoded.find(file => file.startsWith(prefix)), bank)).toBeTruthy()
    const throws = () => page.evaluate(() => window.audioProbe.plays.filter(
      play => /^(dice-|(?:day-)?throw)/.test(play.file)))
    await expect.poll(throws).toHaveLength(1)
    await page.clock.fastForward(550)
    await roll()
    const played = await throws()
    expect(played).toHaveLength(2)
    expect(played[1].file).toContain(bank)
    expect(played[1].file).not.toContain(unavailable)
  })
}

test('late dice audio cannot follow the player out of a duel and back', async ({ page }) => {
  await probeControls(page)
  await page.locator('#solo').click()
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500))
  await page.evaluate(async url => {
    const { sound }: typeof import('../src/sound') = await import(url)
    sound.stage('table')
    sound.cue('throw')
    sound.stage('home')
    sound.stage('table')
  }, '/src/sound.ts')
  await expect.poll(() => page.evaluate(() =>
    window.audioProbe.decoded.some(file => file.startsWith('throw')))).toBe(true)
  expect(await page.evaluate(() => window.audioProbe.throws)).toHaveLength(0)
  await page.clock.fastForward(550)
  await page.evaluate(async url => {
    const { sound }: typeof import('../src/sound') = await import(url)
    sound.cue('throw')
    sound.stage('table')
  }, '/src/sound.ts')
  await expect.poll(() => page.evaluate(() => window.audioProbe.throws)).toHaveLength(1)
})


test('a quick pause, departure or sky change retires a live die without replaying its tail', async ({page}) => {
  await probeControls(page)
  await page.locator('#solo').click()
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.stage('table')
    sound.cue('throw')
  }, '/src/sound.ts')
  await expect.poll(() => page.evaluate(() =>
    window.audioProbe.decoded.some(file => file.startsWith('dice-night-')))).toBe(true)
  for (const action of ['pause', 'leave', 'sky']) {
    await page.clock.fastForward(550)
    const result = await page.evaluate(async ({url, action}) => {
      const {sound}: typeof import('../src/sound') = await import(url)
      const probe = window.audioProbe
      probe.stops.length = 0
      const prior = probe.throws.length
      sound.cue('throw')
      sound.stage('table')
      const unchanged = probe.stops.length
      if (action === 'pause') {
        sound.suspend(true)
        sound.suspend(false)
      } else if (action === 'sky') {
        sound.setDay(true)
      } else {
        sound.stage('home')
        sound.stage('table')
      }
      return {played:probe.throws.length - prior, unchanged, stops:probe.stops}
    }, {url:'/src/sound.ts', action})
    expect(result.played).toBe(1)
    expect(result.unchanged).toBe(0)
    expect(result.stops).toHaveLength(1)
    const {end, fade} = result.stops[0]
    expect(fade).toBeGreaterThan(0.025)
    expect(fade).toBeLessThan(0.2)
    expect(end - fade).toBeCloseTo(0.005, 4)
  }
})


test('a quick portrait change cancels pending notes and fades the sounding phrase', async ({page}) => {
  await probeControls(page)
  await page.locator('#solo').click()
  await expect.poll(() => page.evaluate(file => window.audioProbe.decoded.includes(file), fallbackBank)).toBe(true)
  for (const day of [false, true]) {
    const result = await page.evaluate(async ({url, day, bank}) => {
      const {sound}: typeof import('../src/sound') = await import(url)
      sound.setDay(day)
      const probe = window.audioProbe
      const count = () => probe.plays.filter(p => p.file === bank && p.offset === 4 * .64).length
      const before = count()
      probe.motifStops.length = 0
      sound.previewAnimal(3)
      sound.previewAnimal(3)
      const repeat = probe.motifStops.length
      sound.previewAnimal(0)
      return {notes: count() - before, repeat, stops: probe.motifStops}
    }, {url:'/src/sound.ts', day, bank:fallbackBank})
    expect(result.notes).toBe(3)
    expect(result.repeat).toBe(0)
    expect(result.stops).toHaveLength(3)
    expect(result.stops[0]).toBeGreaterThan(.03)
    expect(result.stops[0]).toBeLessThan(.16)
    expect(result.stops[2]).toBeLessThan(.01)
  }
})

test('a live throw leaves the sky transition clear of incidental hover sounds', async ({page}) => {
  await probeControls(page)
  await page.locator('#solo').click()
  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500))
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.stage('table')
    sound.setDay(true)
  }, '/src/sound.ts')
  await page.clock.fastForward(300)
  await page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.control('brass')
    sound.cue('throw')
  }, '/src/sound.ts')
  await ready(page,'day')
  await expect.poll(() => page.evaluate(() => window.audioProbe.throws.length)).toBe(1)
  const hover = () => page.evaluate(async url => {
    const {sound}: typeof import('../src/sound') = await import(url)
    sound.control('hover')
  }, '/src/sound.ts')
  await page.clock.fastForward(1400)
  const before = (await controls(page)).length
  await hover()
  expect(await controls(page)).toHaveLength(before)
  await page.clock.fastForward(2200)
  await hover()
  expect(await controls(page)).toHaveLength(before + 1)
})

for (const theme of ['night', 'day'] as const) {
  test(theme + ' chamber attack leaves room for the instrument before hover resumes', async ({ page }) => {
    await probeControls(page)
    await warmSettings(page, 'night')
    if (theme === 'day') {
      await page.locator('#eclipse').press('Enter')
      await page.clock.fastForward(3700)
    }
    await page.locator('#solo').press('Enter')
    await ready(page, theme)
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 500))
    await page.clock.fastForward(4000)
    const perform = (action: 'lead' | 'hover') => page.evaluate(async ({ url, action }) => {
      const { sound }: typeof import('../src/sound') = await import(url)
      if (action === 'lead') sound.accent(action)
      else sound.control(action)
    }, { url: '/src/sound.ts', action })
    await perform('lead')
    await expect.poll(() => page.evaluate(theme =>
      window.audioProbe.plays.some(p => p.file.startsWith('chamber-' + theme + '-1.')), theme)).toBe(true)
    const before = (await controls(page)).length
    await page.clock.fastForward(200)
    await perform('hover')
    expect(await controls(page)).toHaveLength(before)
    await page.clock.fastForward(150)
    await perform('hover')
    expect(await controls(page)).toHaveLength(before + 1)
  })
}
