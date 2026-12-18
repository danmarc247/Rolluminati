import { PaintClock } from './paint-clock'
// The two night prints have different corner drawings. Coordinates are in the
// source pixels, using the same fitted paper bounds as the painted plate.
const ornaments = {
  864: {
    x: 718, y: 1658, width: 134, height: 91,
    wing: [770, 851, 1664, 1727, 779, 1714],
    jaw: [726, 753, 1714, 1727, 1741, 10],
  },
  1586: {
    x: 1444, y: 840, width: 127, height: 78,
    wing: [1495, 1570, 843, 899, 1508, 886],
    jaw: [1449, 1473, 879, 893, 908, 10],
  },
} as const

const clamp = (value: number) => Math.min(1, Math.max(0, value))
function ease(value: number) {
  const x = clamp(value)
  return x * x * (3 - 2 * x)
}
function feather(value: number, min: number, max: number, edge: number) {
  return ease((value - min) / edge) * ease((max - value) / edge)
}

const flute = {
  864: {
    x: 60, y: 1686, width: 75, height: 68,
    head: [66, 104, 1689, 1737, 94, 1726],
    fingers: [[110, 1730], [122, 1737]],
  },
  1586: {
    x: 76, y: 850, width: 76, height: 70,
    head: [82, 127, 852, 904, 111, 889],
    fingers: [[128, 896], [140, 903]],
  },
} as const

// The long ears follow the neck. The folded wing hinges at the shoulder,
// clear of the poppy, feet and scrolling stem.
const bird = {
  864: { x: 742, y: 932, width: 106, height: 128, neck: [809,998], shoulder: [806,1006] },
  1586: { x: 788, y: 802, width: 110, height: 116, neck: [858,866], shoulder: [854,874] },
} as const
type Bird = (typeof bird)[keyof typeof bird]
type Winged = (typeof ornaments)[keyof typeof ornaments]
type Flute = (typeof flute)[keyof typeof flute]
type Plate = Winged | Flute | Bird
type Fields = { x: Float32Array; y: Float32Array }

function field(plate: Plate, offsets: (u: number, v: number) => [number, number]): Fields {
  const { x, y, width, height } = plate
  const dx = new Float32Array(width * height)
  const dy = new Float32Array(width * height)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const index = row * width + column
      const [u, v] = offsets(x + column, y + row)
      dx[index] = u
      dy[index] = v
    }
  }
  return { x: dx, y: dy }
}

function raster(context: CanvasRenderingContext2D, image: HTMLImageElement, plate: Plate) {
  const { x, y, width, height } = plate
  context.drawImage(image, x, y, width, height, 0, 0, width, height)
  const source = context.getImageData(0, 0, width, height).data
  const frame = context.createImageData(width, height)
  const output = frame.data
  const alpha = new Uint8Array(width * height)
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++)
      alpha[row * width + column] =
        Math.round(255 * clamp(Math.min(column, row, width - 1 - column, height - 1 - row) / 3))
  }

  return (fields: Fields[], weights: number[], jawClose = 0) => {
    output.set(source)
    const jaw = 'jaw' in plate ? plate.jaw : undefined
    for (let row = 0; row < height; row++) {
      const worldY = y + row
      const jawRow = jaw && jawClose && worldY > jaw[2] && worldY < jaw[4]
      for (let column = 0; column < width; column++) {
        const index = row * width + column
        const base = index * 4
        output[base + 3] = alpha[index]
        let dx = 0
        let dy = 0
        for (let i = 0; i < fields.length; i++) {
          dx += weights[i] * fields[i].x[index]
          dy += weights[i] * fields[i].y[index]
        }
        if (jawRow) {
          const [left, right, upperLip, lowerLip, chin, rise] = jaw
          const moved = lowerLip - jawClose * rise * feather(x + column, left, right, 8)
          // Compress the gape, then stretch the shadow below it. The upper
          // lip and neck stay fixed and the lower lip never crosses them.
          const sourceY = worldY <= moved
            ? upperLip + (worldY - upperLip) * (lowerLip - upperLip) / (moved - upperLip)
            : lowerLip + (worldY - moved) * (chin - lowerLip) / (chin - moved)
          dy += sourceY - worldY
        }
        if (!dx && !dy) continue
        const u = Math.min(width - 1.001, Math.max(0, column + dx))
        const v = Math.min(height - 1.001, Math.max(0, row + dy))
        const ix = Math.floor(u)
        const iy = Math.floor(v)
        const fx = u - ix
        const fy = v - iy
        const a = (iy * width + ix) * 4
        const b = a + width * 4
        for (let channel = 0; channel < 3; channel++) {
          const top = source[a + channel] * (1 - fx) + source[a + channel + 4] * fx
          const bottom = source[b + channel] * (1 - fx) + source[b + channel + 4] * fx
          output[base + channel] = top * (1 - fy) + bottom * fy
        }
      }
    }
    context.putImageData(frame, 0, 0)
  }
}

