import { atlasColumns, atlasRows, contactTurn, dieLayout, faceSize, sampleTurn } from './die-layout'
import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  InstancedMesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Matrix4,
  Quaternion,
  Vector3,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Die, Element, Side } from './types'
import { elements, flightDuration, boardLimit } from './types'
import { motionReduced } from './preferences'
import {
  castMotion,
  dissolveDuration,
  dissolvePose,
  flightPose,
  FlightClock,
  deliveries,
  type Flight,
} from './flight'

// Reference combat face pigments, before table lighting and the brass ridge.
const enamel: Record<Element, string> = {
  water: '#1e90ff',
  fire: '#f51636', // Ruby under warm table lighting, distinct from ochre Ground.
  grass: '#228b22',
  ground: '#8b4513',
  electric: '#ffff00',
  generic: '#ffffff',
}
const pips = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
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
    const light = element === 'electric' || element === 'generic'
    inset.addColorStop(0, light ? '#0e0a11' : '#ad8d58')
    inset.addColorStop(0.35, light ? '#21181a' : '#ffefd2')
    inset.addColorStop(1, light ? '#443131' : '#fffae4')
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
  // A phone die occupies about 100 physical pixels. Preserve supersampling
  // on the pips while keeping each mobile atlas at 56% of the desktop area.
  const tileSize = matchMedia('(pointer: coarse) and (max-width: 1024px)').matches ? 144 : faceSize
  canvas.width = tileSize * atlasColumns
  canvas.height = tileSize * atlasRows
  const context = canvas.getContext('2d')!
  context.scale(tileSize / faceSize, tileSize / faceSize)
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
  landing?: HTMLElement
  mesh: Mesh<RoundedBoxGeometry, MeshStandardMaterial>
  die: Die
  motion: ReturnType<typeof castMotion>
  born: number
  duration: number
  hit: number
  turn?: Quaternion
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
  baseX: number
  baseZ: number
  tilt: number
  shadowSize: number
}
const reflowMs = 200
const maxRenderScale = 2.125
const maxBufferPixels = 1_150_000
// One translucent instance per die in one draw. Orthographic projection
// lets us use the same physical coordinates as the tumbling mesh.
function contactShadows() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ink = canvas.getContext('2d')!
  const falloff = ink.createRadialGradient(48, 48, 0, 48, 48, 48)
  falloff.addColorStop(0, '#0f0705b8')
  falloff.addColorStop(0.38, '#0a04048c')
  falloff.addColorStop(0.69, '#09020235')
  falloff.addColorStop(1, '#00000000')
  ink.fillStyle = falloff
  ink.fillRect(0, 0, 96, 96)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const paint = new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  const mesh = new InstancedMesh(new PlaneGeometry(), paint, 2 * boardLimit + 1)
  mesh.count = 0
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  const matrix = new Matrix4()
  return {
    mesh,
    add(x: number, y: number, size: number, rise: number) {
      if (!size || mesh.count >= mesh.instanceMatrix.count) return
      matrix.makeScale(1.59 * size + rise * 0.49, 1.27 * size + rise * 0.35, 1)
      matrix.setPosition(x + 0.055 * size + 0.22 * rise, y - 0.17 * size - 0.27 * rise, -2)
      mesh.setMatrixAt(mesh.count++, matrix)
    },
    dispose() {
      mesh.dispose()
      mesh.geometry.dispose()
      paint.dispose()
      map.dispose()
      canvas.width = canvas.height = 1
    },
  }
}

function position(piece: Piece, now: number) {
  const stage = motionReduced() ? 1 : Math.min(1, Math.max(0, (now - piece.moved) / reflowMs))
  const rest = (1 - stage) ** 3
  return {
    x: piece.x + (piece.fromX - piece.x) * rest,
    y: piece.y + (piece.fromY - piece.y) * rest,
    moving: stage < 1,
  }
}
// Programs belong to the context. Transfer a single detached 1px surface
// from the prelude into the first table, without allocating a full buffer.
function createStage() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  let renderer: WebGLRenderer
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
    })
    if (!context) return undefined
    renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  } catch {
    return undefined
  }
  canvas.className = 'dice-surface'
  canvas.ariaHidden = 'true'
  const scene = new Scene()
  const shadows = contactShadows()
  scene.add(shadows.mesh)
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

  function release() {
    exitPrimer?.dispose()
    shadows.dispose()
    shape.dispose()
    for (const layout of layouts.values()) layout.dispose()
    for (const m of paints.values()) {
      const bitmap = m.map?.image
      m.map?.dispose()
      if (bitmap instanceof HTMLCanvasElement) bitmap.width = bitmap.height = 1
      m.dispose()
    }
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.width = canvas.height = 1
  }
  function prime() {
    const paint = material(elements[0])
    if (paint.map) renderer.initTexture(paint.map)
    if (shadows.mesh.material.map) renderer.initTexture(shadows.mesh.material.map)
    const primer = new Mesh(shape, paint)
    exitPrimer = fading(paint)
    const transparent = new Mesh(shape, exitPrimer)
    scene.add(primer, transparent)
    if (renderer.extensions.has('KHR_parallel_shader_compile'))
      void renderer.compileAsync(scene, camera).catch(() => {})
    else renderer.compile(scene, camera)
    scene.remove(primer, transparent)
  }
  return { canvas, renderer, scene, camera, sun, shadows, shape, layouts, material, fading, release, prime }
}
let waiting: ReturnType<typeof createStage>
let expiry: number | undefined
function takeStage() {
  window.clearTimeout(expiry)
  window.removeEventListener('pagehide', discardStage)
  const stage = waiting
  waiting = undefined
  return stage
}
function discardStage() {
  takeStage()?.release()
}

