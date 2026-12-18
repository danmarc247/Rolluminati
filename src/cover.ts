import { sound } from './sound'
import { coverOrnament } from './cover-ornament'
import { lakeVisitors } from './shore'
import './cover.css'
import './shore.css'
import './cover-details.css'
import './fit.css'

// Keep the remaining part of a gesture or reply across interruptions.
// Repeated visibility and dialog notifications must not restart the delay.
function gestureTimer() {
  let id = 0, deadline = 0, remaining = 0
  let pending: (() => void) | undefined
  function cancel() {
    clearTimeout(id)
    id = 0
    pending = undefined
  }
  function resume() {
    if (id || !pending) return
    const action = pending
    deadline = performance.now() + remaining
    id = window.setTimeout(() => {
      cancel()
      action()
    }, remaining)
  }
  function pause() {
    if (!id) return
    remaining = Math.max(0, deadline - performance.now())
    clearTimeout(id)
    id = 0
  }
  function start(delay: number, action: () => void) {
    cancel()
    remaining = delay
    pending = action
    resume()
  }
  return { start, pause, resume, cancel, get pending() { return !!pending } }
}

// Each prop has its own bounds and articulation, in the coordinates of the
// original plate. The pupil is a child of the skull, so a nod carries it too.
type Joint = [string, number, number, number, number, number, number, number?, number?]
const portraitPlates: Joint[][] = [
  [
    ['muzzle', 16, 306, 365, 364, 124, 566, 258, 512],
    ['beak', 421, 401, 321, 277, 651, 562, 550, 521],
    ['knuckle', 178, 556, 226, 210, 354, 713],
    ['talon', 410, 613, 222, 191, 588, 753],
    ['ear', 80, 298, 143, 195, 186, 472],
    ['moth', 177, 305, 85, 77, 215, 353],
    ['foot', 538, 732, 156, 141, 674, 772],
    ['leaf', 690, 0, 93, 105, 777, 27],
  ],
  [
    ['muzzle', 12, 396, 460, 364, 152, 637, 305, 562],
    ['beak', 409, 354, 346, 284, 632, 538, 515, 483],
    ['knuckle', 253, 620, 207, 168, 403, 741],
    ['foot', 537, 718, 224, 158, 687, 768],
    ['ear', 72, 383, 147, 168, 155, 495],
    ['mantle', 628, 585, 218, 307, 682, 626],
    ['ruff', 508, 464, 285, 226, 708, 539],
    ['cravat', 102, 662, 210, 223, 177, 742],
    ['leaf', 657, 26, 105, 117, 738, 30],
  ],
]
// The wide paintings are separate compositions. The day raven perches on
// the chair instead of offering a die and both wide portraits have their own
// eye, neck and wrist landmarks in the 1586 × 992 paintings.
const widePlates: Joint[][] = [
  [
    ['muzzle', 30, 250, 367, 227, 151, 433, 272, 334],
    ['beak', 413, 205, 296, 234, 642, 384, 522, 308],
    ['knuckle', 200, 406, 205, 199, 367, 566],
    ['talon', 409, 456, 244, 154, 615, 583],
    ['ear', 66, 144, 157, 184, 147, 300],
    ['foot', 553, 581, 186, 120, 697, 602],
    ['moth', 184, 14, 61, 65, 215, 44],
  ],
  [
    ['muzzle', 29, 303, 461, 223, 148, 476, 323, 363],
    ['beak', 390, 138, 318, 247, 647, 319, 500, 241],
    ['knuckle', 284, 454, 208, 166, 439, 592],
    ['ear', 83, 205, 164, 169, 186, 340],
    ['foot', 563, 548, 213, 146, 704, 595],
    ['mantle', 586, 288, 228, 316, 649, 339],
    ['ruff', 500, 273, 268, 201, 686, 336],
    ['cravat', 86, 513, 219, 217, 173, 591],
  ],
]

