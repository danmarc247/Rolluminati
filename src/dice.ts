import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Die, Element, Side } from './types'
import { elements } from './types'
import { prefs } from './preferences'

const enamel: Record<Element, string> = {
  water: '#134c80',
  fire: '#9e1d18',
  grass: '#12613e',
  ground: '#8f4917',
  electric: '#5a267f',
  generic: '#866236',
}
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const faceSize = 192
const atlasColumns = 4
const atlasRows = 2
function carveFace(p: CanvasRenderingContext2D, element: Element, value: number) {
  p.fillStyle = enamel[element]
  p.fillRect(0, 0, faceSize, faceSize)
  const shade = p.createRadialGradient(62, 44, 12, 95, 95, 136)
  shade.addColorStop(0, '#fffae627')
  shade.addColorStop(0.58, '#170c090d')
  shade.addColorStop(0.87, '#0c040674')
  shade.addColorStop(1, '#ffbd644a')
  p.fillStyle = shade
  p.fillRect(0, 0, faceSize, faceSize)
  // Brushed enamel and pits in the brass are seeded, independent of the roll.
  let grain = 439 + value * 23
  const patina = () => {
    grain = (grain * 16807) % 2147483647
    return grain / 2147483647
  }
  for (let n = 0; n < 570; n++) {
    p.fillStyle = n % 3 ? '#1e060818' : '#ffce821a'
    p.fillRect(patina() * 192, patina() * 192, 1 + patina() * 3, 0.8 + patina() * 2)
  }
  const ridge = p.createLinearGradient(2, 0, 151, 192)
  for (const [t, hue] of [
    '#76421c',
    '#ffebb1',
    '#be893f',
    '#c09c54',
    '#673919',
    '#e1b572',
    '#faf0c8',
    '#955b26',
  ].entries())
    ridge.addColorStop(t / 7, hue)
  for (const [inset, width] of [
    [12, 5],
    [20, 1.8],
  ]) {
    p.strokeStyle = ridge
    p.lineWidth = width
    p.beginPath()
    p.roundRect(inset, inset, 192 - 2 * inset, 192 - 2 * inset, 23)
    p.stroke()
  }
  p.fillStyle = ridge
  for (let j = 0; j < 4; j++) {
    p.save()
    p.translate(96, 96)
    p.rotate(Math.PI * 0.5 * j)
    p.beginPath()
    p.moveTo(-2, -83)
    p.bezierCurveTo(-68, -81, -77, -76, -83, -24)
    p.quadraticCurveTo(-90, -94, -2, -83)
    p.fill()
    p.restore()
  }
  for (const pip of pips[value]) {
    const x = 48 + 48 * (pip % 3),
      y = 48 + 48 * Math.floor(pip / 3)
    const inset = p.createLinearGradient(x, y - 15, x, y + 14)
    inset.addColorStop(0, '#ad8d58')
    inset.addColorStop(0.35, '#ffefd2')
    inset.addColorStop(1, '#fffae4')
    p.fillStyle = inset
    p.strokeStyle = '#211c15'
    p.lineWidth = 4.8
    p.beginPath()
    p.arc(x, y, value === 1 ? 25 : 17, 0, Math.PI * 2)
    p.fill()
    p.stroke()
    p.strokeStyle = ridge
    p.lineWidth = 2
    p.beginPath()
    p.arc(x, y, value === 1 ? 28 : 20, 0, Math.PI * 2)
    p.stroke()
  }
  if (value === 0) {
    p.lineWidth = 6
    p.beginPath()
    p.arc(96, 96, 39, 0, Math.PI * 2)
    p.stroke()
    p.beginPath()
    p.moveTo(64, 128)
    p.lineTo(128, 64)
    p.stroke()
  }
}

