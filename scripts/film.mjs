import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile, unlink } from 'node:fs/promises'
import path from 'node:path'
import { chromium, expect } from '@playwright/test'

const formats = new Set(['390x844', '430x932'])
const options = { size: '390x844', out: '.cache/rolluminati-preview.mp4' }
for (const arg of process.argv.slice(2)) {
  if (arg === '--help') {
    console.log(
      'FILM_URL=http://127.0.0.1:5182 node scripts/film.mjs [--size=390x844|430x932] [--out=PATH.mp4]',
    )
    process.exit(0)
  }
  const match = /^--(size|out)=(.+)$/.exec(arg)
  if (!match) throw new Error(`Unknown option: ${arg}`)
  options[match[1]] = match[2]
}
if (!formats.has(options.size)) throw new Error('Use 390x844 or 430x932 for a portrait recording.')
const [width, height] = options.size.split('x').map(Number)
const url = process.env.FILM_URL || 'http://127.0.0.1:5182'
const output = path.resolve(options.out)
await mkdir('.cache', { recursive: true })
const scratch = await mkdtemp(path.resolve('.cache/film-'))
await mkdir(path.dirname(output), { recursive: true })

// This function runs in the page before any game code. Chromium is also launched
// muted, but the game graph is explicitly routed away from hardware output.
function installAudioRecorder() {
  const originalConnect = AudioNode.prototype.connect
  let audioContext
  let capture
  let recorder
  let audioStart
  let videoStart
  let armed = false
  let captureError
  let connections = 0
  const chunks = []

  function maybeRecord() {
    if (!armed || !capture || recorder || audioContext.state !== 'running') return
    const format = ['audio/webm;codecs=opus', 'audio/webm'].find((type) =>
      MediaRecorder.isTypeSupported(type),
    )
    if (!format) throw new Error('Chromium has no supported Web Audio recording format.')
    recorder = new MediaRecorder(capture.stream, { mimeType: format, audioBitsPerSecond: 128_000 })
    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size) chunks.push(event.data)
    })
    audioStart = performance.now()
    recorder.start()
  }

  AudioNode.prototype.connect = function (target, ...ports) {
    if (
      target === this.context.destination &&
      typeof this.context.createMediaStreamDestination === 'function'
    ) {
      connections++
      if (!capture) {
        audioContext = this.context
        try {
          capture = audioContext.createMediaStreamDestination()
          audioContext.addEventListener('statechange', maybeRecord)
        } catch (error) {
          captureError = String(error)
          return originalConnect.call(this, target, ...ports)
        }
      }
      if (this.context === audioContext) {
        const result = originalConnect.call(this, capture, ...ports)
        maybeRecord()
        return result
      }
    }
    return originalConnect.call(this, target, ...ports)
  }

  window.rolluminatiFilm = {
    async start() {
      await new Promise((resolve) =>
        requestAnimationFrame(() => {
          videoStart = performance.now()
          armed = true
          maybeRecord()
          resolve()
        }),
      )
    },
    async stop() {
      if (!recorder || recorder.state !== 'recording') {
        throw new Error(
          'The game never connected a running Web Audio graph to the recorder. ' +
            JSON.stringify({
              connections,
              context: audioContext?.state,
              recorder: recorder?.state,
              captureError,
            }),
        )
      }
      const durationMs = performance.now() - videoStart
      await new Promise((resolve) => {
        recorder.addEventListener('stop', resolve, { once: true })
        recorder.stop()
      })
      const bytes = new Uint8Array(await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer())
      const sections = []
      for (let offset = 0; offset < bytes.length; offset += 16384) {
        sections.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)))
      }
      return {
        data: btoa(sections.join('')),
        start: performance.timeOrigin + videoStart,
        delayMs: Math.max(0, audioStart - videoStart),
        durationMs,
      }
    },
  }
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function recordGameplay(page) {
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url, { waitUntil: 'load' })
      await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to day')
      await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all(
          [...document.querySelectorAll('.paper img')].map((img) => img.decode().catch(() => {})),
        )
      })
      break
    } catch (error) {
      if (attempt === 2 || !String(error).includes('Execution context was destroyed')) throw error
      await sleep(350)
    }
  }
  await page.evaluate(() => window.rolluminatiFilm.start())
  // Touch the painted bloom to unlock music without covering the title.
  await page.touchscreen.tap(Math.round(width * 0.065), Math.round(height * 0.025))
  await sleep(7000)
  await page.locator('#settings').click()
  await sleep(1580)
  await page.locator('#done').click()
  await sleep(1250)
  console.log('Recording cover and day/night reveal')
  await page.locator('#eclipse').click()
  await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to night')
  await sleep(9200)

  console.log('Recording duelist selection')
  await page.locator('#solo').click()
  const animals = page.locator('button.animal')
  const choose = page.locator('#animal')
  await Promise.race([animals.first().waitFor({ state: 'visible' }), choose.waitFor({ state: 'visible' })])
  if (!(await animals.first().isVisible())) await choose.click()
  await expect(animals).toHaveCount(4)
  await sleep(1800)
  await animals.nth(2).hover()
  await sleep(1420)
  await animals.nth(2).click()
  const easy = page.locator('[data-level="easy"]')
  if (await easy.isVisible()) await easy.click()
  await sleep(850)

  console.log('Recording countdown, throws, and the table lighting change')
  await page.locator('#begin').click()
  await expect(page.locator('.board')).toBeVisible()
  const die = page.locator('.board .tray button.slot:not([disabled])').first()
  await expect(page.locator('.board.live')).toBeVisible({ timeout: 8000 })
  await expect(die).toBeEnabled({ timeout: 12_000 })
  await die.click()
  await sleep(950)
  await die.click()
  await sleep(900)
  const light = page.locator('#light')
  await expect(light).toBeEnabled()
  await light.click()
  await expect(light).toHaveAccessibleName('Switch to day')
  await sleep(3900)
  if (await die.isVisible()) await die.click()
  // Let the first gem settle and the first die retire on the match clock.
  await sleep(6400)
  return page.evaluate(() => window.rolluminatiFilm.stop())
}

