import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type ScoreProbe = {
  sound: typeof import('../src/sound').sound
  started: string[]
  players: Map<string, HTMLMediaElement>
  resumeAttempts?: string[]
}

declare global {
  interface Window {
    scoreProbe: ScoreProbe
    opened: AudioContext[]
  }
}

async function observeScore(page: Page) {
  await page.clock.install()
  await page.addInitScript(() => {
    const probe = {
      started: [] as string[],
      players: new Map<string, HTMLMediaElement>(),
    }
    Object.assign(window, { scoreProbe: probe })
    const original = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      const match = /\/audio\/(moonlight|vesper-waltz|(?:elation|nocturne)(?:[2-9]|10)?)\.(?:ogg|mp3)$/.exec(
        this.src,
      )
      if (match) {
        probe.started.push(match[1])
        probe.players.set(match[1], this)
      }
      return original.call(this)
    }
    const connect = AudioNode.prototype.connect
    Object.defineProperty(AudioNode.prototype, 'connect', {
      value(this: AudioNode, destination: AudioNode | AudioParam, ...args: number[]) {
        // Keep real media decoders and transitions running without speaker output.
        if (this.context instanceof AudioContext && destination === this.context.destination) {
          const silence = this.context.createGain()
          silence.gain.value = 0
          Reflect.apply(connect, silence, [destination])
          return Reflect.apply(connect, this, [silence, ...args])
        }
        return Reflect.apply(connect, this, [destination, ...args])
      },
    })
  })
  await page.goto('/')
  await expect(page.locator('#solo')).toBeVisible()
  const soundModule = '/src/sound.ts'
  await page.evaluate(async (url) => {
    const module: typeof import('../src/sound') = await import(url)
    window.scoreProbe.sound = module.sound
  }, soundModule)
}

const activeTitle = (page: Page) => page.evaluate(() => window.scoreProbe.sound.title())
const named = (page: Page, title: RegExp | string) => expect.poll(() => activeTitle(page)).toMatch(title)
const started = (page: Page, name: string) =>
  expect.poll(() => page.evaluate((track) => window.scoreProbe.started.includes(track), name)).toBe(true)

test('each palette has its own fixed title and casting pieces, and Settings can skip', async ({ page }) => {
  test.setTimeout(60_000)
  await observeScore(page)
  await page.locator('#settings').press('Enter')
  await named(page, /Ogive No\. 1/)
  await started(page, 'moonlight')
  await page.locator('#done').press('Enter')

  await page.locator('#eclipse').press('Enter')
  await named(page, 'Vesper Waltz')
  await started(page, 'vesper-waltz')
  await page.locator('#settings').press('Enter')
  await page.locator('#next-track').press('Enter')
  await named(page, /Scherzo in E minor/)
  await started(page, 'elation')
  await page.locator('#done').press('Enter')

  await page.locator('#solo').press('Enter')
  await expect(page.locator('.casting')).toBeVisible()
  await page.clock.fastForward(650)
  await named(page, /Folk Song/)
  await started(page, 'elation6')

  await page.locator('#cast-sky').press('Enter')
  await expect(page.locator('#cast-sky')).toHaveAccessibleName('Switch to day')
  await named(page, /Sa Taille/)
  await started(page, 'nocturne2')

  await page.locator('#back-home').press('Enter')
  await expect(page.locator('.cover')).toBeVisible()
  await page.clock.fastForward(650)
  await named(page, /Ogive No\. 1/)
})

test('the duel shuffles nine distinct pieces per palette and keeps its place across brief visits', async ({
  page,
}) => {
  await observeScore(page)
  await page.evaluate(() => {
    const { sound } = window.scoreProbe
    sound.setMusic(false)
    sound.stage('table')
  })
  await page.clock.fastForward(650)
  const firstNight = await activeTitle(page)
  const tracks = await page.evaluate(() => {
    const { sound } = window.scoreProbe
    const draw = () => {
      const titles = [sound.title()]
      for (let turn = 0; turn < 9; turn++) {
        sound.nextTrack()
        titles.push(sound.title())
      }
      return titles
    }
    const night = draw()
    sound.setDay(true)
    const day = draw()
    sound.setDay(false)
    return { night, day, returned: sound.title() }
  })
  expect(tracks.night[0]).toBe(firstNight)
  expect(new Set(tracks.night.slice(0, 9)).size).toBe(9)
  expect(new Set(tracks.day.slice(0, 9)).size).toBe(9)
  expect(tracks.night.at(-1)).not.toBe(tracks.night[8])
  expect(tracks.day.at(-1)).not.toBe(tracks.day[8])
  expect(tracks.returned).toBe(tracks.night.at(-1))
  expect(tracks.night.join(' ')).not.toMatch(/Ogive|Sa Taille|Folk Song|Vesper Waltz/)
  expect(tracks.day.join(' ')).not.toMatch(/Ogive|Sa Taille|Folk Song|Vesper Waltz/)
  expect(tracks.night.slice(0, 9).join(' ')).toContain('Old French Song')
  expect(tracks.day.slice(0, 9).join(' ')).toContain('Inquiétude')
  expect(tracks.day.some((piece) => tracks.night.includes(piece))).toBe(false)

  await page.evaluate(() => {
    const { sound } = window.scoreProbe
    sound.stage('cast')
    sound.stage('table')
    sound.stage('result')
    sound.stage('table')
  })
  await page.clock.fastForward(650)
  expect(await activeTitle(page)).toBe(tracks.returned)
})

