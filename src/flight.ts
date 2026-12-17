// The die follows three ballistic arcs. Successive launch speeds are just
// under half the previous one. Contact dissipates spin and horizontal speed
// without interrupting the orientation or the tangent of the final settle.
export function flightPose(t: number) {
  const first = 0.575
  const second = 0.861
  const start = t < first ? 0 : t < second ? first : second
  const end = t < first ? first : t < second ? second : 1
  const u = (t - start) / (end - start)
  const height = (4 * (t - start) * (end - t)) / (first * first)
  // Torque is small while airborne. Most rotation is lost on the first
  // two impacts. The final corner swings back onto the felt at rest.
  const rotation = t < first ? 1 - u * 0.763 : t < second ? 0.237 - u * 0.216 : 0.021 * (1 - u) ** 2
  const rock = t < first ? 0 : (t < second ? 0.11 : -0.047) * Math.sin(Math.PI * u) ** 2
  const along = (1 - t) ** 1.84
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