function painter(context: CanvasRenderingContext2D, image: HTMLImageElement, plate: Plate) {
  const paint = raster(context, image, plate)
  if ('neck' in plate) {
    const [x,y] = plate.neck
    const [sx,sy] = plate.shoulder
    const nod = field(plate, (u,v) => {
      const weight = feather(u,x-53,x+38,10) * feather(v,y-65,y+6,10) *
        ease((u-x+20+(y-v)*.68)/12)
      return [(v-y)*.078*weight, -(u-x)*.093*weight]
    })
    const flick = field(plate, (u,v) => {
      const weight = feather(u,sx-57,sx+8,10) * feather(v,sy-7,sy+43,9) *
        feather(u-sx+(v-sy)*1.15,-29,14,9)
      return [(v-sy)*.10*weight, -(u-sx)*.125*weight]
    })
    const pulse = (t:number) => Math.sin(Math.PI*clamp(t)) ** 2
    return (head:number,wing:number) => paint([nod,flick],[
      pulse(head/.63) - .38*pulse((head-.54)/.46),
      pulse(wing/.58) + .52*pulse((wing-.52)/.48),
    ])
  }
  if ('wing' in plate) {
    const [left, right, top, bottom, hingeX, hingeY] = plate.wing
    const wing = field(plate, (u, v) => {
      const soft = feather(u, left, right, 8) * feather(v, top, bottom, 9)
      return [(v - hingeY) * 0.095 * soft, -(u - hingeX) * 0.13 * soft]
    })
    return (w: number, m: number) => paint(
      [wing], [Math.sin(Math.PI * w) ** 2 * (1 - 0.23 * Math.sin(2 * Math.PI * w))],
      Math.min(ease(m / 0.38), ease((1 - m) / 0.42)),
    )
  }
  const [left, right, top, bottom, mouthX, mouthY] = plate.head
  const head = field(plate, (u, v) => {
    const soft = feather(u, left, right, 9) * feather(v, top, bottom, 10)
    // Pivot through the embouchure so the flute stays at the musician's lips.
    return [(v - mouthY) * 0.045 * soft, -(u - mouthX) * 0.061 * soft]
  })
  const fingers = plate.fingers.map(([tipX, tipY]) => field(plate, (u, v) => {
    const soft = feather(u, tipX - 7, tipX + 7, 5) * feather(v, tipY - 5, tipY + 4, 3)
    return [-0.45 * soft, 2.35 * soft]
  }))
  const tap = (time: number, from: number, to: number) =>
    Math.sin(Math.PI * clamp((time - from) / (to - from))) ** 2
  return (phrase: number, nod: number) => paint(
    [...fingers, head],
    [tap(phrase, 0.05, 0.38) + tap(phrase, 0.58, 0.98) * 0.62,
      tap(phrase, 0.28, 0.64), Math.sin(Math.PI * nod) ** 2],
  )
}

const presets = {
  bird: {
    plates: bird, className: 'bird-ornament',
    gestures: [
      { name: 'head', duration: 1320, first: 1450, drift: 750, interval: 3200, jitter: 2600 },
      { name: 'wing', duration: 1680, first: 6600, drift: 1900, interval: 12600, jitter: 6800 },
    ],
  },
  winged: {
    plates: ornaments, className: 'corner-ornament',
    gestures: [
      { name: 'wing', duration: 1700, first: 5400, drift: 2500, interval: 13_000, jitter: 9000 },
      { name: 'mouth', duration: 1450, first: 3000, drift: 2000, interval: 9300, jitter: 7600 },
    ],
  },
  flute: {
    plates: flute, className: 'flute-ornament',
    gestures: [
      { name: 'fingers', duration: 1800, first: 4500, drift: 1300, interval: 8400, jitter: 5400 },
      { name: 'head', duration: 1500, first: 7200, drift: 2000, interval: 15_000, jitter: 9000 },
    ],
  },
} as const

