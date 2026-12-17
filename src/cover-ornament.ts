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

type Plate = (typeof ornaments)[keyof typeof ornaments]

function painter(context: CanvasRenderingContext2D, image: HTMLImageElement, plate: Plate) {
  const { x, y, width, height, wing, jaw } = plate
  const [left, right, top, bottom, hingeX, hingeY] = wing
  const [jawLeft, jawRight, upperLip, lowerLip, chin, rise] = jaw
  context.drawImage(image, x, y, width, height, 0, 0, width, height)
  const source = context.getImageData(0, 0, width, height).data
  const frame = context.createImageData(width, height)
  const output = frame.data
  const wingX = new Float32Array(width * height)
  const wingY = new Float32Array(width * height)
  const jawDepth = new Float32Array(width)
  const alpha = new Uint8Array(width * height)
  for (let column = 0; column < width; column++)
    jawDepth[column] = rise * feather(x + column, jawLeft, jawRight, 8)

  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const index = row * width + column
      const u = x + column
      const v = y + row
      const soft = feather(u, left, right, 8) * feather(v, top, bottom, 9)
      wingX[index] = (v - hingeY) * 0.095 * soft
      wingY[index] = -(u - hingeX) * 0.13 * soft
      alpha[index] = Math.round(255 * clamp(Math.min(column, row, width - 1 - column, height - 1 - row) / 3))
    }
  }

  return (wingBeat: number, jawClose: number) => {
    output.set(source)
    for (let row = 0; row < height; row++) {
      const worldY = y + row
      const jawRow = jawClose > 0 && worldY > upperLip && worldY < chin
      for (let column = 0; column < width; column++) {
        const index = row * width + column
        const base = index * 4
        output[base + 3] = alpha[index]
        const rise = jawRow ? jawClose * jawDepth[column] : 0
        const dx = wingBeat * wingX[index]
        let dy = wingBeat * wingY[index]
        if (rise) {
          const moved = lowerLip - rise
          // Compress the gape, then stretch the shadow below it. The upper
          // lip and neck stay fixed and the lower lip never crosses them.
          const sourceY = worldY <= moved
            ? upperLip + (worldY - upperLip) * (lowerLip - upperLip) / (moved - upperLip)
            : lowerLip + (worldY - moved) * (chin - lowerLip) / (chin - moved)
          dy += sourceY - worldY
        }
        if (!dx && !dy) continue
        const u = column + dx
        const v = row + dy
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

export function coverOrnament(
  cover: HTMLElement,
  layer: HTMLElement,
  image: HTMLImageElement,
  wide: MediaQueryList,
  reduced: MediaQueryList,
) {
  const canvas = document.createElement('canvas')
  canvas.className = 'corner-ornament'
  canvas.ariaHidden = 'true'
  canvas.hidden = true
  const context = canvas.getContext('2d')
  if (!context) return { refresh() {}, stop() {} }
  layer.append(canvas)
  let timer = 0
  let frame = 0
  let visible = false
  let draw: ReturnType<typeof painter> | undefined
  let source = ''
  let lastFrame = -Infinity
  const wing = { next: Infinity, start: -Infinity, duration: 1700 }
  const mouth = { next: Infinity, start: -Infinity, duration: 1450 }

  function awake() {
    return cover.isConnected && visible && !document.hidden &&
      !reduced.matches && !document.documentElement.classList.contains('still') &&
      cover.dataset.restingPlate !== 'day'
  }

  function park() {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    timer = frame = 0
    canvas.style.opacity = '0'
    delete canvas.dataset.gesture
    wing.next = mouth.next = Infinity
    wing.start = mouth.start = -Infinity
  }

  function animate(now: number) {
    frame = 0
    if (!awake() || !draw) return park()
    if (now >= wing.next) {
      wing.start = now
      wing.next = now + 13_000 + Math.random() * 9000
    }
    if (now >= mouth.next) {
      mouth.start = now
      mouth.next = now + 9300 + Math.random() * 7600
    }
    const w = clamp((now - wing.start) / wing.duration)
    const m = clamp((now - mouth.start) / mouth.duration)
    if (w === 1 && m === 1) {
      canvas.style.opacity = '0'
      delete canvas.dataset.gesture
      timer = window.setTimeout(startFrame, Math.max(0, Math.min(wing.next, mouth.next) - now))
      return
    }
    if (now - lastFrame >= 31) {
      lastFrame = now
      const wingBeat = Math.sin(Math.PI * w) ** 2 * (1 - 0.23 * Math.sin(2 * Math.PI * w))
      const jawClose = Math.min(ease(m / 0.38), ease((1 - m) / 0.42))
      draw(wingBeat, jawClose)
      canvas.style.opacity = '1'
      canvas.dataset.gesture = w < 1 ? m < 1 ? 'wing mouth' : 'wing' : 'mouth'
    }
    frame = requestAnimationFrame(animate)
  }

  function startFrame() {
    timer = 0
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
      const plate = ornaments[size]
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
    if (!awake()) return park()
    if (frame || timer) return
    const now = performance.now()
    wing.next = now + 5400 + Math.random() * 2500
    mouth.next = now + 3000 + Math.random() * 2000
    timer = window.setTimeout(startFrame, Math.min(wing.next, mouth.next) - now)
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    refresh()
  })
  observer.observe(canvas)
  const motion = new MutationObserver(refresh)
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
