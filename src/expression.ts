// The art contains two complete prints per sitter. Only the front print
// dissolves. The rear print stays opaque, so the felt never shows through.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const canMove = () => !reduced.matches && !document.documentElement.classList.contains('still')
const turns = new WeakMap<HTMLElement, { clock: Animation; next?: number }>()

export function expression(holder: HTMLElement, face: number) {
  const layers = holder.querySelectorAll<HTMLElement>('.portrait')
  const gallery = holder.matches('.atelier-portrait')
  const front = gallery ? holder.dataset.top === 'true' : holder.classList.contains('top')
  const from = layers[Number(front)],
    to = layers[Number(!front)]
  const ongoing = turns.get(holder)
  if (ongoing && canMove()) {
    // Don't repaint a half-visible layer, even on a burst of fast counters.
    ongoing.next = face
    return
  }
  if (Number(from.dataset.face ?? 0) === face) return
  const swap = () => {
    to.dataset.face = String(face)
    to.ariaHidden = 'false'
    from.ariaHidden = 'true'
    if (gallery) holder.dataset.top = String(!front)
    else holder.classList.toggle('top', !front)
  }
  if (!canMove()) {
    ongoing?.clock.cancel()
    delete to.dataset.departing
    delete from.dataset.departing
    turns.delete(holder)
    swap()
    return
  }

  const animal = Number(to.dataset.animal)
  const facing = animal % 2 ? -1 : 1
  const rise = face === 1
  const time = [1090, 1320, 640, 1160][face]
  const tempo = [1, 1.08, 0.94, 1.13][animal]
  const duration = Math.round(time * tempo)
  const pose = (layer: HTMLElement) => layer.querySelector<HTMLElement>('.portrait-turn')!
  const start = rise ? 4 : face === 2 ? -2.1 : -2.9
  const easing = 'cubic-bezier(.39,.02,.28,1)'
  const roll = (shift: number, angle: number, scale: number) =>
    `translateY(${shift}%) rotate(${facing * angle}deg) scale(${scale})`
  from.dataset.departing = ''
  swap()
  // Lower the brow in anticipation, then lift into the new expression.
  // Hide the mismatch between eye heights during a short blink.
  const exit = pose(from).animate(
    [
      { transform: 'none' },
      { transform: roll(-start * 0.47, -0.62, 1.047), offset: 0.39 },
      { transform: roll(-start, -1.7, 1.11) },
    ],
    { duration, easing },
  )
  const enter = pose(to).animate(
    [
      { transform: roll(start, 2.2, 1.12) },
      { transform: roll(start * 0.57, 0.75, 1.075), offset: 0.42 },
      { transform: roll(-start * 0.17, -0.41, 1.028), offset: 0.76 },
      { transform: 'none' },
    ],
    { duration, easing },
  )
  const clock = layers[1].animate(
    [
      { opacity: Number(front) },
      { opacity: Number(front), offset: 0.13 },
      { opacity: Number(!front), offset: 0.84 },
      { opacity: Number(!front) },
    ],
    { duration, easing: 'cubic-bezier(.46,0,.37,1)' },
  )
  clock.id = 'expression-change'
  const veil = to.parentElement!.querySelector<HTMLElement>('.expression-veil')
  const lids = [from, to].map((layer) =>
    layer
      .querySelector<HTMLElement>(
        document.documentElement.classList.contains('daylight')
          ? '.portrait-day .portrait-eye'
          : '.portrait-night .portrait-eye',
      )!
      .animate(
        [
          { scale: '1 1' },
          { scale: '1 1', offset: 0.27 },
          { scale: '1 .08', offset: 0.45 },
          { scale: '1 1', offset: 0.61 },
          { scale: '1 1' },
        ],
        { duration, easing: 'ease-in-out' },
      ),
  )
  const shadow = veil?.animate(
    [{ opacity: 0 }, { opacity: rise ? 0.62 : 0.47, offset: 0.46 }, { opacity: 0 }],
    { duration, easing: 'ease-in-out' },
  )
  const state: { clock: Animation; next?: number } = { clock }
  turns.set(holder, state)
  clock.oncancel = clock.onfinish = () => {
    if (turns.get(holder) !== state) return
    turns.delete(holder)
    delete from.dataset.departing
    exit.cancel()
    enter.cancel()
    shadow?.cancel()
    for (const lid of lids) lid.cancel()
    if (holder.isConnected && state.next !== undefined) expression(holder, state.next)
  }
}

export const veil = '<i aria-hidden="true" class="expression-veil"></i>'

