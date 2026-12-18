import { PaintClock } from './paint-clock'

/** Procedural highlights in the painted cover's coordinate space. */
const width = 390
const height = 844
const tau = 2 * Math.PI
type Point = readonly [number, number]
type Trail = { x: number; y: number; start: number; direction: number; grain: number }
type Ink = CanvasRenderingContext2D

const stars: Point[] = [
  [88, 156],
  [118, 166],
  [157, 184],
  [199, 139],
  [226, 146],
  [246, 139],
  [247, 200],
  [189, 288],
  [162, 256],
  [151, 298],
]
const wideStars: Point[] = [
  [64.3, 62],
  [83.7, 57],
  [96.4, 33],
  [116.2, 39],
  [131.1, 76],
  [146.6, 34],
  [147.3, 54],
  [122.6, 105],
  [67, 173],
  [99.2, 251],
  [85.6, 283],
]
const glass: Point[] = [
  [18, 98],
  [91, 149],
  [134, 168],
  [211, 151],
  [278, 156],
  [334, 172],
  [364, 230],
  [29, 349],
  [284, 396],
  [91, 490],
  [356, 490],
]
const nightDice: Point[] = [
  [146, 424],
  [196, 440],
  [237, 425],
  [215, 308],
]
const dayDice: Point[] = [
  [140, 448],
  [183, 471],
  [228, 444],
]
const wideDice: Point[] = [
  [90, 684],
  [113, 726],
  [140, 675],
]

function gleam(ctx: Ink, x: number, y: number, radius: number, alpha: number, color: string) {
  if (alpha < 0.008) return
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius)
  halo.addColorStop(0, color)
  halo.addColorStop(1, 'transparent')
  ctx.globalAlpha = alpha
  ctx.fillStyle = halo
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  ctx.globalAlpha = 1
}

function spark(ctx: Ink, x: number, y: number, arms: number, strength: number, rgb: string) {
  if (strength < 0.014) return
  gleam(ctx, x, y, arms * 1.7, strength * 0.7, `rgb(${rgb})`)
  ctx.fillStyle = `rgba(${rgb}, ${strength})`
  ctx.beginPath()
  ctx.moveTo(x, y - arms)
  ctx.quadraticCurveTo(x + 0.35, y - 0.42, x + arms * 0.73, y)
  ctx.quadraticCurveTo(x + 0.4, y + 0.24, x, y + arms)
  ctx.quadraticCurveTo(x - 0.32, y + 0.27, x - arms * 0.73, y)
  ctx.quadraticCurveTo(x - 0.3, y - 0.24, x, y - arms)
  ctx.fill()
}

function twinkles(ctx: Ink, points: Point[], t: number, fade: number, rgb: string, dazzle = false) {
  points.forEach(([x, y], i) => {
    const blink = Math.max(0, Math.sin(t * (1.05 + (i % 4) * 0.12) + i * 2.37)) ** (dazzle ? 17 : 10)
    spark(ctx, x, y, dazzle ? 3.25 : 2.45, blink * fade, rgb)
  })
}

function smoke(ctx: Ink, x: number, y: number, t: number, fade: number, wide: boolean) {
  const scale = wide ? 0.77 : 1
  const stem = ctx.createLinearGradient(0, y, 0, y - 120 * scale)
  stem.addColorStop(0, 'transparent')
  stem.addColorStop(0.12, `rgba(238, 195, 141, ${fade * 0.13})`)
  stem.addColorStop(0.42, `rgba(198, 180, 161, ${fade * 0.17})`)
  stem.addColorStop(1, 'transparent')
  ctx.strokeStyle = stem
  // Continuous wisps separate and bend farther as the smoke cools.
  for (let strand = 0; strand < 4; strand++) {
    const drift = strand * 1.58
    const excess = Math.sin(t * 0.53 + drift) * 4
    ctx.lineWidth = (strand ? 1.3 : 2.3) * scale
    ctx.beginPath()
    for (let step = 0; step <= 29; step++) {
      const travel = step / 29
      const lift = travel * 116 * scale
      const curl = Math.sin(travel * 11.6 - t * 1.15 + drift)
      const eddy = Math.sin(travel * 24 - t * 1.72 + drift * 0.55)
      const xx =
        x + travel * (excess + 6) * scale + (curl * 18 + eddy * 6 + strand * 2) * travel ** 1.3 * scale
      if (step === 0) ctx.moveTo(xx, y)
      else ctx.lineTo(xx, y - lift)
    }
    ctx.stroke()
  }
}

