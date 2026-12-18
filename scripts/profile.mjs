import { chromium, firefox, webkit, expect } from '@playwright/test'

// Run with the app serving at 5182. PROFILE_URL can point at a production preview.
const url = process.env.PROFILE_URL || 'http://127.0.0.1:5182'
const browsers = {
  firefox: { launcher: firefox, options: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } },
  webkit: { launcher: webkit, options: {} },
  chromium: { launcher: chromium, options: { args: ['--mute-audio'] } },
}
const defaultViewports = [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]
const configuredViewports = process.env.PROFILE_VIEWPORTS?.trim()
const viewports = configuredViewports
  ? configuredViewports.split(',').map((size) => {
    const match = size.trim().match(/^([1-9]\d*)\s*[x×]\s*([1-9]\d*)$/i)
    if (!match) throw new Error('Invalid PROFILE_VIEWPORTS entry "' + size + '". Use 390x844,320x568.')
    return { width: Number(match[1]), height: Number(match[2]) }
  })
  : defaultViewports
const round = (value) => Math.round(value * 10) / 10

function summarize(entries) {
  const groups = {}
  for (const entry of entries) {
    const path = new URL(entry.name).pathname
    const type =
      /\.(?:m?js|ts)$/.test(path) || path.includes('/@vite/')
        ? 'js'
        : /\.(?:ogg|mp3)$/.test(path)
          ? 'audio'
          : /\.(?:webp|svg|png|jpg)$/.test(path)
            ? 'image'
            : /\.woff2?$/.test(path)
              ? 'font'
              : 'other'
    const group = (groups[type] ??= { requests: 0, transferred: 0, encodedBody: 0, decodedBody: 0 })
    group.requests++
    group.transferred += entry.transferSize
    group.encodedBody += entry.encodedBodySize
    group.decodedBody += entry.decodedBodySize
  }
  return groups
}

async function beginFrames(page, milliseconds) {
  await page.evaluate((duration) => {
    // Playwright may wait for a moving control to settle. Arm the probe now,
    // but measure from the trusted pointer event, before the game's handlers.
    window.rolluminatiProfile = new Promise((resolve) => {
      const deadline = setTimeout(() => resolve({timeout:true}), duration + 10000)
      window.addEventListener('pointerdown', event => {
        performance.clearResourceTimings()
        const start = performance.now()
        const intervals = []
        const slowFrames = []
        let firstFrameMs
        let previous
        function draw() {
          const now = performance.now()
          if (previous === undefined) firstFrameMs = now - start
          else {
            const interval = now - previous
            intervals.push(interval)
            if (interval > 33.5)
              slowFrames.push({ startMs: Math.round(previous - start), durationMs: Math.round(interval) })
          }
          previous = now
          if (now - start < duration) requestAnimationFrame(draw)
          else {
            clearTimeout(deadline)
            resolve({ intervals, slowFrames, firstFrameMs, observedMs: now - start, pointer: event.pointerType })
          }
        }
        requestAnimationFrame(draw)
      }, { capture: true, once: true })
    })
  }, milliseconds)
}

async function endFrames(page) {
  const probe = await page.evaluate(() => window.rolluminatiProfile)
  if (probe.timeout || probe.pointer !== 'touch' || !probe.intervals.length)
    throw new Error('Expected a complete frame sample beginning with a touch')
  const { intervals, slowFrames, firstFrameMs, observedMs } = probe
  const sorted = [...intervals].sort((a, b) => a - b)
  const mean = intervals.reduce((sum, duration) => sum + duration, 0) / intervals.length
  return {
    pointer: probe.pointer,
    samples: intervals.length,
    firstFrameMs: round(firstFrameMs),
    observedMs: round(observedMs),
    fps: sorted.length ? round(1000 / mean) : null,
    p95FrameMs: sorted.length ? round(sorted[Math.ceil(sorted.length * 0.95) - 1]) : null,
    p99FrameMs: sorted.length ? round(sorted[Math.ceil(sorted.length * 0.99) - 1]) : null,
    worstFrameMs: sorted.length ? round(sorted.at(-1)) : null,
    framesOverBudget: slowFrames.length,
    slowFrames,
    framesOver50ms: intervals.filter((duration) => duration > 50).length,
  }
}

async function collectResources(page, navigation = false) {
  const entries = await page.evaluate((includeNavigation) => {
    const entries = performance.getEntriesByType('resource')
    if (includeNavigation) entries.push(...performance.getEntriesByType('navigation'))
    return entries.map((item) => ({
      name: item.name,
      transferSize: item.transferSize,
      encodedBodySize: item.encodedBodySize,
      decodedBodySize: item.decodedBodySize,
    }))
  }, navigation)
  return {
    groups: summarize(entries),
    largest: entries
      .sort((a, b) => b.transferSize - a.transferSize)
      .slice(0, 5)
      .map((entry) => ({ path: new URL(entry.name).pathname, bytes: entry.transferSize })),
  }
}

