// The same throw has the same motion after resume. This is purely visual,
// and never consumes a draw from the duel's random number generator.
export function castMotion(slot: number, face: number, side: number, round = 1) {
  let index = 1 + slot + 11 * (face - 1 + 6 * (side + 2 * round))
  const next = () => {
    index = (Math.imul(index, 1664525) + 1013904223) >>> 0
    return index / 4294967296
  }
  next()
  // Successive flight durations shrink by the normal restitution coefficient.
  const rebound = 0.39 + 0.14 * next()
  const first = 1 / (1 + rebound + rebound * rebound)
  const second = first * (1 + rebound)
  return {
    first, second,
    spin: next() < 0.5 ? -1 : 1,
    lift: 0.67 + 0.34 * next(),
    axisY: 0.26 + 0.59 * next(),
    axisZ: 0.14 + 0.31 * next(),
    arc: 0.38 + 0.72 * next(),
    origin: 0.28 + 0.44 * next(),
    turns: 0.91 + 0.35 * next(),
    lean: 0.045 + 0.125 * next(),
    rock: 0.06 + 0.08 * next(),
  }
}
const referenceArc = {first: 0.575, second: 0.861, rock: 0.11}

// Horizontal travel stays continuous as the die loses angular momentum
// on felt. The last rebound flattens at rest to avoid a visible final snap.
export function flightPose(t: number, motion = referenceArc) {
  const {first, second} = motion
  const start = t < first ? 0 : t < second ? first : second
  const end = t < first ? first : t < second ? second : 1
  const u = (t - start) / (end - start)
  const parabola = (4 * (t - start) * (end - t)) / (first * first)
  const height = t < second ? parabola : parabola * (1 - u * u)
  const rotation = (1 - t) ** 2 * (1 + 0.36 * t)
  const rock = t < first ? 0 : Math.sin(Math.PI * u) ** 2 * motion.rock * (t < second ? 1 : -0.39)
  const along = (1 - t) ** 1.94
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
