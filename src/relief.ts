import './relief.css'
import { publicAsset } from './public-assets'

type Crop = { url: string; x: number; y: number; width: number; height: number }
type Surface = { host: HTMLElement; crop: Crop; inset: [number, number, number, number]; flip: boolean }
type ReliefMap = {
  width: number
  height: number
  nx: Float32Array
  ny: Float32Array
  nz: Float32Array
  lift: Float32Array
  mask: Uint8ClampedArray
}

const atlasDimensions = { width: 1024, height: 1536 }
const images = new Map<string, Promise<HTMLImageElement>>()
const maps = new Map<string, ReliefMap>()
let probe: HTMLCanvasElement | undefined

function getImage(url: string): Promise<HTMLImageElement> {
  const cached = images.get(url)
  if (cached) return cached
  const image = new Image()
  image.src = url
  const loading = image.decode().then(() => image)
  images.set(url, loading)
  return loading
}

function atlasCrop(style: CSSStyleDeclaration): Crop | undefined {
  const found = /^url\(["']?(.*?)["']?\)$/.exec(style.backgroundImage)
  if (!found) return
  const url = new URL(found[1], location.href)
  const atlasDirectory = new URL(publicAsset('art/'), location.href)
  if (url.origin !== location.origin || url.origin !== atlasDirectory.origin) return
  if (!url.pathname.startsWith(atlasDirectory.pathname)) return
  const atlas = url.pathname.slice(atlasDirectory.pathname.length)
  if (!/^(enamel|inlay|gauge)\.webp$/.test(atlas)) return

  const read = (...names: string[]) => names.map((name) => Number.parseFloat(style.getPropertyValue(name)))
  let [x, y, width, height] = atlas === 'enamel.webp'
    ? read('--x', '--y', '--w', '--h')
    : atlas === 'inlay.webp'
      ? read('--ix', '--iy', '--iw', '--ih')
      : read('--gx1', '--gy1', '--gw', '--gh')
  if (![x, y, width, height].every(Number.isFinite)) {
    const pct = (value: string) =>
      value
        .trim()
        .split(/\s+/)
        .map((part) => (/^-?\d+(?:\.\d+)?%$/.test(part) ? Number.parseFloat(part) / 100 : NaN))
    const [sx, sy] = pct(style.backgroundSize)
    const [px, py] = pct(style.backgroundPosition)
    width = atlasDimensions.width / sx
    height = atlasDimensions.height / sy
    x = px * (atlasDimensions.width - width)
    y = py * (atlasDimensions.height - height)
  }
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return
  return { url: url.href, x, y, width, height }
}

function layer(host: HTMLElement, pseudo?: '::before' | '::after'): Surface | undefined {
  const style = getComputedStyle(host, pseudo)
  if (pseudo && (style.content === 'none' || style.position !== 'absolute')) return
  const crop = atlasCrop(style)
  if (!crop) return
  const length = (value: string, size: number) =>
    value.endsWith('%')
      ? (Number.parseFloat(value) * size) / 100
      : value.endsWith('px')
        ? Number.parseFloat(value)
        : 0
  if (!pseudo) return { host, crop, inset: [0, 0, 0, 0], flip: false }
  const width = host.clientWidth
  const height = host.clientHeight
  const inset: Surface['inset'] = [
    length(style.top, height),
    length(style.right, width),
    length(style.bottom, height),
    length(style.left, width),
  ]
  if (style.width.endsWith('px')) {
    if (style.right === 'auto') inset[1] = width - inset[3] - length(style.width, width)
    if (style.left === 'auto') inset[3] = width - inset[1] - length(style.width, width)
  }
  if (style.height.endsWith('px')) {
    if (style.bottom === 'auto') inset[2] = height - inset[0] - length(style.height, height)
    if (style.top === 'auto') inset[0] = height - inset[2] - length(style.height, height)
  }
  const flip = /^matrix\(-/.test(style.transform)
  return { host, crop, inset, flip }
}

function selectSurface(control: HTMLElement, hit?: Element): Surface | undefined {
  const tile =
    hit?.closest<HTMLElement>('.tile,.token') ??
    (control.matches('.slot,.palette button,.edit-grid button,[data-use]')
      ? control.querySelector<HTMLElement>('.tile,.token')
      : null)
  if (tile && control.contains(tile)) {
    const enamel = layer(tile)
    if (enamel) return enamel
  }
  if (control.matches('.switch')) {
    const track = control.querySelector<HTMLElement>('i')
    if (track)
      return (
        (control.getAttribute('aria-checked') === 'true' ? layer(track, '::before') : undefined) ??
        layer(track)
      )
  }
  const dayToggle = control.matches(':is(#eclipse,#light,#cast-sky)[aria-label="Switch to night"]')
  return layer(control, dayToggle ? '::after' : '::before') ?? layer(control) ?? layer(control, '::after')
}

function buildMap(surface: Surface, image: HTMLImageElement): ReliefMap | undefined {
  const { crop, flip } = surface
  const scale = Math.min(72 / crop.width, 48 / crop.height)
  const width = Math.max(12, Math.round(crop.width * scale))
  const height = Math.max(12, Math.round(crop.height * scale))
  probe ??= document.createElement('canvas')
  if (probe.width !== width) probe.width = width
  if (probe.height !== height) probe.height = height
  const context = probe.getContext('2d', { willReadFrequently: true })
  if (!context) return
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  if (flip) context.setTransform(-1, 0, 0, 1, width, 0)
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
  const pixels = context.getImageData(0, 0, width, height).data
  const size = width * height
  const heightMap = new Float32Array(size)
  const mask = new Uint8ClampedArray(size)
  for (let i = 0; i < size; i++) {
    const offset = i * 4
    const alpha = pixels[offset + 3]
    mask[i] = alpha < 12 ? 0 : alpha
    heightMap[i] =
      ((pixels[offset] * 0.46 + pixels[offset + 1] * 0.42 + pixels[offset + 2] * 0.12) / 255) * (alpha / 255)
  }
  const nx = new Float32Array(size)
  const ny = new Float32Array(size)
  const nz = new Float32Array(size)
  const lift = new Float32Array(size)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (!mask[i]) continue
      const dx = heightMap[y * width + Math.min(width - 1, x + 1)] - heightMap[y * width + Math.max(0, x - 1)]
      const dy = heightMap[Math.min(height - 1, y + 1) * width + x] - heightMap[Math.max(0, y - 1) * width + x]
      const normalX = dx * 2.7
      const normalY = dy * 2.7
      const inverse = 1 / Math.hypot(1, normalX, normalY)
      nx[i] = normalX * inverse
      ny[i] = normalY * inverse
      nz[i] = inverse
      const brightness = heightMap[i]
      const warm = Math.max(0, (pixels[i * 4] - pixels[i * 4 + 2]) / 255)
      lift[i] = Math.min(1, (Math.abs(dx) + Math.abs(dy)) * 2.7 + brightness * 0.22 + warm * 0.38)
    }
  return { width, height, nx, ny, nz, lift, mask }
}

class SpecularRelief {
  private canvas?: HTMLCanvasElement
  private context?: CanvasRenderingContext2D
  private control?: HTMLElement
  private state: string | null = null
  private geometry?: DOMRect
  private surface?: Surface
  private normals?: ReliefMap
  private pixels?: ImageData
  private frame = 0
  private building?: number
  private readonly idleBuild = typeof window.requestIdleCallback === 'function'
  private version = 0
  private x = 0.47
  private y = 0.37

  show(control: HTMLElement, event: PointerEvent | FocusEvent): void {
    // Theme levers may keep the same DOM node while replacing its visible atlas cut.
    const state = control.matches(':is(#eclipse,#light,#cast-sky),.switch')
      ? control.getAttribute(control.matches('.switch') ? 'aria-checked' : 'aria-label')
      : null
    if (control !== this.control || state !== this.state) {
      this.clear()
      this.control = control
      this.state = state
      this.surface = selectSurface(control, event.target instanceof Element ? event.target : undefined)
      if (!this.surface) return
      this.geometry = this.surface.host.getBoundingClientRect()
      this.prepare(this.surface, control)
    }

    if (event instanceof PointerEvent && this.geometry && this.surface) {
      const box = this.geometry
      const [top, right, bottom, left] = this.surface.inset
      const x = (event.clientX - box.x - left) / Math.max(1, box.width - left - right)
      const y = (event.clientY - box.y - top) / Math.max(1, box.height - top - bottom)
      const nextX = Math.min(1.05, Math.max(-0.05, x))
      const nextY = Math.min(1.05, Math.max(-0.05, y))
      if (Math.abs(this.x - nextX) + Math.abs(this.y - nextY) < 0.004) return
      this.x = nextX
      this.y = nextY
    } else {
      this.x = 0.48
      this.y = 0.32
    }
    this.schedule()
  }

  private prepare(surface: Surface, control: HTMLElement) {
    const { crop, flip, host } = surface
    const key = [crop.url, crop.x, crop.y, crop.width, crop.height, flip].join(':')
    const cached = maps.get(key)
    if (cached) {
      this.attach(surface, cached)
      return
    }
    const version = this.version
    const current = () => version === this.version && control.isConnected && host.isConnected
    void getImage(crop.url).then(image => {
      if (!current()) return
      const build = () => {
        this.building = undefined
        if (!current()) return
        try {
          const warmed = maps.get(key)
          const normals = warmed ?? buildMap(surface, image)
          if (!normals) return
          if (!warmed) {
            if (maps.size >= 24) maps.delete(maps.keys().next().value!)
            maps.set(key, normals)
          }
          this.attach(surface, normals)
        } catch {
          /* The CSS reflection remains available without the atlas. */
        }
      }
      // The CSS sheen already gives feedback. Decode and build a map only
      // when the pointer or focus still belongs to this control.
      this.building = this.idleBuild
        ? window.requestIdleCallback(build, { timeout: 140 })
        : window.setTimeout(build, 24)
    }).catch(() => {
      /* The CSS reflection remains available without the atlas. */
    })
  }

  private attach(surface: Surface, normals: ReliefMap) {
    this.canvas ??= document.createElement('canvas')
    this.canvas.className = 'specular-relief'
    this.canvas.ariaHidden = 'true'
    this.canvas.width = normals.width
    this.canvas.height = normals.height
    const context = this.canvas.getContext('2d')
    if (!context) return
    const [top, right, bottom, left] = surface.inset
    this.canvas.style.inset = `${top}px ${right}px ${bottom}px ${left}px`
    this.canvas.style.width = `calc(100% - ${left + right}px)`
    this.canvas.style.height = `calc(100% - ${top + bottom}px)`
    this.context = context
    this.normals = normals
    this.pixels = context.createImageData(normals.width, normals.height)
    surface.host.append(this.canvas)
    this.schedule()
  }

  clear(): void {
    this.version++
    if (this.building !== undefined) {
      if (this.idleBuild) window.cancelIdleCallback(this.building)
      else window.clearTimeout(this.building)
      this.building = undefined
    }
    this.control = this.surface = this.geometry = this.normals = this.pixels = undefined
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.canvas?.classList.remove('lit')
  }

  private schedule(): void {
    if (!this.normals || this.frame) return
    this.frame = requestAnimationFrame(() => this.draw())
  }

  private draw(): void {
    this.frame = 0
    if (!this.control?.isConnected || !this.normals || !this.pixels || !this.context || !this.canvas) return
    const { width, height, nx, ny, nz, lift, mask } = this.normals
    const { data } = this.pixels
    for (let row = 0; row < height; row++)
      for (let col = 0; col < width; col++) {
        const index = row * width + col
        if (!mask[index]) continue
        const dx = (this.x - (col + 0.5) / width) * 1.65
        const dy = (this.y - (row + 0.5) / height) * 1.65
        const distance = dx * dx + dy * dy
        const directional = Math.max(
          0,
          (nz[index] + nx[index] * dx + ny[index] * dy) / Math.sqrt(1 + distance),
        )
        const sheen = directional ** 7 * Math.max(0, 1 - distance * 0.66)
        const peak = directional ** 20 * lift[index]
        const at = index * 4
        data[at] = 255
        data[at + 1] = 220 + 20 * peak
        data[at + 2] = 141 + 63 * peak
        data[at + 3] = mask[index] * Math.min(0.62, sheen * (0.05 + lift[index] * 0.43) + peak * 0.12)
      }
    this.context.putImageData(this.pixels, 0, 0)
    if (!this.canvas.classList.contains('lit')) this.canvas.classList.add('lit')
  }
}

export const relief = new SpecularRelief()