function vessel(ctx: Ink, x: number, y: number, t: number, fade: number, wide: boolean) {
  const span = wide ? 17 : 26
  const depth = wide ? 21 : 18
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(x, y + 3, span, depth, 0, 0, tau)
  ctx.clip()
  const surface = ctx.createLinearGradient(x - span, 0, x + span, 0)
  surface.addColorStop(0, 'transparent')
  surface.addColorStop(0.29, `rgba(255, 164, 77, ${fade * 0.14})`)
  surface.addColorStop(0.55, `rgba(255, 209, 147, ${fade * 0.34})`)
  surface.addColorStop(0.88, `rgba(227, 120, 45, ${fade * 0.14})`)
  surface.addColorStop(1, 'transparent')
  ctx.strokeStyle = surface
  ctx.lineWidth = 1.05
  ctx.beginPath()
  ctx.moveTo(x - span, y)
  ctx.bezierCurveTo(x - 9, y + 2.8 + Math.sin(t * 2.1), x + 7, y - 2.5, x + span, y + Math.sin(t * 1.5))
  ctx.stroke()
  for (let i = 0; i < 6; i++) {
    const rise = (t / (2.9 + i * 0.29) + i * 0.473) % 1
    const bx = x + Math.sin(i * 3.31) * span * 0.68 + Math.sin(rise * 10 + i) * 1.25
    const by = y + 3 + (1 - rise) * (depth - 2)
    ctx.strokeStyle = `rgba(255, 177, 115, ${Math.sin(rise * Math.PI) * fade * 0.33})`
    ctx.lineWidth = 0.55
    ctx.beginPath()
    ctx.arc(bx, by, 0.56 + (i % 3) * 0.28 + rise * 0.28, 0, tau)
    ctx.stroke()
  }
  ctx.restore()
}

/** The two illustrations have different eclipse shapes in screen space.
 * Work on a unit disc so the entire corona follows the printed limb. */
// Only the tips bend. Keep each root and the stream beneath it fixed
// in the rotating corona's coordinates.
const filaments = Array.from({ length: 24 }, (_, i) => {
  const root = (i * tau) / 24 + Math.sin(i * 3.13) * 0.046
  return { root, c: Math.cos(root), s: Math.sin(root), stream: Math.max(0, Math.cos(root * 2 - 0.64)) }
})

