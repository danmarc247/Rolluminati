import { PaintClock } from './paint-clock'

// The visible lake has a different horizon and silhouette in each painting.
// Keep the two masks in native print coordinates, in front of the hills and
// behind the moving ears, muzzle, beak, lace and fingers.
const views = [
  {
    width: 863, height: 1823, top: 447, horizon: 561, start: 266, eagleEntry: 496, heronExit: 451,
    sky: 'M242 448 L490 448 Q430 504 432 562 L338 562 Q306 519 242 498Z',
    water: 'M349 572 L431 572 L439 592 L460 570 L529 570 L533 606 L547 634 L516 652 L385 652 L406 630 L437 615 L435 597 L397 583Z',
  },
  {
    width: 1586, height: 992, top: 222, horizon: 337, start: 249, eagleEntry: 462, heronExit: 419,
    sky: 'M216 222 L425 222 L418 258 Q402 301 401 337 L357 337 Q339 308 283 298 L258 245 L234 278Z',
    water: 'M363 347 L398 347 L407 375 L431 347 L512 347 L518 389 L540 428 L484 443 L450 439 L474 417 L473 408 L415 389 L369 372Z',
  },
]

const heronBody = 'M-19 1 L-6 -1 Q0 -3 4 -1 Q7 1 6 -2 Q5 -5 10 -4 L18 -3 L10 -2 Q8 -2 9 0 Q8 4 2 2 L-5 1 L-18 2 L-7 .5Z'
const eagleBody = 'M-13 -3 L-5 -2 Q0 -4 7 -2 Q13 -3 13 1 L10 .3 Q7 3 2 3 L-5 2 L-13 4 L-11 0Z'