// A sitter can react independently of its breathing and idle phrase. Keep
// the previous stroke if feedback clusters within one throw.
const beats = {
  cast: [
    [1.14, -0.38, 1.22],
    [0.8, -1.1, -0.82],
    [1.32, 0.42, 0.49],
  ],
  answer: [
    [-0.55, 0.66, -1.2],
    [-1.28, -0.45, 0.82],
    [-0.76, 0.86, 0.54],
  ],
  claim: [
    [0.83, -1.42, 0.74],
    [0.21, -0.67, -1.37],
    [1.23, -0.88, 1.14],
  ],
  hit: [
    [-1.11, 1.53, -1.74],
    [-1.66, 0.56, -1.15],
    [-1.24, 0.95, 1.2],
  ],
  heal: [
    [0.5, -1.4, -0.92],
    [-0.11, -0.68, 1.43],
    [0.06, -1.13, -1.39],
  ],
  watch: [
    [0.41, 0.84, 0.96],
    [-0.54, 0.56, -0.92],
    [0.62, 1.22, -0.7],
  ],
} as const
const accents = new WeakMap<HTMLElement, Map<string, number>>()
export function react(holder: HTMLElement, beat: keyof typeof beats) {
  if (!canMove() || document.hidden) return
  const actor = holder.querySelector<HTMLElement>('.portrait')!
  const animal = Number(actor.dataset.animal)
  const reactions = holder.querySelectorAll<HTMLElement>('.response')
  const layer = reactions[0]
  if (layer.getAnimations().some((animation) => animation.playState === 'running')) return
  const memory = accents.get(holder) ?? new Map<string, number>()
  const i = ((memory.get(beat) ?? animal) + 1 + Math.floor(Math.random() * 2)) % 3
  memory.set(beat, i)
  accents.set(holder, memory)
  const [x, y, a] = beats[beat][i]
  const force = holder.dataset.mood === 'dominant' ? 1.22 : holder.dataset.mood === 'battered' ? 0.63 : 1
  const side = (animal % 2 ? -1 : 1) * force
  const tilt = (n: number) =>
    `translate(${x * side * n}%,${y * force * n}%) rotate(${a * side * n}deg) scale(${1 + Math.abs(n) * 0.014})`
  for (const sitter of reactions) {
    const arm = sitter.animate(
      [
        { transform: 'none', easing: 'ease-in' },
        { transform: tilt(-0.15), offset: 0.12, easing: 'ease-in-out' },
        { transform: tilt(1), offset: 0.41, easing: 'cubic-bezier(.28,.03,.21,1)' },
        { transform: 'none' },
      ],
      { duration: [1020, 1140, 890, 1360][animal] * (beat === 'hit' ? 0.8 : 1) },
    )
    arm.id = `sitter-${beat}-${i}`
  }
}

// Both prints follow the same collapse through a face or lighting change.
const revivals = new WeakMap<HTMLElement, Animation[]>()
export function revivePortrait(holder: HTMLElement, play = true) {
  revivals.get(holder)?.forEach(animation => animation.cancel())
  revivals.delete(holder)
  if (!play || !canMove()) return
  const motions: Animation[] = []
  const timing = { duration: 1540 }
  for (const layer of holder.querySelectorAll<HTMLElement>('.portrait-pose')) {
    motions.push(layer.animate([
      { easing: 'ease-in-out', translate: '0 0', rotate: '0deg' },
      { easing: 'ease-in-out', translate: '0 9%', rotate: '8deg', offset: .26 },
      { easing: 'ease-in-out', translate: '0 9%', rotate: '8deg', offset: .61 },
      { easing: 'ease-in-out', translate: '0 -4%', rotate: '-3deg', offset: .76 },
      { easing: 'ease-in-out', translate: '0 0', rotate: '0deg' },
    ], { ...timing, id: 'feather-rise', composite: 'add' }))
    for (const eye of layer.querySelectorAll<HTMLElement>('.portrait-eye')) {
      motions.push(eye.animate([
        { easing: 'ease-in-out', scale: '1 1' },
        { easing: 'ease-in-out', scale: '1 .06', offset: .24 },
        { easing: 'ease-in-out', scale: '1 .06', offset: .56 },
        { easing: 'ease-in-out', scale: '1 1.18', offset: .66 },
        { easing: 'ease-in-out', scale: '1 1' },
      ], { ...timing, id: 'feather-blink' }))
    }
  }
  revivals.set(holder, motions)
  Promise.allSettled(motions.map(motion => motion.finished)).then(() => {
    if (revivals.get(holder) === motions) revivals.delete(holder)
  })
}