function animateDetail(
  cover: HTMLElement,
  layer: HTMLElement,
  image: HTMLImageElement,
  wide: MediaQueryList,
  reduced: MediaQueryList,
  preset: (typeof presets)[keyof typeof presets],
) {
  const canvas = document.createElement('canvas')
  canvas.className = preset.className
  canvas.ariaHidden = 'true'
  canvas.hidden = true
  const context = canvas.getContext('2d')
  if (!context) return { refresh() {}, stop() {} }
  layer.append(canvas)
  let timer = 0
  let frame = 0
  let pausedAt: number | undefined
  let visible = false
  let draw: ReturnType<typeof painter> | undefined
  let source = ''
  const clock = new PaintClock()
  const gestures = preset.gestures.map((gesture) => ({ ...gesture, next: Infinity, start: -Infinity }))

  function available() {
    return cover.isConnected && visible && !document.hidden &&
      !reduced.matches && !document.documentElement.classList.contains('still') &&
      !cover.classList.contains('custom-ready') && cover.dataset.restingPlate !== 'day'
  }

  const obscured = () => cover.hasAttribute('data-motion-asleep') || cover.dataset.faintPlate === 'night'

  function halt() {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    timer = frame = 0
    clock.reset()
  }

  function park() {
    halt()
    pausedAt = undefined
    canvas.style.opacity = '0'
    delete canvas.dataset.gesture
    for (const gesture of gestures) {
      gesture.next = Infinity
      gesture.start = -Infinity
    }
  }

  function animate(now: number) {
    if (!available() || !draw) return park()
    if (obscured()) return refresh()
    frame = 0
    for (const gesture of gestures) {
      if (now < gesture.next) continue
      gesture.start = now
      gesture.next = now + gesture.interval + Math.random() * gesture.jitter
    }
    const [first, second] = gestures.map(({ start, duration }) => clamp((now - start) / duration))
    if (first === 1 && second === 1) {
      canvas.style.opacity = '0'
      delete canvas.dataset.gesture
      timer = window.setTimeout(startFrame, Math.max(0, Math.min(...gestures.map(({ next }) => next)) - now))
      return
    }
    if (clock.step(now) !== undefined) {
      draw(first, second)
      if (canvas.style.opacity !== '1') canvas.style.opacity = '1'
      const pose = first === 1 ? gestures[1].name : second === 1 ? gestures[0].name
        : gestures[0].name + ' ' + gestures[1].name
      if (canvas.dataset.gesture !== pose) canvas.dataset.gesture = pose
    }
    frame = requestAnimationFrame(animate)
  }

  function startFrame() {
    timer = 0
    clock.reset()
    frame = requestAnimationFrame(animate)
  }

  function refresh() {
    const size = wide.matches ? 1586 : 864
    if (!image.complete || image.naturalWidth !== size) {
      park()
      canvas.hidden = true
      return
    }
    if (image.currentSrc !== source) {
      park()
      const plate = preset.plates[size]
      canvas.width = plate.width
      canvas.height = plate.height
      const percent = (part: number, whole: number) => part / whole * 100 + '%'
      canvas.style.left = percent(plate.x, image.naturalWidth)
      canvas.style.top = percent(plate.y, image.naturalHeight)
      canvas.style.width = percent(plate.width, image.naturalWidth)
      canvas.style.height = percent(plate.height, image.naturalHeight)
      draw = painter(context!, image, plate)
      source = image.currentSrc
    }
    canvas.hidden = false
    if (!available()) return park()
    // A translucent dialog leaves the painting visible. Hold its exact
    // pose and remaining idle delay rather than redrawing the flat plate.
    if (obscured()) {
      if (frame || timer) {
        pausedAt = performance.now()
        halt()
      }
      return
    }
    if (frame || timer) return
    const now = performance.now()
    if (pausedAt !== undefined) {
      const elapsed = now - pausedAt
      pausedAt = undefined
      for (const gesture of gestures) {
        gesture.start += elapsed
        gesture.next += elapsed
      }
      if (canvas.dataset.gesture) startFrame()
      else timer = window.setTimeout(startFrame, Math.max(0, Math.min(...gestures.map(g => g.next)) - now))
      return
    }
    for (const gesture of gestures) gesture.next = now + gesture.first + Math.random() * gesture.drift
    timer = window.setTimeout(startFrame, Math.min(...gestures.map(({ next }) => next)) - now)
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  observer.observe(canvas)
  const motion = new MutationObserver(refresh)
  motion.observe(cover, { attributes: true, attributeFilter: ['data-faint-plate'] })
  motion.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  image.addEventListener('load', refresh)
  wide.addEventListener('change', refresh)
  reduced.addEventListener('change', refresh)
  refresh()
  return {
    refresh,
    stop() {
      park()
      observer.disconnect()
      motion.disconnect()
      image.removeEventListener('load', refresh)
      wide.removeEventListener('change', refresh)
      reduced.removeEventListener('change', refresh)
    },
  }
}


export function coverOrnament(
  cover: HTMLElement,
  layer: HTMLElement,
  image: HTMLImageElement,
  wide: MediaQueryList,
  reduced: MediaQueryList,
) {
  const details = Object.values(presets).map((preset) => animateDetail(cover, layer, image, wide, reduced, preset))
  return {
    refresh() {
      details.forEach((detail) => detail.refresh())
    },
    stop() {
      details.forEach((detail) => detail.stop())
    },
  }
}