function eclipse(ctx: Ink, t: number, fade: number, phone: boolean) {
  const [x, y, rx, ry] = phone ? [191.6, 218.3, 20.8, 20.85] : [104.55, 169.5, 12.9, 44]
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  ctx.globalCompositeOperation = 'screen'

  // The moon stays still. A warm pulse at the limb reaches the tips of the
  // filaments a little later. Keep the centre perfectly transparent.
  const phase = (tau * t) / 6.8 + 0.16 * Math.sin(t * 0.33)
  const light = (1 - Math.cos(phase)) / 2
  const bloom = (1 - Math.cos(phase - 0.43)) / 2
  const radius = 1.8 + 0.54 * bloom
  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, radius)
  halo.addColorStop(0, 'transparent')
  halo.addColorStop(0.038, `rgba(255, 202, 114, ${fade * (0.16 + light * 0.53)})`)
  halo.addColorStop(0.23, `rgba(241, 130, 48, ${fade * (0.06 + bloom * 0.225)})`)
  halo.addColorStop(1, 'transparent')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, tau)
  ctx.arc(0, 0, 1, 0, tau, true)
  ctx.fill()

  // A slow asymmetric stream of light travels around the black disc.
  // Three flares turn with the stream, rising and folding back into it.
  const orbit = t * tau / 25 + 0.06 * Math.sin(t * .81)
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, 2, 0, tau)
  ctx.arc(0, 0, .995, 0, tau, true)
  ctx.clip()
  for (let i = 0; i < 3; i++) {
    const theta = orbit + i * 2.37
    const radius = 1.05 + .035 * Math.sin(i * 3 + t * .72)
    const x = radius * Math.cos(theta), y = radius * Math.sin(theta)
    const spread = .43 + .19 * light
    const flare = ctx.createRadialGradient(x, y, 0, x, y, spread)
    const glow = (.44 + .53 * light) * (1 - .22 * i) * fade
    flare.addColorStop(0, `rgba(255,244,198,${glow})`)
    flare.addColorStop(.31, `rgba(255,180,69,${glow * .68})`)
    flare.addColorStop(1, 'transparent')
    ctx.fillStyle = flare
    ctx.fillRect(x - spread, y - spread, spread * 2, spread * 2)
  }
  ctx.restore()
  ctx.rotate(orbit)
  // Long filament tips drift out of phase. The hot knots follow the rim.
  for (let i = 0; i < filaments.length; i++) {
    const { root, c, s, stream } = filaments[i]
    const twist = Math.sin(t * 0.4 + i * 1.71) * 0.09
    const reach = 1.23 + bloom * 0.21 + stream * 0.34 + Math.sin(t * 0.48 + i * 3.1) * 0.054
    const ex = Math.cos(root + twist) * reach
    const ey = Math.sin(root + twist) * reach
    const strength = (0.075 + light * 0.115 + stream * 0.17 + Math.sin(t * 0.61 + i * 1.23) * 0.042) * fade
    const plume = ctx.createLinearGradient(c, s, ex, ey)
    plume.addColorStop(0, 'transparent')
    ctx.globalAlpha = strength * 1.5
    plume.addColorStop(0.17, '#ffc580')
    plume.addColorStop(0.52, '#ee8636aa')
    plume.addColorStop(1, 'transparent')
    ctx.strokeStyle = plume
    ctx.lineWidth = i % 4 === 0 ? 0.052 : 0.027
    ctx.beginPath()
    ctx.moveTo(c * 1.015, s * 1.015)
    ctx.bezierCurveTo(c * 1.08 - s * twist, s * 1.08 + c * twist, ex * 0.92, ey * 0.92, ex, ey)
    ctx.stroke()
  }

  ctx.globalAlpha = 1
  for (let i = 0; i < 4; i++) {
    const phase = i * 1.58 + 0.2
    const pulse = 0.55 + Math.sin(t * 0.7 + phase * 1.7) * 0.2
    ctx.strokeStyle = `rgba(255, 207, 137, ${fade * pulse * 0.54})`
    ctx.lineWidth = 0.034
    ctx.beginPath()
    ctx.arc(0, 0, 1.014 + i * 0.005, phase, phase + 0.11 + pulse * 0.13)
    ctx.stroke()
  }
  ctx.restore()
}

function sky(ctx: Ink, t: number, fade: number, phone: boolean) {
  const points = phone ? stars : wideStars
  twinkles(ctx, points, t, fade * 0.56, '255, 218, 164')
  // A nearly transparent veil wanders in the small patch of open sky
  // over the corona. It stays behind the bright fixed stars.
  const [x, y, rx, ry] = phone ? [188, 174, 54, 18] : [104, 89, 39, 38]
  ctx.save()
  ctx.translate(x + Math.sin(t * 0.109) * rx * 0.19, y + Math.sin(t * 0.18) * ry * 0.24)
  ctx.rotate(phone ? -0.13 : 0.09)
  ctx.scale(rx, ry)
  const haze = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  haze.addColorStop(0, '#9e8058')
  haze.addColorStop(0.43, '#513646')
  haze.addColorStop(1, 'transparent')
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = fade * (0.093 + Math.sin(t * 0.25) * 0.027)
  ctx.fillStyle = haze
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function fireflies(ctx: Ink, t: number, fade: number) {
  for (let i = 0; i < 2; i++) {
    const travel = 0.53 * t + i * 3.4
    const x = 170 + i * 90 + Math.sin(travel * 0.78) * 18 + Math.sin(travel * 2.2) * 5
    const y = 326 + i * 48 + Math.cos(travel) * 25 + Math.sin(travel * 2.4) * 3
    const pulse = ((1 + Math.sin(travel * 1.71 + i)) / 2) ** 2
    gleam(ctx, x, y, 5.4, fade * pulse * 0.59, '#f4b35a')
    gleam(ctx, x, y, 1.5, fade * pulse * 0.71, '#fff0b0')
    ctx.fillStyle = `rgba(254, 211, 132, ${fade * pulse * 0.26})`
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(x + side * 0.8, y - 0.55, 1.5, 0.47, side * (0.55 + 0.5 * Math.sin(t * 32)), 0, tau)
      ctx.fill()
    }
  }
}

