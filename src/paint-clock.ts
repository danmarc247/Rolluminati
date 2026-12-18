// The painted highlights run at 30 Hz independently of input and UI motion.
// Carry fractional refresh intervals forward, but never replay missed frames.
const period = 1000 / 30

export class PaintClock {
  private due = 0
  private last?: number

  reset() {
    this.last = undefined
  }

  step(now: number): number | undefined {
    if (this.last !== undefined && now + .5 < this.due) return
    const elapsed = this.last === undefined ? 0 : Math.min(now - this.last, 50)
    this.due = (this.last === undefined || now >= this.due + period ? now : this.due) + period
    this.last = now
    return elapsed / 1000
  }
}