const browser = await chromium.launch({ args: ['--mute-audio'] })
let audio
const frames = []
const pending = []
const scale = Number(process.env.FILM_DPR || 1)
try {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: true,
    reducedMotion: 'no-preference',
  })
  try {
    await context.addInitScript(installAudioRecorder)
    const page = await context.newPage()
    page.on('pageerror', (error) => console.error(`Browser: ${error.message}`))
    // Capture actual compositor updates. Playwright's standard video writer
    // limits the output cadence, which obscures the smaller gestures.
    const stream = await context.newCDPSession(page)
    stream.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      void stream.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
      const file = `paint-${frames.length}.jpg`
      frames.push({ file, at: metadata.timestamp * 1000 })
      pending.push(writeFile(path.join(scratch, file), Buffer.from(data, 'base64')))
    })
    await stream.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 94,
      everyNthFrame: 1,
      maxWidth: width * scale,
      maxHeight: height * scale,
    })
    audio = await recordGameplay(page)
    await stream.send('Page.stopScreencast')
    await stream.detach()
    await Promise.all(pending)
  } finally {
    await context.close()
  }
} finally {
  await browser.close()
}

const source = path.join(scratch, 'portrait.ffconcat')
const soundPath = path.join(scratch, 'web-audio.webm')
await writeFile(soundPath, Buffer.from(audio.data, 'base64'))

// Use both browser clocks in epoch milliseconds. Preserve the actual frame
// durations including stalls, without synthesizing intermediate images.
const timing = ['ffconcat version 1.0']
const first = frames.findLastIndex((f) => f.at <= audio.start)
if (first < 0 || frames.length < 2) throw new Error('No matching compositor timestamps')
let t = audio.start
for (let i = first; i < frames.length; i++) {
  const end = Math.min(frames[i + 1]?.at ?? Infinity, audio.start + audio.durationMs)
  if (end <= t) continue
  timing.push('file ' + frames[i].file, 'option framerate 1000', 'duration ' + ((end - t) / 1000).toFixed(6))
  t = end
}
await writeFile(source, timing.join('\n') + '\n')
console.log('Captured frames / second', ((timing.length - 1) / 3 / (audio.durationMs / 1000)).toFixed(1))
const delay = Math.round(audio.delayMs)
const duration = (audio.durationMs / 1000).toFixed(3)
console.log(`Muxing portrait video with browser audio (${delay} ms initial silence)`)
execFileSync(
  'ffmpeg',
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    source,
    '-i',
    soundPath,
    '-filter_complex',
    `[0:v]setpts=PTS-STARTPTS,fade=t=out:st=${duration - 0.65}:d=0.65[video];` +
      `[1:a]asetpts=PTS-STARTPTS,adelay=${delay}:all=1,apad,afade=t=out:st=${duration - 2.2}:d=2.2[audio]`,
    '-map',
    '[video]',
    '-map',
    '[audio]',
    '-fps_mode',
    'vfr',
    '-c:v',
    'libx264',
    '-preset',
    'fast',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '144k',
    '-movflags',
    '+faststart',
    '-shortest',
    output,
  ],
  { stdio: 'inherit' },
)
for (const { file } of frames) await unlink(path.join(scratch, file))
console.log(output)