async function profile(browser, name, viewport) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: 'no-preference',
    hasTouch: true,
    isMobile: name === 'webkit',
    deviceScaleFactor: Number(process.env.PROFILE_DPR || 1),
  })
  await context.addInitScript(() => {
    // Production previews do not include Vite's test-mode silence.
    // Keep the mixer and streaming paths live, with the final output at zero.
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      return play.call(this)
    }
    const connect = AudioNode.prototype.connect
    const outputs = new WeakMap()
    AudioNode.prototype.connect = function (target, ...ports) {
      if (target !== this.context.destination || !(this.context instanceof AudioContext))
        return connect.call(this, target, ...ports)
      let sink = outputs.get(this.context)
      if (!sink) {
        sink = this.context.createGain()
        sink.gain.value = 0
        connect.call(sink, target)
        outputs.set(this.context, sink)
      }
      connect.call(this, sink, ...ports)
      return target
    }
    const base = HTMLCanvasElement.prototype
    const getContext = base.getContext
    const contexts = new WeakSet()
    let diceContext
    const stats = { attempts: 0, created: 0, shadersCompiled: 0, programsLinked: 0, lost: 0, restored: 0 }

    base.getContext = function (type, ...args) {
      if (type !== 'webgl2') return Reflect.apply(getContext, this, [type, ...args])
      stats.attempts++
      const context = Reflect.apply(getContext, this, [type, ...args])
      if (context && !contexts.has(context)) {
        contexts.add(context)
        diceContext = context
        stats.created++
        this.addEventListener('webglcontextlost', () => stats.lost++)
        this.addEventListener('webglcontextrestored', () => stats.restored++)
      }
      return context
    }

    const gl = window.WebGL2RenderingContext?.prototype
    if (gl) {
      const compile = gl.compileShader
      const link = gl.linkProgram
      gl.compileShader = function (shader) {
        stats.shadersCompiled++
        return compile.call(this, shader)
      }
      gl.linkProgram = function (program) {
        stats.programsLinked++
        return link.call(this, program)
      }
    }
    window.rolluminatiWebGLProfile = (includeRenderer = false) => {
      const details = { ...stats }
      if (includeRenderer && diceContext && !diceContext.isContextLost()) {
        details.version = diceContext.getParameter(diceContext.VERSION)
        details.renderer = diceContext.getParameter(diceContext.RENDERER)
      }
      return details
    }
  })
  // No player output during WebKit measurements. Keep the actual graph,
  // decoders and transitions so their cost is included in frame timing.
  if (name === 'webkit')
    await context.addInitScript(() => {
      const connect = AudioNode.prototype.connect
      const sinks = new WeakMap()
      AudioNode.prototype.connect = function (target, ...ports) {
        if (this.context instanceof AudioContext && target === this.context.destination) {
          if (!sinks.has(this.context)) {
            const sink = this.context.createGain()
            sink.gain.value = 0
            connect.call(sink, target)
            sinks.set(this.context, sink)
          }
          target = sinks.get(this.context)
        }
        return Reflect.apply(connect, this, [target, ...ports])
      }
    })
  const page = await context.newPage()
  const diagnostics = []
  const requests = []
  let phase = 'startup'
  page.on('request', (request) => requests.push({ path: new URL(request.url()).pathname, phase }))
  page.on('pageerror', (error) => diagnostics.push({ phase, type: 'pageerror', details: error.message }))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      diagnostics.push({ phase, type: message.type(), details: message.text() })
    }
  })
  page.on('requestfailed', (request) =>
    diagnostics.push({
      phase,
      type: 'requestfailed',
      details: `${request.failure()?.errorText} ${request.url()}`,
    }),
  )
  page.on('response', (response) => {
    if (response.status() >= 400)
      diagnostics.push({
        phase,
        type: 'http',
        details: `${response.status()} ${response.url()}`,
      })
  })

  try {
    await page.goto(url, { waitUntil: 'load' })
    await expect(page.locator('#solo')).toBeVisible()
    const startup = await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.querySelectorAll('.paper img')].map((img) => img.decode()))
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const navigation = performance.getEntriesByType('navigation')[0]
      return {
        responseMs: navigation.responseStart,
        domContentLoadedMs: navigation.domContentLoadedEventEnd,
        loadMs: navigation.loadEventEnd,
        titleReadyMs: performance.now(),
        paints: Object.fromEntries(
          performance.getEntriesByType('paint').map((entry) => [entry.name, entry.startTime]),
        ),
        dpr: devicePixelRatio,
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        shadersCompiled: window.rolluminatiWebGLProfile().shadersCompiled,
        webgl: window.rolluminatiWebGLProfile(),
      }
    })
    for (const [key, value] of Object.entries(startup)) {
      if (typeof value === 'number') startup[key] = round(value)
    }
    startup.resources = await collectResources(page, true)

    async function transition(toDay) {
      phase = toDay ? 'night-to-day' : 'day-to-night'
      await beginFrames(page, 4000)
      const switcher = page.locator('#eclipse')
      await switcher.tap()
      await expect(switcher).toHaveAccessibleName(toDay ? 'Switch to night' : 'Switch to day')
      await expect(switcher).toBeEnabled({ timeout: 6000 })
      const frames = await endFrames(page)
      await expect(page.locator('.cover')).toHaveAttribute('data-resting-plate', toDay ? 'day' : 'night')
      const loops = await page.locator('.cover').evaluate((cover, day) => {
        const running = node => node.getAnimations({subtree:true}).filter(a =>
          a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).length
        const hidden = day ? '.paper > picture,.paper > .players,.nightlight' : '.day-print'
        return {
          active: running(cover),
          hidden: [...cover.querySelectorAll(hidden)].reduce((sum,node) => sum + running(node), 0),
        }
      }, toDay)
      return { frames, loops, resources: await collectResources(page) }
    }
    const nightToDay = await transition(true)
    const dayToNight = await transition(false)
    if (process.env.PROFILE_COVER_ONLY)
      return { browser: name, viewport, startup, nightToDay, dayToNight, diagnostics }

    phase = 'match-entry'
    await beginFrames(page, 2400)
    await page.locator('#solo').tap()
    const casting = page.locator('.casting')
    await expect(casting.locator('button.animal')).toHaveCount(4)
    await casting.locator('[data-level="easy"]').tap()
    await casting.locator('#begin').tap()
    await expect(page.locator('.board')).toBeVisible()
    await expect(page.locator('.board button.slot')).toHaveCount(8)
    const matchEntry = {
      frames: await endFrames(page),
      resources: await collectResources(page),
      webgl: await page.evaluate(() => window.rolluminatiWebGLProfile()),
    }

    phase = 'dice'
    const availableDice = page.locator('.board button.slot:not([disabled])')
    await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
    await expect(availableDice.first()).toBeEnabled({ timeout: 12000 })
    await beginFrames(page, 3300)
    let throws = 0
    for (let index = 0; index < 3; index++) {
      if (!(await availableDice.count())) break
      await availableDice.first().tap()
      throws++
      // Pace the input across several animation intervals rather than queuing it all at once.
      if (index < 2) await page.waitForTimeout(540)
    }
    await expect(page.locator('.board .landing').first()).toBeAttached()
    const dice = { throws, frames: await endFrames(page), resources: await collectResources(page) }
    const layout = await page.evaluate(() => {
      const board = document.querySelector('.board')
      const box = board.getBoundingClientRect()
      const firstDie = board.querySelector('button.slot').getBoundingClientRect()
      const lastDie = board.querySelector('.tray button.slot:last-child').getBoundingClientRect()
      const canvas = board.querySelector('.zone.webgl canvas.dice-surface')
      return {
        viewport: [innerWidth, innerHeight],
        documentSize: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
        board: [box.width, box.height].map(Math.round),
        dieTarget: [firstDie.width, firstDie.height].map(Math.round),
        lastDieBottom: Math.round(lastDie.bottom),
        webglCanvas: Boolean(canvas),
        webglBufferPixels: canvas ? canvas.width * canvas.height : null,
        railControls: [...board.querySelectorAll('.rail button')].map((button) => button.id),
      }
    })
    return {
      browser: name,
      viewport,
      startup,
      nightToDay,
      dayToNight,
      matchEntry,
      dice,
      layout,
      webgl: await page.evaluate(() => window.rolluminatiWebGLProfile(true)),
      requestCount: Object.fromEntries(
        [...new Set(requests.map((request) => request.phase))].map((key) => [
          key,
          requests.filter((request) => request.phase === key).length,
        ]),
      ),
      diagnostics,
    }
  } catch (error) {
    return { browser: name, viewport, phase, error: String(error), diagnostics }
  } finally {
    await context.close()
  }
}

const selected = process.argv.slice(2)
for (const [name, { launcher, options }] of Object.entries(browsers)) {
  if (selected.length && !selected.includes(name)) continue
  const browser = await launcher.launch(options)
  try {
    for (const viewport of viewports) {
      const result = await profile(browser, name, viewport)
      console.log(JSON.stringify(result))
      if (result.error) process.exitCode = 1
    }
  } finally {
    await browser.close()
  }
}