// Painted poppy heads are mapped in the four original compositions. The
// pivot is down the stem so the bloom bends away from a passing finger.
type Poppy = [name: string, x: number, y: number, w: number, h: number, stemX: number, stemY: number]
const portraitPoppies: Poppy[][] = [
  [
    ['crown', 13, 0, 137, 82, 43, 80],
    ['hanging', 682, 16, 95, 80, 775, 16],
    ['left', 2, 881, 168, 124, 48, 984],
    ['right', 620, 982, 140, 123, 687, 1103],
    ['footnote', 7, 1594, 125, 99, 38, 1685],
  ],
  [
    ['crown', 0, 0, 223, 125, 47, 105],
    ['hanging', 675, 47, 75, 79, 738, 44],
    ['arch', 0, 365, 136, 121, 31, 475],
    ['left', 0, 894, 242, 207, 53, 1090],
    ['right', 568, 948, 267, 202, 715, 1137],
    ['footnote', 0, 1689, 128, 99, 51, 1786],
    ['bud', 714, 1707, 85, 78, 802, 1720],
  ],
]
const widePoppies: Poppy[][] = [
  [
    ['crown', 61, 0, 166, 162, 78, 142],
    ['hanging', 1385, 23, 96, 75, 1473, 29],
    ['left', 0, 736, 178, 140, 51, 848],
    ['right', 640, 857, 153, 135, 697, 984],
  ],
  [
    ['crown', 7, 0, 302, 182, 67, 159],
    ['hanging', 1326, 43, 65, 74, 1391, 38],
    ['arch', 0, 264, 108, 108, 27, 363],
    ['left', 0, 712, 258, 217, 63, 906],
    ['right', 622, 799, 289, 179, 789, 966],
    ['tail', 1421, 816, 93, 113, 1508, 820],
  ],
]

function buildPoppies(poppies: Poppy[], plateWidth: number, plateHeight: number, daylight: number) {
  const percent = (part: number, whole: number) => `${(part / whole) * 100}%`
  return poppies
    .map(([name, x, y, w, h, stemX, stemY], index) => {
      const bend = (index % 2 ? -1 : 1) * (0.78 + (index % 3) * 0.18 + daylight * 0.13)
      const style = [
        `left:${percent(x, plateWidth)}`,
        `top:${percent(y, plateHeight)}`,
        `width:${percent(w, plateWidth)}`,
        `height:${percent(h, plateHeight)}`,
        `--crop-at:${percent(x, plateWidth - w)} ${percent(y, plateHeight - h)}`,
        `--crop-size:${percent(plateWidth, w)} ${percent(plateHeight, h)}`,
        `--stem:${percent(stemX - x, w)} ${percent(stemY - y, h)}`,
        `--flower-phase:${(-2.37 * index - daylight * 0.54).toFixed(2)}s`,
        `--flower-time:${(14.1 + (index % 3) * 2.4 - daylight * 1.2).toFixed(1)}s`,
        `--flower-bend:${bend.toFixed(2)}deg`,
      ].join(';')
      return `<span class="poppy-head" data-poppy="${name}" style="${style}"><i></i></span>`
    })
    .join('')
}