function carve(element: Element, anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = faceSize * atlasColumns
  canvas.height = faceSize * atlasRows
  const context = canvas.getContext('2d')!
  for (let value = 0; value < pips.length; value++) {
    context.save()
    context.translate((value % atlasColumns) * faceSize, Math.floor(value / atlasColumns) * faceSize)
    carveFace(context, element, value)
    context.restore()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = anisotropy
  return new MeshStandardMaterial({ map, roughness: 0.37, metalness: 0.19 })
}

type Piece = {
  mesh: Mesh<RoundedBoxGeometry, MeshStandardMaterial>
  die: Die
  born: number
  duration: number
  hit: number
  size: number
  local: boolean
  x: number
  y: number
  fromX: number
  fromY: number
  moved: number
}
type Exit = {
  mesh: Piece['mesh']
  started: number
  size: number
  baseY: number
}
const reflowMs = 200
const dissolveMs = 190
const maxRenderScale = 2.125
const maxBufferPixels = 1_150_000
function position(piece: Piece, now: number) {
  const stage = prefs.reduce ? 1 : Math.min(1, Math.max(0, (now - piece.moved) / reflowMs))
  const rest = (1 - stage) ** 3
  return {
    x: piece.x + (piece.fromX - piece.x) * rest,
    y: piece.y + (piece.fromY - piece.y) * rest,
    moving: stage < 1,
  }
}
export function mountDice(host: HTMLElement) {
  const canvas = document.createElement('canvas')
  const fallback = {
    update(_dice: Die[], _side: Side, _flight?: { duration: number; remain: number }, _dissolve?: boolean) {},
    destroy() {},
  }
  let renderer: WebGLRenderer
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    })
    if (!context) return fallback
    renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  } catch {
    return fallback
  }
  canvas.className = 'dice-surface'
  canvas.ariaHidden = 'true'
  host.append(canvas)
  host.classList.add('webgl')
  const scene = new Scene()
  const camera = new OrthographicCamera(0, 1, 1, 0, 1, 2000)
  camera.position.z = 1000
  const sun = new DirectionalLight(0xfff0dc, 2.1)
  sun.position.set(-2, 4, 6)
  const rim = new DirectionalLight(0xd0eaff, 1.3)
  rim.position.set(1, -2, -1)
  scene.add(sun, rim, new HemisphereLight(0xfff9eb, 0xe3ccbe, 1.75))
  const shape = new RoundedBoxGeometry(1, 1, 1, 2, 0.134)
  const paints = new Map<Element, MeshStandardMaterial>()
  const layouts = new Map<number, RoundedBoxGeometry>()
  let exitPrimer: MeshStandardMaterial | undefined
  const anisotropy = Math.max(1, Math.min(2, renderer.capabilities.getMaxAnisotropy()))
  function material(element: Element) {
    let paint = paints.get(element)
    if (!paint) {
      paint = carve(element, anisotropy)
      paints.set(element, paint)
    }
    return paint
  }
  function fading(paint: MeshStandardMaterial) {
    const copy = paint.clone()
    copy.transparent = true
    copy.depthWrite = false
    return copy
  }
  function geometry(die: Die) {
    const key = die.value || -die.rolled
    const existing = layouts.get(key)
    if (existing) return existing
    const front = die.value || die.rolled
    const side = front === 1 || front === 6 ? 2 : 1
    const top = front === 3 || front === 4 ? 2 : 3
    const faces = [side, 7 - side, top, 7 - top, die.value, 7 - front]
    // Every die uses one atlas material, so all six sides render in one draw.
    const layout = shape.clone()
    const uv = layout.getAttribute('uv')
    const inset = 0.5 / faceSize
    for (const [index, group] of layout.groups.entries()) {
      const tile = faces[index]
      const column = tile % atlasColumns
      const row = atlasRows - 1 - Math.floor(tile / atlasColumns)
      for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
        const x = inset + uv.getX(vertex) * (1 - 2 * inset)
        const y = inset + uv.getY(vertex) * (1 - 2 * inset)
        uv.setXY(vertex, (column + x) / atlasColumns, (row + y) / atlasRows)
      }
    }
    layout.clearGroups()
    layouts.set(key, layout)
    return layout
  }
  // Carve one enamel at a time during the entrance countdown. Compact
  // devices can still draw the current element on demand if input wins.
  let warming = 0
  let nextPaint = 0
  function warm() {
    if (contextLost || !host.isConnected) return
    const paint = material(elements[nextPaint++])
    if (paint.map) renderer.initTexture(paint.map)
    if (nextPaint === 1) {
      const primer = new Mesh(shape, paint)
      exitPrimer = fading(paint)
      const transparent = new Mesh(shape, exitPrimer)
      scene.add(primer, transparent)
      if (renderer.extensions.has('KHR_parallel_shader_compile'))
        void renderer.compileAsync(scene, camera).catch(() => {})
      else renderer.compile(scene, camera)
      scene.remove(primer, transparent)
    }
    if (nextPaint < elements.length) warming = window.setTimeout(warm, 180)
  }
  warming = window.setTimeout(warm, 340)
  let frame = 0,
    width = 0,
    height = 0
  let contextLost = false
  let needsFit = false
  const pieces = new Map<number, Piece>()
  const exits = new Set<Exit>()
  let targetX = 0,
    targetY = 0,
    lightX = 0,
    lightY = 0
  let lastFrame = 0
  let pointer: { x: number; y: number } | undefined
  let originX = 0,
    originY = 0
  function moveLight(e: PointerEvent) {
    if (prefs.reduce || e.pointerType === 'touch' || !pieces.size) return
    // Pointer devices can sample faster than the display. Coalesce to
    // the most recent event and use the same bounds as the dice layout.
    pointer = { x: e.clientX, y: e.clientY }
    draw()
  }
  function releaseLight() {
    pointer = undefined
    targetX = targetY = 0
    draw()
  }
  host.addEventListener('pointermove', moveLight, { passive: true })
  host.addEventListener('pointerleave', releaseLight)
  function paint(now: number) {
    frame = 0
    if (contextLost) return
    if (needsFit) {
      needsFit = false
      fit(now)
    }
    if (pointer && width && height) {
      targetX = (pointer.x - originX) / width - 0.5
      targetY = 0.5 - (pointer.y - originY) / height
      pointer = undefined
    }
    const dt = now - lastFrame
    const response = 1 - Math.exp(-(dt > 0 && dt < 100 ? dt : 1000 / 60) / 126)
    lastFrame = now
    let moving = Math.abs(targetX - lightX) + Math.abs(targetY - lightY) > 0.007
    lightX += (targetX - lightX) * response
    lightY += (targetY - lightY) * response
    sun.position.set(-2 + lightX * 8, 4 + lightY * 8, 6)
    for (const piece of pieces.values()) {
      const { mesh, size, local, die } = piece
      const point = position(piece, now)
      const { x, y } = point
      const t = prefs.reduce ? 1 : Math.max(0, Math.min(1, (now - piece.born) / piece.duration))
      // Each impact dissipates energy. The second and third flights are
      // shorter in proportion to impact velocity. Vertical motion is ballistic.
      const path = (1 - t) ** 2.1
      const leg = t < 0.575 ? t / 0.575 : t < 0.861 ? (t - 0.575) / 0.286 : (t - 0.861) / 0.139
      const bounce = 4 * leg * (1 - leg) * (t < 0.575 ? 1 : t < 0.861 ? 0.247 : 0.058)
      // A three-phase contact begins at rest, peaks over the first 90 ms
      // and settles into its new pip value without a one-frame jump.
      const recoil = prefs.reduce ? 1 : Math.min(1, Math.max(0, (now - piece.hit) / 306))
      const kick =
        recoil < 0.3
          ? 0.5 - 0.5 * Math.cos((Math.PI * recoil) / 0.3)
          : 0.5 + 0.5 * Math.cos((Math.PI * (recoil - 0.3)) / 0.7)
      const h = size * (0.87 * bounce + 0.22 * kick)
      const seed = die.slot * 17 + die.rolled * 7 + (local ? 0 : 19)
      const spin = seed % 2 === 0 ? 1 : -1
      const sense = local ? -1 : 1
      const arc = spin * size * Math.sin(Math.PI * t) * (0.44 + 0.15 * (seed % 4))
      const origin = width * (0.32 + 0.36 * ((seed % 11) / 10))
      const rock = Math.sin(16 * Math.PI * t) * t * path
      const twist = 0.94 + (seed % 7) * 0.047
      mesh.position.set(
        x + path * (origin - x) + arc,
        height - y + sense * path * height * 0.34 + h * 0.45,
        size + h,
      )
      mesh.rotation.set(
        0.195 + sense * path * 8.6 * twist + kick * 0.43 + rock,
        -0.21 + spin * path * 5.1 + kick * 0.32,
        spin * (0.045 + (seed % 5) * 0.032 + path * 3.1 * twist + rock * 0.43),
      )
      mesh.scale.setScalar(size * 0.84 + h * 0.21)
      if (t < 1 || recoil < 1 || point.moving) moving = true
    }
    for (const exit of exits) {
      const progress = Math.max(0, Math.min(1, (now - exit.started) / dissolveMs))
      if (progress === 1) {
        scene.remove(exit.mesh)
        exit.mesh.material.dispose()
        exits.delete(exit)
        continue
      }
      const tail = (1 - progress) ** 2
      exit.mesh.material.opacity = tail ** 0.78
      exit.mesh.scale.setScalar(exit.size * (0.86 + 0.14 * tail))
      exit.mesh.position.y = exit.baseY - exit.size * 0.05 * (1 - tail)
      moving = true
    }
    renderer.render(scene, camera)
    if (moving) frame = requestAnimationFrame(paint)
  }
  function fit(now: number) {
    const area = host.getBoundingClientRect()
    if (!area.width || !area.height) return
    originX = area.left
    originY = area.top
    if (width !== area.width || height !== area.height) {
      width = area.width
      height = area.height
      camera.right = width
      camera.top = height
      camera.updateProjectionMatrix()
    }
    const scale = Math.min(
      Math.max(1.5, devicePixelRatio),
      maxRenderScale,
      Math.sqrt(maxBufferPixels / (width * height)),
    )
    const pixelsWide = Math.max(1, Math.floor(width * scale))
    const pixelsHigh = Math.max(1, Math.floor(height * scale))
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      // The DOM sets the CSS size. Passing integer physical pixels keeps
      // Three's rounded viewport identical to the actual drawing buffer.
      renderer.setDrawingBufferSize(pixelsWide, pixelsHigh, 1)
    }
    for (const spot of host.querySelectorAll<HTMLElement>('.landing')) {
      const piece = pieces.get(Number(spot.dataset.id))
      if (!piece) continue
      const b = spot.getBoundingClientRect()
      const x = b.left - area.left + b.width / 2
      const y = b.top - area.top + b.height / 2
      if (Math.abs(x - piece.x) > 0.5 || Math.abs(y - piece.y) > 0.5) {
        const previous = piece.size ? position(piece, now) : { x, y }
        piece.fromX = previous.x
        piece.fromY = previous.y
        piece.x = x
        piece.y = y
        piece.moved = now
      }
      piece.size = Math.min(b.width, b.height)
    }
  }
  function draw() {
    if (!frame && !contextLost) frame = requestAnimationFrame(paint)
  }
  function queueFit() {
    needsFit = true
    draw()
  }
  const observer = new ResizeObserver(queueFit)
  observer.observe(host)
  window.addEventListener('resize', queueFit)
  function lost(event: Event) {
    event.preventDefault()
    contextLost = true
    cancelAnimationFrame(frame)
    frame = 0
    host.classList.remove('webgl')
  }
  function restored() {
    contextLost = false
    host.classList.add('webgl')
    queueFit()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  return {
    update(dice: Die[], local: Side, flight?: { duration: number; remain: number }, dissolve = false) {
      const now = performance.now()
      const ids = new Set(dice.map((die) => die.id))
      let layoutChanged = false
      for (const [id, piece] of pieces) {
        if (ids.has(id)) continue
        const settled =
          id < 0
            ? dice.find((d) => d.side === piece.die.side && d.slot === piece.die.slot && d.id > 0)
            : undefined
        if (settled) {
          pieces.delete(id)
          pieces.set(settled.id, piece)
          layoutChanged = true
          continue
        }
        if (dissolve && id > 0 && !contextLost && piece.mesh.scale.x > 0 && piece.size > 0) {
          // Only the retiring mesh owns this opacity. The other dice keep
          // their original enamel material and shared texture.
          piece.mesh.material = fading(piece.mesh.material)
          exits.add({
            mesh: piece.mesh,
            started: now,
            size: piece.mesh.scale.x,
            baseY: piece.mesh.position.y,
          })
        } else scene.remove(piece.mesh)
        pieces.delete(id)
        layoutChanged = true
      }
      for (const die of dice) {
        const old = pieces.get(die.id)
        if (old) {
          if (old.die.value !== die.value) {
            old.mesh.geometry = geometry(die)
            old.hit = now
          }
          old.die = { ...die }
          continue
        }
        const mesh = new Mesh(geometry(die), material(die.element))
        scene.add(mesh)
        layoutChanged = true
        const duration = die.id < 0 && flight ? (flight.duration === 650 ? 500 : 800) : 460
        const start = die.id < 0 && flight ? now + flight.remain - duration : now
        pieces.set(die.id, {
          mesh,
          die: { ...die },
          local: die.side === local,
          born: start,
          duration,
          hit: -500,
          x: 0,
          y: 0,
          fromX: 0,
          fromY: 0,
          moved: -reflowMs,
          size: 0,
        })
      }
      if (layoutChanged) queueFit()
      else draw()
    },
    destroy() {
      window.clearTimeout(warming)
      cancelAnimationFrame(frame)
      observer.disconnect()
      host.removeEventListener('pointermove', moveLight)
      host.removeEventListener('pointerleave', releaseLight)
      window.removeEventListener('resize', queueFit)
      for (const exit of exits) exit.mesh.material.dispose()
      exits.clear()
      exitPrimer?.dispose()
      shape.dispose()
      for (const layout of layouts.values()) layout.dispose()
      for (const m of paints.values()) {
        m.map?.dispose()
        m.dispose()
      }
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      renderer.dispose()
      renderer.forceContextLoss()
      host.classList.remove('webgl')
      canvas.remove()
    },
  }
}
