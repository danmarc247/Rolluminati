import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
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
      const marker = document.createElement('span')
      marker.setAttribute('aria-hidden', 'true')
      marker.style.cssText =
        'position:fixed;left:0;top:0;width:16px;height:16px;z-index:2147483647;' +
        'background:#00ff00;pointer-events:none'
      document.body.append(marker)
      // Use a wall-time dwell so the marker spans several encoded video frames.
      await new Promise((resolve) => setTimeout(resolve, 220))
      await new Promise((resolve) =>
        requestAnimationFrame(() => {
          videoStart = performance.now()
          marker.remove()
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
      return { data: btoa(sections.join('')), delayMs: Math.max(0, audioStart - videoStart), durationMs }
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
  await sleep(2000)
  console.log('Recording cover and day/night reveal')
  await page.locator('#eclipse').click()
  await expect(page.locator('#eclipse')).toHaveAccessibleName('Switch to night')
  await sleep(5000)

  console.log('Recording duelist selection')
  await page.locator('#solo').click()
  const animals = page.locator('button.animal')
  const choose = page.locator('#animal')
  await Promise.race([animals.first().waitFor({ state: 'visible' }), choose.waitFor({ state: 'visible' })])
  if (!(await animals.first().isVisible())) await choose.click()
  await expect(animals).toHaveCount(4)
  await sleep(850)
  await animals.nth(2).hover()
  await sleep(550)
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
  await sleep(1500)
  return page.evaluate(() => window.rolluminatiFilm.stop())
}

const browser = await chromium.launch({ args: ['--mute-audio'] })
let audio
let video
try {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    hasTouch: true,
    reducedMotion: 'no-preference',
    recordVideo: { dir: scratch, size: { width, height } },
  })
  try {
    await context.addInitScript(installAudioRecorder)
    const page = await context.newPage()
    page.on('pageerror', (error) => console.error(`Browser: ${error.message}`))
    video = page.video()
    audio = await recordGameplay(page)
  } finally {
    await context.close()
  }
} finally {
  await browser.close()
}

const source = await video.path()
const soundPath = path.join(scratch, 'web-audio.webm')
await writeFile(soundPath, Buffer.from(audio.data, 'base64'))

// Playwright doesn't expose the screencast origin. Find the browser's visible
// sync marker in its WebM, then use the first frame after it as the video start.
const videoFrames = execFileSync(
  'ffprobe',
  [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'frame=best_effort_timestamp_time',
    '-of',
    'csv=p=0',
    source,
  ],
  { encoding: 'utf8' },
)
  .trim()
  .split(/\r?\n/)
  .map((line) => Number(line.split(',')[0]))
const colors = execFileSync('ffmpeg', [
  '-v',
  'error',
  '-i',
  source,
  '-vf',
  'crop=8:8:0:0,scale=1:1,format=rgb24',
  '-an',
  '-fps_mode',
  'passthrough',
  '-f',
  'rawvideo',
  '-',
])
if (videoFrames.length !== colors.length / 3)
  throw new Error('Could not match video pixels to frame timestamps.')
let pastMarker = false
const cut = videoFrames.find((_, frame) => {
  const [red, green, blue] = colors.subarray(frame * 3, frame * 3 + 3)
  const marker = green > 170 && red < 65 && blue < 65
  if (marker) pastMarker = true
  return pastMarker && !marker
})
if (cut === undefined) throw new Error(`No video synchronization marker found in ${source}.`)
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
    '-i',
    source,
    '-i',
    soundPath,
    '-filter_complex',
    `[0:v]trim=start=${cut}:duration=${duration},setpts=PTS-STARTPTS[video];` +
      `[1:a]asetpts=PTS-STARTPTS,adelay=${delay}:all=1,apad[audio]`,
    '-map',
    '[video]',
    '-map',
    '[audio]',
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
console.log(output)