// Only a small patch of sky is repainted. Draw the same joint pose into
// narrow, offset strips below the horizon to break its reflection on ripples.
export function lakeVisitors(cover: HTMLElement, print: HTMLElement, wide: MediaQueryList, quiet: () => boolean) {
  const lake = document.createElement('canvas')
  lake.className = 'lake-visitors'
  lake.ariaHidden = 'true'
  lake.width = 318
  lake.height = 232
  print.querySelector('.players')!.prepend(lake)
  const scene = lake.getContext('2d')
  if (!scene) return () => lake.remove()
  const sprite = document.createElement('canvas')
  sprite.width = 88
  sprite.height = 72
  const ink = sprite.getContext('2d')!
  ink.setTransform(2, 0, 0, 2, 44, 36)
  const bodies = [new Path2D(heronBody), new Path2D(eagleBody)]
  const masks = views.map(v => [new Path2D(v.sky),new Path2D(v.water)])
  const panel = document.querySelector('#panel')!
  const cadence = new PaintClock()
  let timer = 0, frame = 0, elapsed = 0
  let bird = 0, duration = 0, remaining = 0, wake = 0
  const noise = () => crypto.getRandomValues(new Uint16Array(1))[0] / 65536
  const still = () => !cover.isConnected || quiet() || panel.hasAttribute('open') || cover.dataset.faintPlate === 'day'
  const daylight = () => cover.dataset.restingPlate === 'day'
  function fit() {
    const v = views[Number(wide.matches)]
    lake.style.cssText = `left:${21000/v.width}%;top:${v.top*100/v.height}%;width:${lake.width*100/v.width}%;height:${lake.height*100/v.height}%`
    scene!.setTransform(1,0,0,1,-210,-v.top)
  }
  function paint(time: number) {
    const sun = Number(wide.matches)
    const v = views[sun]
    const t = elapsed / duration
    const direction = bird ? -1 : 1
    const u = bird ? 1-t : t
    // Match the heron’s final wingbeats to the edge of the raven’s beak.
    const rightEdge = bird ? v.eagleEntry : v.heronExit
    const x = v.start + (rightEdge-v.start)*u
    const beat = elapsed * (bird ? .0041 : .0056)
    // The eagle glides between short beats. The heron's trailing feet
    // stay level as its wrists lag the downstroke.
    const effort = bird ? Math.pow(Math.cos(t*Math.PI*2), 8) : .93
    const lift = .28 + effort * Math.sin(beat)
    const tip = .28 + effort * Math.sin(beat-.62)
    const y = v.horizon - (bird ? 87 : 60) + u*31 - 5*Math.sin(Math.PI*t) + lift*1.35
    ink.clearRect(-22,-18,44,36)
    const wing = (side:number) => {
      const elbow = -8*lift*side
      const wrist = -13*tip*side
      ink.beginPath()
      ink.moveTo(4,1)
      ink.quadraticCurveTo(6,elbow, 2,wrist)
      ink.lineTo(-7,wrist-1)
      if (bird) {
        ink.lineTo(-4,wrist+1)
        ink.lineTo(-9,wrist+1)
        ink.lineTo(-5,wrist+2)
      }
      ink.quadraticCurveTo(-3,elbow,-4,0)
      ink.fill()
    }
    ink.fillStyle = '#495458'
    wing(-.62)
    ink.fillStyle = '#162837'
    ink.fill(bodies[bird])
    wing(1)
    const c = scene!
    c.clearRect(210,v.top,lake.width,lake.height)
    c.save()
    c.clip(masks[sun][0])
    c.translate(x,y)
    c.scale(direction,1)
    c.globalAlpha = .76
    c.drawImage(sprite,-22,-18,44,36)
    c.restore()
    // The left bank is entirely behind the fox. Include the full wing
    // span and ripple displacement before skipping the 18 reflected strips.
    if (x + 24 < (sun ? 363 : 349)) return
    c.save()
    c.clip(masks[sun][1])
    c.translate(x,2*v.horizon-y)
    c.scale(direction,-.69)
    for (let i=0;i<18;i++) {
      const ripple = Math.sin(i*2.7 + time*.004)
      c.globalAlpha = .24 + ripple*.065
      c.drawImage(sprite,0,i*4,88,4,-22+ripple*1.8,i*2-18,44,1.55)
    }
    c.restore()
  }
  function tick(time:number) {
    frame = 0
    if (still()) return
    const delta = cadence.step(time)
    if (delta !== undefined) elapsed += delta * 1000
    if (elapsed < duration) {
      if (delta !== undefined) paint(elapsed)
      frame = requestAnimationFrame(tick)
    } else {
      scene!.clearRect(210,views[Number(wide.matches)].top,lake.width,lake.height)
      delete lake.dataset.visitor
      bird = 1-bird
      duration = 0
      remaining = 22000 + noise()*39000
      sync()
    }
  }
  function sync() {
    if (timer) remaining = Math.max(0,wake-performance.now())
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    frame = timer = 0
    cadence.reset()
    if (still()) return
    if (duration) {
      if (daylight() || !cover.dataset.restingPlate) frame = requestAnimationFrame(tick)
      return
    }
    if (!daylight()) return
    wake = performance.now()+remaining
    timer = window.setTimeout(()=>{
      timer = 0
      if (still() || !daylight()) return
      elapsed = 0
      duration = (bird ? 5900 : 8100) + noise()*1600
      lake.dataset.visitor = bird ? 'eagle' : 'heron'
      frame = requestAnimationFrame(tick)
    },remaining)
  }
  remaining = 4000 + noise()*5500
  const observer = new MutationObserver(sync)
  observer.observe(panel,{attributes:true,attributeFilter:['open']})
  observer.observe(cover,{attributes:true,attributeFilter:['data-resting-plate','data-motion-asleep','data-faint-plate']})
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']})
  const preference = matchMedia('(prefers-reduced-motion: reduce)')
  preference.addEventListener('change',sync)
  wide.addEventListener('change',fit)
  fit()
  sync()
  return () => {
    observer.disconnect()
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    wide.removeEventListener('change',fit)
    preference.removeEventListener('change',sync)
    lake.remove()
  }
}