function lake(ctx: Ink, t: number, fade: number) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(201, 269)
  ctx.lineTo(211, 260)
  ctx.lineTo(241, 260)
  ctx.lineTo(242, 274)
  ctx.lineTo(249, 285)
  ctx.lineTo(253, 299)
  ctx.lineTo(218, 313)
  ctx.lineTo(167, 310)
  ctx.lineTo(199, 289)
  ctx.closePath()
  ctx.clip()
  for (let i = 0; i < 10; i++) {
    const wave = (t * 0.28 + i * 0.193) % 1
    const x = 223 + Math.sin(i * 8.399 + t * 0.43) * (7 + (i % 3))
    const y = 262 + i * 4.65 + wave * 2.8
    const spread = 4 + wave * 10 + i * 0.75
    const reflection = ctx.createLinearGradient(x - spread, 0, x + spread, 0)
    reflection.addColorStop(0, 'transparent')
    ctx.globalAlpha = Math.sin(wave * Math.PI) ** 2 * fade * 0.44
    reflection.addColorStop(0.46, '#fff3b5')
    reflection.addColorStop(1, 'transparent')
    ctx.strokeStyle = reflection
    ctx.lineWidth = 0.8 + wave * 0.39
    ctx.beginPath()
    ctx.moveTo(x - spread, y)
    ctx.quadraticCurveTo(x, y + 0.95 * Math.sin(i + t), x + spread, y - 0.1)
    ctx.stroke()
  }
  ctx.restore()
}

function petals(ctx: Ink, t: number, fade: number) {
  for (let i = 0; i < 2; i++) {
    const drift = (t / (16 + i * 5) + i * 0.44) % 1
    const x = 41 + drift * (84 + i * 48) + Math.sin(drift * tau * 1.3 + i) * 8
    const y = 174 + i * 180 + drift * (88 + i * 28) + Math.sin(drift * 12 + i) * 7
    const strength = Math.sin(drift * Math.PI) ** 1.45 * fade
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(drift * 8 + Math.sin(t * 1.4) * 0.3)
    ctx.scale(0.95 + Math.sin(drift * 18) * 0.37, 1)
    ctx.fillStyle = `rgba(235, 87, 52, ${strength * 0.47})`
    ctx.beginPath()
    ctx.moveTo(0, -3.2)
    ctx.bezierCurveTo(3.2, -2.7, 3.9, 0.7, -0.1, 2.6)
    ctx.bezierCurveTo(-2.6, 1.6, -1.9, -0.1, 0, -3.2)
    ctx.fill()
    ctx.strokeStyle = `rgba(255, 191, 112, ${strength * 0.43})`
    ctx.lineWidth = 0.44
    ctx.beginPath()
    ctx.moveTo(0, -2.5)
    ctx.quadraticCurveTo(2.6, -0.2, -0.1, 2)
    ctx.stroke()
    ctx.restore()
  }
}

function dust(ctx: Ink, trails: Trail[], t: number, day: number) {
  for (const { x, y, start, direction, grain } of trails) {
    const elapsed = t - start
    const life = Math.min(1, elapsed / 1.65)
    const strength = Math.sin(life * Math.PI) * (day * 0.34 + 0.48)
    if (strength <= 0) continue
    for (let i = 0; i < 15; i++) {
      const spread = 5 + 29 * life
      const angle = direction + (i / 14 - 0.5) * 2.6 + life * 0.75 + Math.sin(i * 1.6 + grain) * 0.16
      const radius = spread * (0.57 + ((i * 13) % 15) / 30)
      const dx = x + Math.cos(angle) * radius
      const dy = y + Math.sin(angle) * radius - life * 10
      const luminance = strength * (0.42 + (i % 4) * 0.14) * (1 - life * 0.62)
      gleam(ctx, dx, dy, 1.7 + (i % 3) * 0.47, luminance, `rgb(255, ${196 + day * 45}, ${96 + day * 74})`)
    }
  }
}