function touchPoppies(
  cover: HTMLElement,
  sunrise: HTMLElement,
  wideLayout: MediaQueryList,
  reduced: MediaQueryList,
) {
  let hovered: HTMLElement | undefined
  const paints = Array.from(cover.querySelectorAll<HTMLElement>('.players'), (layer) => ({
    portrait: [...layer.querySelectorAll<HTMLElement>('.portrait-motion .poppy-head')],
    wide: [...layer.querySelectorAll<HTMLElement>('.wide-motion .poppy-head')],
  }))
  const responding = new WeakMap<HTMLElement, Animation>()

  function gesture(event: PointerEvent) {
    if (reduced.matches || document.documentElement.classList.contains('still')) return
    const pressing = event.type === 'pointerdown'
    if (!pressing && event.pointerType === 'touch') return
    if (event.target instanceof Element && event.target.closest('button,a,input')) {
      hovered = undefined
      return
    }
    const resting = cover.dataset.restingPlate
    const day = resting ? resting === 'day' : Number(getComputedStyle(sunrise).opacity) >= 0.5
    const flowers = paints[Number(day)][wideLayout.matches ? 'wide' : 'portrait']
    let hit: HTMLElement | undefined
    let pressure = 0
    for (const flower of flowers) {
      const bounds = flower.getBoundingClientRect()
      if (!bounds.width || !bounds.height) continue
      const x = (event.clientX - bounds.left) / bounds.width - 0.5
      const y = (event.clientY - bounds.top) / bounds.height - 0.5
      if ((x / 0.47) ** 2 + (y / 0.44) ** 2 > 1) continue
      hit = flower
      pressure = (x > 0 ? -1 : 1) * (pressing ? 1 : 0.53) * (0.8 + Math.abs(x) * 0.55)
      break
    }
    if (hit && (pressing || hit !== hovered)) bend(hit, pressure)
    if (!pressing) hovered = hit
  }

  function bend(flower: HTMLElement, pressure: number) {
    const petal = flower.firstElementChild as HTMLElement
    const previous = responding.get(petal)
    const current = previous ? getComputedStyle(petal).rotate : '0deg'
    previous?.cancel()
    const amplitude = pressure * (wideLayout.matches ? 2.8 : 3.6)
    const animation = petal.animate(
      [
        { rotate: current, easing: 'cubic-bezier(.19,.62,.34,1)' },
        {
          rotate: `${amplitude}deg`,
          filter: 'brightness(1.055) saturate(1.035)',
          offset: 0.24,
          easing: 'ease-in-out',
        },
        { rotate: `${amplitude * -0.31}deg`, filter: 'brightness(1.014)', offset: 0.63, easing: 'ease-out' },
        { rotate: '0deg', filter: 'none' },
      ],
      { duration: 1540 },
    )
    animation.id = 'flower-touch'
    responding.set(petal, animation)
    animation.onfinish = () => responding.delete(petal)
  }

  cover.addEventListener('pointerleave', () => {
    hovered = undefined
  })
  return gesture
}

function buildJoints(joints: Joint[], daylight: number, w: number, h: number) {
  return joints
    .map(([name, x, y, width, height, ox, oy, ex, ey], index) => {
      const pct = (n: number, d: number) => ((n / d) * 100).toFixed(4) + '%'
      // A single painted eye moves inside an opaque socket. The overscan
      // keeps the original print covered even at the limits of the gaze.
      const lensW = name === 'muzzle' ? daylight ? 48 : 40 : 38
      const lensH = name === 'muzzle' ? 32 : 30
      const iris = ex && ey ? `<i class="living-eye" style="left:${pct(ex - x, width)};top:${pct(ey - y, height)};width:${pct(lensW, width)};height:${pct(lensH, height)}">
        <b style="background-position:${pct(ex - lensW/2, w-lensW)} ${pct(ey - lensH/2, h-lensH)};background-size:${pct(w,lensW)} ${pct(h,lensH)}"></b>
      </i>` : ''
      return `<span class="joint ${name}" style="left:${pct(x, w)};top:${pct(y, h)};width:${pct(width, w)};height:${pct(height, h)};
      background-position:${pct(x, w - width)} ${pct(y, h - height)};background-size:${pct(w, width)} ${pct(h, height)};
      transform-origin:${pct(ox - x, width)} ${pct(oy - y, height)};--phase:-${(index * 1.73 + daylight * 1.08).toFixed(2)}s">
      ${iris || (['knuckle', 'talon', 'foot'].includes(name) ? '<i class="digit"></i><i class="digit follow"></i>' : '')}</span>`
    })
    .join('')
}

