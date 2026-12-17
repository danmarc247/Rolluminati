// The landing time is fixed by the rules. Change the release point, flight
// height, spin axis and loss of energy at contact independently.
const styles = {
  lob: {
    origin: 0.5,
    spin: 1,
    axisY: 0.19,
    axisZ: 0.11,
    lift: 1.55,
    travel: 0.35,
    arc: 0.31,
    turns: 0.96,
    bounce: 0.43,
    drag: 1.68,
  },
  sweep: {
    origin: 0.14,
    spin: 1,
    axisY: 1.7,
    axisZ: 0.39,
    lift: 0.77,
    travel: 0.22,
    arc: -1.55,
    turns: 1.23,
    bounce: 0.48,
    drag: 1.83,
  },
  hook: {
    origin: 0.85,
    spin: -1,
    axisY: 0.48,
    axisZ: 1.6,
    lift: 0.93,
    travel: 0.27,
    arc: 2.33,
    turns: 1.11,
    bounce: 0.51,
    drag: 2.35,
  },
  skim: {
    origin: 0.39,
    spin: -1,
    axisY: 0.33,
    axisZ: 0.25,
    lift: 0.29,
    travel: 0.36,
    arc: 0.67,
    turns: 1.62,
    bounce: 0.4,
    drag: 1.42,
  },
  tumble: {
    origin: 0.63,
    spin: 1,
    axisY: 1.1,
    axisZ: 0.95,
    lift: 1.18,
    travel: 0.32,
    arc: 1.82,
    turns: 1.4,
    bounce: 0.532,
    drag: 2.04,
  },
}
export type Delivery = keyof typeof styles
export type Flight = { duration: number; remain: number; round: number; delivery: Delivery }

function visualRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296
}

// Draw without replacement. Keep the last throw out of the first draw
// of the next bag too. No gameplay or audio randomness is consumed.
export function deliveries(random = visualRandom) {
  let bag: Delivery[] = []
  let previous: Delivery | undefined
  return () => {
    if (!bag.length) {
      bag = Object.keys(styles) as Delivery[]
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j], bag[i]]
      }
      const last = bag.length - 1
      if (bag[last] === previous) {
        const j = Math.floor(random() * last)
        ;[bag[last], bag[j]] = [bag[j], bag[last]]
      }
    }
    previous = bag.pop()!
    return previous
  }
}

// Microvariations are stable when switching renderer during a throw.
export function castMotion(
  slot: number,
  face: number,
  side: number,
  round = 1,
  delivery: Delivery = 'tumble',
) {
  const shape = styles[delivery]
  let index = 1 + slot + 11 * (face - 1 + 6 * (side + 2 * round))
  const next = () => {
    index = (Math.imul(index, 1664525) + 1013904223) >>> 0
    return index / 4294967296
  }
  next()
  // Successive flight durations shrink by the normal restitution coefficient.
  const rebound = shape.bounce + (next() - 0.5) * 0.056
  const first = 1 / (1 + rebound + rebound * rebound)
  const second = first * (1 + rebound)
  return {
    first,
    second,
    spin: delivery === 'lob' || delivery === 'tumble' ? (next() < 0.5 ? -1 : 1) : shape.spin,
    lift: shape.lift * (0.92 + 0.16 * next()),
    axisY: shape.axisY * (0.87 + 0.26 * next()),
    axisZ: shape.axisZ * (0.87 + 0.26 * next()),
    arc: shape.arc * (0.91 + 0.18 * next()),
    origin: shape.origin + (next() - 0.5) * 0.11,
    turns: shape.turns * (0.91 + 0.18 * next()),
    travel: shape.travel,
    drag: shape.drag,
    lean: 0.045 + 0.125 * next(),
    rock: 0.06 + 0.08 * next(),
  }
}
const referenceArc = { first: 0.575, second: 0.861, rock: 0.11, drag: 1.94 }

// Horizontal travel stays continuous as the die loses angular momentum
// on felt. The last rebound flattens at rest to avoid a visible final snap.
export function flightPose(t: number, motion = referenceArc) {
  const { first, second } = motion
  const start = t < first ? 0 : t < second ? first : second
  const end = t < first ? first : t < second ? second : 1
  const u = (t - start) / (end - start)
  const parabola = (4 * (t - start) * (end - t)) / (first * first)
  const height = t < second ? parabola : parabola * (1 - u * u)
  const rotation = (1 - t) ** 2 * (1 + 0.36 * t)
  const rock = t < first ? 0 : Math.sin(Math.PI * u) ** 2 * motion.rock * (t < second ? 1 : -0.39)
  const along = (1 - t) ** motion.drag
  const across = Math.sin(Math.PI * t) * (1 - t) ** 1.3
  return { height, rotation, rock, along, across }
}

// Only the airborne die uses this clock. Held time never leaks into
// a resumed wager, a saved game's lead-in or a subsequent throw.
export class FlightClock {
  private heldAt?: number
  private heldTime = 0
  read(now: number) {
    return (this.heldAt ?? now) - this.heldTime
  }
  hold(hold: boolean, now: number) {
    if (hold) this.heldAt ??= now
    else if (this.heldAt !== undefined) {
      this.heldTime += now - this.heldAt
      this.heldAt = undefined
    }
  }
  get held() {
    return this.heldAt !== undefined
  }
}

export const dissolveDuration = 320

export function dissolvePose(t: number) {
  const lift = 1 - (1 - t) ** 2
  const opacity = 1 - t * t * (3 - 2 * t)
  return { lift, opacity, glint: Math.sin(Math.PI * lift) * opacity }
}