export function prepareDice() {
  if (waiting || document.hidden || !document.querySelector('.prelude')) return
  const stage = createStage()
  if (!stage) return
  try {
    stage.prime()
    waiting = stage
    expiry = window.setTimeout(discardStage, 90_000)
    window.addEventListener('pagehide', discardStage, { once: true })
  } catch {
    stage.release()
  }
}

export function mountDice(host: HTMLElement) {
  let stage = takeStage()
  if (stage?.renderer.getContext().isContextLost()) {
    stage.release()
    stage = undefined
  }
  const primed = !!stage
  stage ??= createStage()
  if (!stage)
    return {
      update(_dice: Die[], _side: Side, _flight?: Flight, _dissolve?: boolean) {},
      holdFlight(_held: boolean) {},
      destroy() {},
    }
  const { canvas, renderer, scene, camera, sun, shadows, shape, layouts, material, fading, release, prime } =
    stage
  const clock = new FlightClock()
  const sampler = deliveries()
  const rotation = new Quaternion()
  const axis = new Vector3()
  host.append(canvas)
  function geometry(die: Die) {
    const key = die.value || -die.rolled
    const existing = layouts.get(key)
    if (existing) return existing
    const layout = dieLayout(shape, die.value || die.rolled, die.value === 0)
    layouts.set(key, layout)
    return layout
  }
  // Carve the remaining enamels one by one while the clock counts down.
  let warming = 0
  let nextPaint = primed ? 1 : 0
  function warm() {
    if (contextLost || !host.isConnected || nextPaint >= elements.length) return
    if (nextPaint === 0) prime()
    else {
      const paint = material(elements[nextPaint])
      if (paint.map) renderer.initTexture(paint.map)
    }
    if (++nextPaint < elements.length) warming = window.setTimeout(warm, 180)
  }
  warming = window.setTimeout(warm, 340)
  let frame = 0,
    width = 0,
    height = 0
  let presented = false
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
    if (motionReduced() || e.pointerType === 'touch' || !pieces.size) return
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
    const reduced = motionReduced()
    shadows.mesh.count = 0
    for (const piece of pieces.values()) {
      const { mesh, size, local, die } = piece
      const point = position(piece, now)
      const { x, y } = point
      const airborne = die.id < 0
      const elapsed = (airborne ? clock.read(now) : now) - piece.born
      const t = reduced ? 1 : Math.max(0, Math.min(1, elapsed / piece.duration))
      const motion = piece.motion
      const path = flightPose(t, motion)
      // A three-phase contact begins at rest, peaks over the first 90 ms
      // and settles into its new pip value without a one-frame jump.
      const recoil = reduced ? 1 : Math.min(1, Math.max(0, (now - piece.hit) / 306))
      const kick =
        recoil < 0.3
          ? 0.5 - 0.5 * Math.cos((Math.PI * recoil) / 0.3)
          : 0.5 + 0.5 * Math.cos((Math.PI * (recoil - 0.3)) / 0.7)
      const h = size * (motion.lift * path.height + 0.16 * kick)
      const { spin } = motion
      const sense = local ? -1 : 1
      const arc = spin * size * path.across * motion.arc
      const origin = width * motion.origin
      const centreX = x + path.along * (origin - x) + arc
      // A newly restored die is already at rest. Only the Atelier throws
      // a group at once, from staggered origins near their own places.
      const distance = airborne ? height * motion.travel : size * motion.travel * 2
      const centreY = height - y + sense * path.along * distance
      const driftX = airborne ? centreX : x + arc * 0.35
      shadows.add(driftX, centreY, size, h)
      mesh.position.set(driftX, centreY + h * 0.49, size + h)
      mesh.rotation.set(
        0.195 + kick * 0.31 + path.rock,
        -0.21 + kick * 0.2 - spin * path.rock * 0.45,
        spin * (motion.lean + path.rock * 0.53),
      )
      // Spin about a single tilted axis. Interpolating three Euler angles
      // separately can reverse the apparent direction halfway through a roll.
      if (t < 1) {
        axis.set(sense, spin * motion.axisY, spin * motion.axisZ).normalize()
        const revolutions = motion.turns * (piece.duration < 600 ? 0.84 : 1.15)
        rotation.setFromAxisAngle(axis, path.rotation * Math.PI * 2 * revolutions)
        mesh.quaternion.premultiply(rotation)
      }
      if (piece.turn) {
        if (recoil < 1) mesh.quaternion.multiply(sampleTurn(rotation, piece.turn, recoil))
        else piece.turn = undefined
      }
      mesh.scale.setScalar(size * 0.84 + h * 0.115)
      // Orthographic world units are CSS pixels. Follow the projected centre
      // through recoil and row reflow, without measuring layout during paint.
      if (!airborne && piece.landing && size > 0) {
        const dx = mesh.position.x - piece.x
        const dy = height - mesh.position.y - piece.y
        const style = piece.landing.style
        if (Math.abs(dx) + Math.abs(dy) + h > 0.01) {
          style.setProperty('--die-light', `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px) scale(${(1 + h / size * .72).toFixed(3)})`)
        } else if (style.getPropertyValue('--die-light')) style.removeProperty('--die-light')
      }
      if ((t < 1 && (!airborne || !clock.held)) || recoil < 1 || point.moving) moving = true
    }
    for (const exit of exits) {
      const progress = Math.max(0, Math.min(1, (now - exit.started) / dissolveDuration))
      if (progress === 1 || reduced) {
        scene.remove(exit.mesh)
        exit.mesh.material.dispose()
        exits.delete(exit)
        continue
      }
      const { lift, opacity, glint } = dissolvePose(progress)
      exit.mesh.material.opacity = opacity
      exit.mesh.material.emissiveIntensity = 0.19 * glint
      exit.mesh.scale.setScalar(exit.size * (1 - 0.16 * lift))
      exit.mesh.position.y = exit.baseY + exit.size * 0.27 * lift
      exit.mesh.position.z = exit.baseZ + exit.size * 0.18 * lift
      exit.mesh.rotation.z = exit.tilt - 0.095 * lift
      shadows.add(exit.baseX, exit.baseY, exit.shadowSize * Math.sqrt(opacity), 0)
      moving = true
    }
    shadows.mesh.instanceMatrix.needsUpdate = true
    renderer.render(scene, camera)
    if (!presented && (pieces.size || !host.querySelector('.landing'))) {
      presented = true
      host.classList.add('webgl')
    }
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
      piece.landing = spot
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
    presented = false
    cancelAnimationFrame(frame)
    frame = 0
    host.classList.remove('webgl')
  }
  function restored() {
    contextLost = false
    window.clearTimeout(warming)
    warming = window.setTimeout(warm, 160)
    queueFit()
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  return {
    holdFlight(held: boolean) {
      if (clock.held === held) return
      clock.hold(held, performance.now())
      if (pieces.size) draw()
    },
    update(dice: Die[], local: Side, flight?: Flight, dissolve = false) {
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
          piece.born = now - piece.duration
          pieces.set(settled.id, piece)
          layoutChanged = true
          continue
        }
        if (dissolve && id > 0 && !contextLost && piece.mesh.scale.x > 0 && piece.size > 0) {
          // Only the retiring mesh owns this opacity. The other dice keep
          // their original enamel material and shared texture.
          piece.mesh.material = fading(piece.mesh.material)
          piece.mesh.material.emissive.set(0xffc674)
          piece.mesh.material.emissiveIntensity = 0
          exits.add({
            mesh: piece.mesh,
            started: now,
            size: piece.mesh.scale.x,
            baseY: piece.mesh.position.y,
            baseX: piece.mesh.position.x,
            baseZ: piece.mesh.position.z,
            tilt: piece.mesh.rotation.z,
            shadowSize: piece.size,
          })
        } else scene.remove(piece.mesh)
        pieces.delete(id)
        layoutChanged = true
      }
      for (const die of dice) {
        const old = pieces.get(die.id)
        if (old) {
          if (old.die.value !== die.value) {
            if (old.die.value && die.value && !motionReduced()) {
              old.turn = contactTurn(old.die.value, die.value)
            }
            old.mesh.geometry = geometry(die)
            old.hit = now
          }
          old.die = { ...die }
          continue
        }
        const mesh = new Mesh(geometry(die), material(die.element))
        scene.add(mesh)
        layoutChanged = true
        const duration = die.id < 0 && flight ? flightDuration(flight.duration) : 580
        const start =
          die.id < 0 && flight
            ? clock.read(now) + flight.remain - duration
            : host.classList.contains('zone')
              ? now - duration - 50
              : now + (die.slot % 5) * 32
        pieces.set(die.id, {
          mesh,
          die: { ...die },
          motion: castMotion(
            die.slot,
            die.rolled,
            die.side,
            flight?.round,
            (die.id < 0 ? flight?.delivery : undefined) ??
              (host.classList.contains('zone') ? 'tumble' : sampler()),
          ),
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
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      release()
      host.classList.remove('webgl')
      canvas.remove()
    },
  }
}