export function animateCover(cover: HTMLElement) {
  const paper = cover.querySelector<HTMLElement>('.paper')!
  const pictures = [...paper.querySelectorAll('picture')]
  for (const [index, picture] of pictures.entries()) {
    const layer = document.createElement('div')
    layer.ariaHidden = 'true'
    layer.className = 'players'
    const w = index ? 863 : 864
    const h = index ? 1823 : 1821
    const wax = '<i class="wax-run"></i>'
    const water = '<div class="lake-reflection"><i></i><i></i><i></i><i></i></div>'
    const portrait =
      (index ? water
        : wax + '<div class="flask-wine"><i></i><i></i><i></i></div>') +
      buildJoints(portraitPlates[index], index, w, h) + buildPoppies(portraitPoppies[index], w, h, index)
    const wide = (index ? water : wax) +
      buildJoints(widePlates[index], index, 1586, 992) + buildPoppies(widePoppies[index], 1586, 992, index)
    layer.innerHTML =
      '<div class="plate-motion portrait-motion">' +
      portrait +
      '</div>' +
      '<div class="plate-motion wide-motion">' +
      wide +
      '</div>'
    picture.after(layer)
  }
  // An unhurried response to a hand entering the picture, with a damped
  // return. Gaze travels faster than the chin, then the wrist follows.
  const wideLayout = matchMedia('(aspect-ratio > 1/1)')
  const quiet = matchMedia('(prefers-reduced-motion: reduce)')
  const panel = document.querySelector<HTMLDialogElement>('#panel')!
  const quietWide = () => document.hidden || panel.open || quiet.matches || document.documentElement.classList.contains('still')
  const timer = gestureTimer()
  function acknowledge(fox: boolean, voice: boolean) {
    const who = fox ? 'fox' : 'raven'
    if (cover.dataset.attend !== who) {
      cover.dataset.attend = who
      if (voice) sound.whisper(fox ? 0 : 1)
    }
    timer.start(2900, () => { delete cover.dataset.attend })
  }
  const eyes = [...paper.querySelectorAll<HTMLElement>('.living-eye b')].map((pupil) => ({
    pupil,
    wide: !!pupil.closest('.wide-motion'),
    day: !!pupil.closest('.day-print'),
    x: '',
    y: '',
  }))
  function attend(event: PointerEvent) {
    if (!cover.isConnected || quietWide()) return
    const bounds = paper.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const x = (event.clientX - bounds.left) / bounds.width
    const y = (event.clientY - bounds.top) / bounds.height
    const portrait = !wideLayout.matches
    const limit = (n: number) => Math.min(1, Math.max(-1, n * 3)).toFixed(2)
    const ax = limit(x - (portrait ? 0.5 : 0.26)),
      ay = limit(y - 0.31)
    gesture(event)
    const resting = cover.dataset.restingPlate
    for (const eye of eyes) {
      if (eye.wide === portrait || (resting && eye.day !== (resting === 'day'))) continue
      if (eye.x !== ax) eye.pupil.style.setProperty('--gx', (eye.x = ax))
      if (eye.y !== ay) eye.pupil.style.setProperty('--gy', (eye.y = ay))
    }
    if ((portrait && y > 0.61) || (!portrait && (x > 0.48 || y > 0.72))) return
    acknowledge(x < (portrait ? 0.48 : 0.244), true)
  }
  let cursor: PointerEvent,
    frame = 0
  cover.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch' || quietWide()) return
      cursor = event
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          attend(cursor)
        })
    },
    { passive: true },
  )
  cover.addEventListener('pointerdown', attend, { passive: true })
  cover.addEventListener('pointerleave', () => {
    cancelAnimationFrame(frame)
    frame = 0
    for (const eye of eyes) {
      if (eye.x) eye.pupil.style.removeProperty('--gx')
      if (eye.y) eye.pupil.style.removeProperty('--gy')
      eye.x = eye.y = ''
    }
  })
  cover.addEventListener('focusin', (event) => {
    if (!wideLayout.matches || quietWide()) return
    const target = event.target
    if (target instanceof HTMLElement && target.matches(':focus-visible:is(#solo,#duel)')) {
      acknowledge(target.id === 'solo', false)
    }
  })
  // Group the glass, its animated figures and flowers for a single opacity fade.
  const day = pictures[1]
  const players = day.nextElementSibling!
  const veil = document.createElement('div')
  const print = document.createElement('div')
  veil.className = 'sunrise'
  print.className = 'day-print'
  day.before(veil)
  veil.append(print)
  print.append(day, players)
  for (const eye of eyes) eye.day = print.contains(eye.pupil)
  const gesture = touchPoppies(cover, veil, wideLayout, quiet)
  const currentPlate = () => (cover.classList.contains('day') ? 'day' : 'night')
  cover.dataset.restingPlate = currentPlate()
  const stopVisitors = lakeVisitors(cover, print, wideLayout, quietWide)
  const night = pictures[0]
  const ornament = coverOrnament(cover, night.nextElementSibling as HTMLElement, night.querySelector('img')!, wideLayout, quiet)
  // Occasional silent exchanges use the same head and hand joints as touch.
  // Never compete with a visitor's gesture, an open dialog or a dissolve.
  const exchange = gestureTimer()
  let foxLeads = true
  const schedule = (reply = false) => {
    if (quietWide() || !cover.dataset.restingPlate) return
    const delay = reply ? 3500 + Math.random() * 1200 : 7600 + Math.random() * 6100
    exchange.start(delay, () => {
      if (!cover.isConnected) return
      const paired = currentPlate() === 'day' || !cover.classList.contains('custom-ready')
      const free = paired && !quietWide() && !cover.dataset.attend && cover.dataset.restingPlate
      if (free) {
        acknowledge(foxLeads, false)
        foxLeads = !foxLeads
      }
      // Let the partner answer just after the wrist settles. A reply
      // always gives way to a full pause, even on a quiet screen.
      schedule(Boolean(free) && !reply && Math.random() < .32)
    })
  }
  const syncAwake = () => {
    if (quiet.matches || document.documentElement.classList.contains('still')) {
      timer.cancel()
      exchange.cancel()
      delete cover.dataset.attend
    } else {
      if (!cover.dataset.restingPlate) exchange.cancel()
      if (document.hidden || panel.open) {
        timer.pause()
        exchange.pause()
      } else {
        timer.resume()
        if (exchange.pending) exchange.resume()
        else schedule()
      }
    }
    // Keep the backdrop alive during a lighting change from inside a dialog.
    cover.toggleAttribute('data-motion-asleep', document.hidden || (panel.open && !!cover.dataset.restingPlate))
    ornament.refresh()
  }
  const motion = new MutationObserver(syncAwake)
  motion.observe(panel, { attributes: true, attributeFilter: ['open'] })
  motion.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  quiet.addEventListener('change', syncAwake)
  syncAwake()
  document.addEventListener('visibilitychange', syncAwake)
  let destination = currentPlate()
  let settleTimer = 0
  function settleSky() {
    clearTimeout(settleTimer)
    if (!cover.isConnected || cover.dataset.restingPlate === destination) return
    delete cover.dataset.dawnDelay
    cover.dataset.restingPlate = destination
    syncAwake()
  }
  function finishFade(event: TransitionEvent) {
    if (event.target !== veil || event.propertyName !== 'opacity') return
    // A reversal can cancel an older transition after the new one starts.
    if (Number(getComputedStyle(veil).opacity) === Number(destination === 'day')) settleSky()
  }
  veil.addEventListener('transitionend', finishFade)
  veil.addEventListener('transitioncancel', finishFade)
  // Daylight enters after the eclipse shadow. Keep the masked figures
  // asleep for that delay. Custom prints begin their dissolve immediately.
  veil.addEventListener('transitionstart', event => {
    if (event.target === veil && event.propertyName === 'opacity') delete cover.dataset.dawnDelay
  })
  const sky = new MutationObserver(() => {
    if (!cover.isConnected) {
      sky.disconnect()
      clearTimeout(settleTimer)
      motion.disconnect()
      quiet.removeEventListener('change', syncAwake)
      exchange.cancel()
      document.removeEventListener('visibilitychange', syncAwake)
      ornament.stop()
      stopVisitors()
      timer.cancel()
      cancelAnimationFrame(frame)
      return
    }
    if (destination === currentPlate()) return
    destination = currentPlate()
    clearTimeout(settleTimer)
    cover.toggleAttribute('data-dawn-delay', destination === 'day' && !cover.classList.contains('custom-night'))
    delete cover.dataset.restingPlate
    syncAwake()
    // A display change can suppress transition events altogether. Allow
    // the longest custom dissolve (3.6 s) to finish before the fallback.
    if (document.documentElement.classList.contains('still')) settleSky()
    else settleTimer = window.setTimeout(settleSky, 3900)
  })
  sky.observe(cover, { attributes: true, attributeFilter: ['class'] })
  if (cover.parentElement) sky.observe(cover.parentElement, { childList: true })
}