test('short rounds keep the playing score, while long rounds and natural endings advance it', async ({
  page,
}) => {
  test.setTimeout(60_000)
  await observeScore(page)
  await page.locator('#solo').press('Enter')
  await page.locator('#begin').press('Enter')
  await expect(page.locator('.board')).toBeVisible()
  await page.clock.fastForward(650)

  const currentDuelPlayer = async () => {
    await expect
      .poll(() =>
        page.evaluate(() => {
          const { started, players } = window.scoreProbe
          const last = started.at(-1)
          if (!last || !/^nocturne(?!2$)/.test(last)) return false
          return (players.get(last)?.readyState ?? 0) >= 3
        }),
      )
      .toBe(true)
    return page.evaluate(() => window.scoreProbe.started.at(-1)!)
  }
  const first = await currentDuelPlayer()
  const [idle, active] = await page.evaluate((track) => {
    const { sound } = window.scoreProbe
    // Capture the real score node's targets in this task. The audio clock runs
    // independently of the mocked page timer.
    const graph = sound as unknown as { players: Map<string, { level?: GainNode }> }
    const gain = graph.players.get(track)?.level?.gain
    if (!gain) throw new Error('Duel playback has no Web Audio level node')
    const targets: { value: number; timeConstant: number }[] = []
    const setTarget = gain.setTargetAtTime.bind(gain)
    Object.defineProperty(gain, 'setTargetAtTime', {
      configurable: true,
      value(value: number, start: number, timeConstant: number) {
        targets.push({ value, timeConstant })
        return setTarget(value, start, timeConstant)
      },
    })
    sound.intensity(0)
    sound.intensity(1)
    Reflect.deleteProperty(gain, 'setTargetAtTime')
    return targets
  }, first)
  expect(idle.value / active.value).toBeCloseTo(0.72)
  expect(idle.timeConstant).toBeGreaterThan(1)
  const early = await activeTitle(page)
  await page.evaluate((track) => {
    const { players, sound } = window.scoreProbe
    const media = players.get(track)!
    Object.defineProperties(media, {
      duration: { value: 200, configurable: true },
      currentTime: { value: 62, configurable: true, writable: true },
    })
    sound.roundScore()
  }, first)
  expect(await activeTitle(page)).toBe(early)
  await page.evaluate((track) => {
    const { players, sound } = window.scoreProbe
    players.get(track)!.currentTime = 112
    sound.roundScore()
  }, first)
  await expect.poll(() => activeTitle(page)).not.toBe(early)
  await expect.poll(() => page.evaluate(() => window.scoreProbe.started.at(-1))).not.toBe(first)
  const second = await currentDuelPlayer()
  const beforeEnd = await activeTitle(page)
  await page.evaluate((track) => {
    const media = window.scoreProbe.players.get(track)!
    Object.defineProperties(media, {
      duration: { value: 125, configurable: true },
      currentTime: { value: 122, configurable: true, writable: true },
    })
    media.dispatchEvent(new Event('timeupdate'))
  }, second)
  await expect.poll(() => activeTitle(page)).not.toBe(beforeEnd)
  await expect.poll(() => page.evaluate(() => window.scoreProbe.started.at(-1))).not.toBe(second)
})

test('a deliberate tap on the night painting starts the title without opening a screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    const opened: AudioContext[] = []
    Object.assign(window, { opened })
    const Native = AudioContext
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options)
        opened.push(this)
      }
    }
  })
  await observeScore(page)
  const devices = () =>
    page.evaluate(() => {
      const contexts = window.opened
      return contexts.map((context) => context.state)
    })
  await expect.poll(devices).toEqual(['suspended'])
  expect(await page.evaluate(() => window.scoreProbe.started)).toEqual([])
  await page.mouse.click(30, 24)
  await expect.poll(devices).toEqual(['running'])
  await expect(page.locator('.cover')).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => window.scoreProbe.players.get('moonlight')?.paused)).toBe(false)
})

test('foregrounding tries to resume interrupted audio and the next tap retries', async ({ page }) => {
  await observeScore(page)
  await page.mouse.click(30, 24)
  const attempts = await page.evaluate(() => {
    const { context } = window.scoreProbe.sound as unknown as { context: AudioContext }
    let hidden = true
    const attempts: string[] = []
    let state = 'interrupted'
    Object.defineProperties(document, {
      hidden: { configurable: true, get: () => hidden },
      visibilityState: { configurable: true, get: () => (hidden ? 'hidden' : 'visible') },
    })
    Object.defineProperties(context, {
      state: { configurable: true, get: () => state },
      resume: {
        configurable: true,
        value() {
          attempts.push(state)
          return Promise.reject(new DOMException('Retry on user activation', 'NotAllowedError'))
        },
      },
    })
    document.dispatchEvent(new Event('visibilitychange'))
    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    state = 'suspended'
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    state = 'interrupted'
    window.scoreProbe.resumeAttempts = attempts
    return attempts.slice()
  })
  expect(attempts).toEqual(['interrupted', 'suspended'])
  await page.mouse.click(30, 24)
  expect(await page.evaluate(() => window.scoreProbe.resumeAttempts)).toEqual([
    'interrupted',
    'suspended',
    'interrupted',
  ])
})
