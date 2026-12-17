import './prelude.css'
import { publicAsset } from './public-assets'
import { prefs } from './preferences'
import { sound } from './sound'

const deadline = 3500
const portrait = '(max-aspect-ratio: 1/1)'
const fonts = [
  '400 32px Almendra',
  '500 16px "Alegreya Sans"',
  '700 16px "Alegreya Sans"',
  'italic 600 24px "Cormorant Garamond"',
  '700 24px "Cormorant Garamond"',
  '500 20px "Grenze Gotisch"',
]

function decode(name: string, priority: 'high' | 'low' | 'auto' = 'auto'): Promise<void> {
  const img = new Image()
  img.fetchPriority = priority
  img.src = publicAsset(`art/${name}.webp`)
  return img.decode()
}

export function prelude(start: () => void): void {
  const screen = document.querySelector<HTMLElement>('#stage > .prelude')
  const meter = screen?.querySelector<HTMLProgressElement>('#prelude-progress')
  if (!screen || !meter) {
    start()
    return
  }
  // The cover and title controls need these at first paint. Subsequent screens
  // can fetch their own assets, so they never hold the menu behind this meter.
  const phone = matchMedia(portrait).matches
  const suffix = phone ? '-mobile' : ''
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  const jobs = [
    decode('opening' + suffix, 'high'),
    decode('vitrail' + suffix),
    decode('enamel'),
    decode('lilies'),
    ...fonts.map((font) => document.fonts.load(font)),
  ]
  // Don't hold the title on a slow shader download. If the renderer is
  // cached, compile the dice and shadows while this meter is visible.
  if (!connection?.saveData) {
    const prepare = import('./dice').then(({ prepareDice }) => prepareDice()).catch(() => {})
    jobs.push(Promise.race([prepare, new Promise<void>((resolve) => setTimeout(resolve, 480))]))
  }
  if (prefs.music || prefs.ambience || prefs.effects) sound.prepareOutput()
  let settled = 0
  let finished = false
  let lastNotch = 0
  let audio = false
  const listeners = new AbortController()
  const timer = window.setTimeout(enter, deadline)

  function activate(event: Event) {
    if (audio || !event.isTrusted || navigator.userActivation?.isActive === false) return
    audio = true
    listeners.abort()
    sound.unlock()
    sound.progress(settled / jobs.length)
  }
  screen.addEventListener('pointerdown', activate, { signal: listeners.signal })
  screen.addEventListener('pointerup', activate, { signal: listeners.signal })
  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.repeat && (event.key === 'Enter' || event.key === ' ')) activate(event)
    },
    { signal: listeners.signal },
  )

  function enter() {
    if (finished) return
    finished = true
    clearTimeout(timer)
    listeners.abort()
    screen!.remove()
    start()
    // The remaining cast and table artwork can load after the cover.
    if (connection?.saveData) return
    // Stagger the decodes. A burst of eight bitmaps could otherwise steal
    // the first frame from a theme change on a high-density phone.
    const assets = [
      'inlay',
      'fox',
      'rivals',
      'gauge',
      'eclipse' + suffix,
      'light-fox',
      'light-rivals',
      'glass' + suffix,
    ]
    const schedule = () =>
      window.setTimeout(() => {
        if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 750 })
        else requestAnimationFrame(warm)
      }, 130)
    function warm() {
      if (document.hidden || document.querySelector('#eclipse:disabled')) {
        window.setTimeout(schedule, 600)
        return
      }
      const name = assets.shift()
      if (!name) return
      void decode(name, 'low').then(schedule, schedule)
    }
    requestAnimationFrame(schedule)
  }

  for (const job of jobs) {
    void job
      .catch(() => {})
      .then(() => {
        if (finished) return
        const value = Math.round((++settled / jobs.length) * 100)
        meter.value = value
        screen.style.setProperty('--ready', `${value}%`)
        const notch = Math.floor(value / 25)
        if (audio && notch > lastNotch) {
          lastNotch = notch
          sound.progress(value / 100)
        }
        if (settled === jobs.length) enter()
      })
  }
}