// Alternate prints have their own painted light sources. Coordinates use
// the same 390 × 844 art space as the other portrait effects.
const vespersStars: Point[] = [[169,152],[185,146],[230,139],[250,147],[320,174],[355,157]]
const vespersWax: Point[] = [[154,395],[139,411],[118,459],[283,405],[273,422]]
const posterIvory: Point[] = [[163,469],[198,495],[248,476]]
const midnightGlass: Point[] = [[124,157],[185,153],[211,141],[270,158],[343,189]]

function studyLight(ctx: Ink, plate: string, t: number, fade: number, phone: boolean) {
  if (!phone) {
    // The landscape studies have independent compositions. Let dust pass
    // through the margin without superimposing the Nocturne's moon.
    for (let i = 0; i < 9; i++) {
      const phase = t * .38 + i * 2.4
      gleam(ctx, 22 + i * 41 + 2 * Math.sin(phase), 56 + 23 * Math.cos(phase * .7 + i),
        1.6, fade * .24 * Math.max(0, Math.sin(phase)), '#ffe3ad')
    }
    return
  }
  if (plate === 'affiche') {
    // A soft pass of light on the paper and the ivory, with no celestial ring.
    const sweep = .5 - .5 * Math.cos(t * .41)
    gleam(ctx, 129 + 114 * sweep, 488, 65, fade * (.06 + .09 * sweep), '#ffe9b8')
    twinkles(ctx, posterIvory, t, fade * .56, '255, 246, 202', true)
    gleam(ctx, 76, 165, 34, fade * (.08 + .04 * Math.sin(t * .84)), '#ffb467')
  } else if (plate === 'vespers') {
    ctx.save()
    ctx.translate(206, 166)
    ctx.scale(.59, .60)
    ctx.translate(-191.6, -218.3)
    eclipse(ctx, t, fade * .83, true)
    ctx.restore()
    twinkles(ctx, vespersStars, t, fade * .67, '255, 213, 159')
    vespersWax.forEach(([x, y], i) => {
      const flicker = .66 + .14 * Math.sin(t * 5 + i) + .09 * Math.sin(t * 8.3 + i * 3)
      gleam(ctx, x, y, i ? 14 : 25, fade * flicker * .49, '#ff962e')
      gleam(ctx, x, y - 1, 4, fade * flicker, '#fff3bb')
    })
    smoke(ctx, 154, 391, t, fade * .45, true)
  } else if (plate === 'midnight') {
    eclipse(ctx, t, fade, true)
    twinkles(ctx, midnightGlass, t, fade * .74, '255, 235, 181')
    gleam(ctx, 259, 147, 32, fade * (.17 + .07 * Math.sin(.73 * t)), '#fff0ae')
    gleam(ctx, 311, 390, 26, fade * (.32 + .07 * Math.sin(5.2 * t)), '#ffad4b')
    smoke(ctx, 311, 384, t, fade, false)
    vessel(ctx, 90, 430, t, fade, false)
    ctx.save()
    ctx.translate(-35, 10)
    lake(ctx, t, fade)
    ctx.restore()
  }
}

function paintPlate(ctx: Ink, nightCover: string, time: number, night: number,
  dayOpacity: number, phone: boolean, alternate: boolean) {
  if (night > 0.008 && alternate) {
    studyLight(ctx, nightCover, time, night, phone)
  } else if (night > 0.008) {
    sky(ctx, time, night, phone)
    eclipse(ctx, time, night, phone)
    if (phone) {
      smoke(ctx, 311, 385, time, night, false)
      vessel(ctx, 90, 430, time, night, false)
      twinkles(ctx, nightDice, time + 2.2, night * 0.39, '255, 236, 186', true)
      fireflies(ctx, time, night)
    } else {
      smoke(ctx, 176, 566, time, night * 0.68, true)
      vessel(ctx, 51, 692, time, night * 0.67, true)
      twinkles(ctx, wideDice, time + 2.2, night * 0.33, '255, 236, 186', true)
    }
  }
  if (phone && dayOpacity > 0.008) {
    lake(ctx, time, dayOpacity)
    twinkles(ctx, glass, time + 1.32, dayOpacity * 0.61, '255, 255, 223')
    twinkles(ctx, dayDice, time + 4, dayOpacity * 0.46, '255, 255, 217', true)
    petals(ctx, time, dayOpacity)
  }
}

