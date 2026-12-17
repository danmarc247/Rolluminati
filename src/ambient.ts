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
  // Continuous wisps separate and bend farther as the smoke cools.
  for (let strand = 0; strand < 4; strand++) {
    const drift = strand * 1.58
    const excess = Math.sin(t * 0.53 + drift) * 4
    const stem = ctx.createLinearGradient(0, y, 0, y - 120 * scale)
    stem.addColorStop(0, 'transparent')
    stem.addColorStop(0.12, `rgba(238, 195, 141, ${fade * 0.13})`)
    stem.addColorStop(0.42, `rgba(198, 180, 161, ${fade * 0.17})`)
    stem.addColorStop(1, 'transparent')
    ctx.strokeStyle = stem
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

function corona(ctx: Ink, x: number, y: number, t: number, fade: number, wide: boolean) {
  const radius = wide ? 18 : 23
  for (let i = 0; i < 9; i++) {
    const angle = (i * tau) / 9 + Math.sin(t * 0.12 + i * 4) * 0.15
    const sx = Math.cos(angle)
    const sy = Math.sin(angle)
    const reach = radius + 7 + Math.sin(t * 0.71 + i * 2.3) * 3
    ctx.strokeStyle = `rgba(248, 172, 82, ${(0.035 + 0.075 * (1 + Math.sin(i + 0.31 * t))) * fade})`
    ctx.lineWidth = i % 3 ? 0.55 : 1
    ctx.beginPath()
    ctx.moveTo(x + sx * radius, y + sy * (radius + 1))
    ctx.quadraticCurveTo(
      x + sx * (radius + 4) + sy * 1.9,
      y + sy * (radius + 5),
      x + sx * reach,
      y + sy * (reach + 2),
    )
    ctx.stroke()
  }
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
    reflection.addColorStop(0.46, `rgba(255, 243, 181, ${Math.sin(wave * Math.PI) ** 2 * fade * 0.44})`)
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
      gleam(ctx, dx, dy, 1.7 + (i % 3) * 0.47, luminance, day > 0.5 ? '#fff1aa' : '#ffc460')
    }
  }
}

export function atmosphere(cover: HTMLElement): void {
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
  let lastFrame = 0
  let time = 0
  let imageScaleX = 1
  let imageScaleY = 1
  let lastDay = Number(cover.classList.contains('day'))
  let dayFrom = lastDay
  let dayOpacity = lastDay
  let switched = -10
  let disposed = false

  function resize() {
    const { width: cssWidth, height: cssHeight } = cover.getBoundingClientRect()
    const dpr = Math.min(devicePixelRatio || 1, 1.32, 1100 / Math.max(1, cssWidth))
    canvas.width = Math.max(1, Math.round(cssWidth * dpr))
    canvas.height = Math.max(1, Math.round(cssHeight * dpr))
    imageScaleX = canvas.width / width
    imageScaleY = canvas.height / height
  }

  function paint(now: number) {
    raf = 0
    if (!cover.isConnected || !cover.classList.contains('paired')) return dispose()
    const frameGap = now - lastFrame
    if (frameGap >= 23) {
      time += lastFrame ? Math.min(frameGap, 50) / 1000 : 0
      lastFrame = now
      const day = Number(cover.classList.contains('day'))
      if (day !== lastDay) {
        switched = time
        dayFrom = dayOpacity
        lastDay = day
      }
      const progress = Math.min(1, (time - switched) / 3.6)
      const eased = progress * progress * (3 - 2 * progress)
      const boundary = dayFrom + (day - dayFrom) * eased
      dayOpacity = Math.min(1, Math.max(0, (boundary - 0.19) / 0.39))

      ctx.setTransform(imageScaleX, 0, 0, imageScaleY, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const night = 1 - dayOpacity
      const phone = portrait.matches
      if (night > 0.008) {
        if (phone) {
          smoke(ctx, 311, 385, time, night, false)
          vessel(ctx, 90, 430, time, night, false)
          corona(ctx, 191, 218, time, night, false)
          twinkles(ctx, stars, time, night * 0.59, '255, 217, 153')
          twinkles(ctx, nightDice, time + 2.2, night * 0.39, '255, 236, 186', true)
          fireflies(ctx, time, night)
        } else {
          smoke(ctx, 176, 566, time, night * 0.68, true)
          vessel(ctx, 51, 692, time, night * 0.67, true)
          corona(ctx, 104, 169, time, night * 0.55, true)
          twinkles(ctx, wideDice, time + 2.2, night * 0.33, '255, 236, 186', true)
        }
      }
      if (phone && dayOpacity > 0.008) {
        lake(ctx, time, dayOpacity)
        twinkles(ctx, glass, time + 1.32, dayOpacity * 0.61, '255, 255, 223')
        twinkles(ctx, dayDice, time + 4, dayOpacity * 0.46, '255, 255, 217', true)
        petals(ctx, time, dayOpacity)
      }
      while (trails.length && time - trails[0].start >= 1.65) trails.shift()
      dust(ctx, trails, time, dayOpacity)
    }
    raf = requestAnimationFrame(paint)
  }

  function ripple(event: PointerEvent) {
    if (!raf || (event.target instanceof Element && event.target.closest('button'))) return
    const rect = cover.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * width
    const y = ((event.clientY - rect.top) / rect.height) * height
    if (portrait.matches ? y > 510 : x > 208) return
    trails.push({ x, y, start: time, direction: -Math.PI * (0.32 + (x / width) * 0.6), grain: time * 11 })
    if (trails.length > 4) trails.shift()
  }

  function sync() {
    if (!cover.isConnected || !cover.classList.contains('paired')) return dispose()
    if (reduced.matches || document.documentElement.classList.contains('still')) {
      canvas.hidden = true
      ctx.clearRect(0, 0, width, height)
      trails.length = 0
    } else {
      canvas.hidden = false
    }
    if (canvas.hidden || document.hidden) {
      cancelAnimationFrame(raf)
      raf = 0
      lastFrame = 0
    } else if (!raf) {
      raf = requestAnimationFrame(paint)
    }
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
    document.removeEventListener('visibilitychange', sync)
    reduced.removeEventListener('change', sync)
    canvas.remove()
  }

  cover.append(canvas)
  resize()
  size.observe(cover)
  state.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  state.observe(cover, { attributes: true, attributeFilter: ['class'] })
  if (cover.parentElement) state.observe(cover.parentElement, { childList: true })
  cover.addEventListener('pointerdown', ripple)
  document.addEventListener('visibilitychange', sync)
  reduced.addEventListener('change', sync)
  sync()
}