// The print and its light travel together through a folio dissolve. Retain
// the last painted frame on the outgoing page, with only one active clock.
export function lightProof(image: HTMLImageElement, plate: string) {
  const canvas = document.createElement('canvas')
  canvas.className = 'proof-light'
  canvas.ariaHidden = 'true'
  const context = canvas.getContext('2d')
  if (!context) return () => {}
  image.closest('picture')!.append(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let visible = false
  let stopped = false
  let frame = 0
  let time = 0
  const clock = new PaintClock()
  const day = plate === 'vitrail' ? 1 : 0
  const alternate = plate !== 'nocturne' && !day
  function draw(now: number) {
    if (!canvas.isConnected) return stop()
    const delta = clock.step(now)
    if (delta !== undefined) {
      time += delta
      context!.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0)
      context!.clearRect(0, 0, width, height)
      paintPlate(context!, plate, time, 1 - day, day, canvas.width < canvas.height, alternate)
    }
    frame = requestAnimationFrame(draw)
  }
  function sync() {
    canvas.hidden = reduced.matches || document.documentElement.classList.contains('still')
    if (!stopped && visible && !document.hidden && !canvas.hidden && image.naturalWidth) {
      const scale = Math.min(1, 660 / image.naturalHeight, 1000 / image.naturalWidth)
      const w = Math.round(image.naturalWidth * scale)
      const h = Math.round(image.naturalHeight * scale)
      // Writing either attribute clears the painted frame, even when
      // returning to the same print after a scroll or browser interruption.
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      if (!day || w < h) {
        if (!frame) frame = requestAnimationFrame(draw)
        return
      }
    }
    cancelAnimationFrame(frame)
    frame = 0
    clock.reset()
  }
  const view = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  })
  const prefs = new MutationObserver(sync)
  function stop() {
    stopped = true
    cancelAnimationFrame(frame)
    view.disconnect()
    prefs.disconnect()
    document.removeEventListener('visibilitychange', sync)
    reduced.removeEventListener('change', sync)
    image.removeEventListener('load', sync)
  }
  view.observe(image)
  prefs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  document.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)
  image.addEventListener('load', sync)
  return stop
}

export function atmosphere(cover: HTMLElement, nightCover: string): void {
  if (!cover.classList.contains('paired') || cover.querySelector('canvas[data-atmosphere]')) return
  const canvas = document.createElement('canvas')
  canvas.dataset.atmosphere = ''
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-2'
  const context = canvas.getContext('2d')
  if (!context) return
  const ctx = context
  const portrait = matchMedia('(max-aspect-ratio: 1/1)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const trails: Trail[] = []
  let raf = 0
  const clock = new PaintClock()
  let time = 0
  let needsSize = true
  let imageScaleX = 1
  let imageScaleY = 1
  let lastDay = Number(cover.classList.contains('day'))
  let dayOpacity = lastDay
  let shadowOpacity = 0
  const paper = cover.querySelector('.paper')
  // Reuse the opacity sampled for the glints. Only wake the masked
  // painting when it contributes enough light to see a gesture.
  function syncFigures() {
    // The eclipse sits between the figures and the daylight glass.
    // The pair of layers can obscure the night print long before either
    // individual layer reaches its opaque end.
    const nightTransmission = (1 - dayOpacity) * (1 - shadowOpacity)
    const faint = dayOpacity < .12 ? 'day' : nightTransmission < .12 ? 'night' : ''
    if (cover.dataset.faintPlate !== faint) cover.dataset.faintPlate = faint
  }
  syncFigures()
  let sunrise: HTMLElement | null = null
  let disposed = false

  function resize() {
    if (canvas.hidden || document.hidden) return
    const { width: cssWidth, height: cssHeight } = canvas.getBoundingClientRect()
    const dpr = Math.min(devicePixelRatio || 1, 1.32, 1100 / Math.max(1, cssWidth))
    const w = Math.max(1, Math.round(cssWidth * dpr))
    const h = Math.max(1, Math.round(cssHeight * dpr))
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    needsSize = false
    imageScaleX = canvas.width / width
    imageScaleY = canvas.height / height
    if (!raf) sync()
  }

  function paint(now: number) {
    raf = 0
    if (!cover.isConnected || !cover.classList.contains('paired')) return dispose()
    const delta = clock.step(now)
    if (delta !== undefined) {
      time += delta
      const day = Number(cover.classList.contains('day'))
      // Use the glass layer's real opacity during the dissolve. The delayed
      // entrance, reverse easing and a suspended tab then agree with the
      // print even when the smoke simulation has skipped an interval.
      if (day !== lastDay || dayOpacity !== day || (!day && shadowOpacity > 0)) {
        sunrise ??= cover.querySelector('.sunrise')
        dayOpacity = sunrise ? Number(getComputedStyle(sunrise).opacity) : day
        shadowOpacity = paper && !cover.classList.contains('custom-ready') && dayOpacity < 1
          ? Number(getComputedStyle(paper, '::after').opacity) : 0
        syncFigures()
        lastDay = day
      }

      ctx.setTransform(imageScaleX, 0, 0, imageScaleY, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const night = (1 - dayOpacity) * (1 - shadowOpacity)
      const phone = portrait.matches
      paintPlate(ctx, nightCover, time, night, dayOpacity, phone, cover.classList.contains('custom-ready'))
      while (trails.length && time - trails[0].start >= 1.65) trails.shift()
      dust(ctx, trails, time, dayOpacity)
      // Wide daylight motion lives on the figures. Sleep the clear canvas
      // until a touch, theme change or resize brings it back into use.
      if (!phone && dayOpacity === 1 && day && !trails.length) {
        clock.reset()
        return
      }
    }
    raf = requestAnimationFrame(paint)
  }

  function ripple(event: PointerEvent) {
    if (
      canvas.hidden ||
      document.hidden ||
      (event.target instanceof Element && event.target.closest('button'))
    )
      return
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * width
    const y = ((event.clientY - rect.top) / rect.height) * height
    if (portrait.matches ? y > 510 : x > 208) return
    trails.push({ x, y, start: time, direction: -Math.PI * (0.32 + (x / width) * 0.6), grain: time * 11 })
    if (trails.length > 4) trails.shift()
    if (!raf) sync()
  }

  function sync() {
    if (!cover.isConnected || !cover.classList.contains('paired')) return dispose()
    const still = reduced.matches || document.documentElement.classList.contains('still')
    const wasHidden = canvas.hidden
    canvas.hidden = still
    if (still && !wasHidden) {
      canvas.width = canvas.height = 1
      // A quick toggle inside Settings can leave the CSS box unchanged
      // across layouts. ResizeObserver will not report that release.
      needsSize = true
      trails.length = 0
    }
    if (canvas.hidden || document.hidden || cover.hasAttribute('data-motion-asleep')) {
      cancelAnimationFrame(raf)
      raf = 0
      clock.reset()
    } else if (needsSize) {
      resize()
    } else if (!raf) {
      const day = Number(cover.classList.contains('day'))
      if (portrait.matches || !day || dayOpacity !== day || trails.length) raf = requestAnimationFrame(paint)
    }
  }

  function visibility() {
    sync()
    if (!document.hidden) resize()
  }

  const size = new ResizeObserver(resize)
  const state = new MutationObserver(sync)

  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    size.disconnect()
    state.disconnect()
    cover.removeEventListener('pointerdown', ripple)
    document.removeEventListener('visibilitychange', visibility)
    reduced.removeEventListener('change', sync)
    canvas.width = canvas.height = 1
    canvas.remove()
  }

  cover.append(canvas)
  sync()
  size.observe(canvas)
  state.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  state.observe(cover, { attributes: true, attributeFilter: ['class', 'data-motion-asleep'] })
  if (cover.parentElement) state.observe(cover.parentElement, { childList: true })
  cover.addEventListener('pointerdown', ripple)
  document.addEventListener('visibilitychange', visibility)
  reduced.addEventListener('change', sync)
}
