// Pick from decoded takes without waiting for a download. Keep a separate
// loading cursor so one missing recording cannot stall the rest of the set.
export class TakeRotation {
  private remaining: number[] = []
  private last = -1
  private cursor = 0

  next(count: number, ready: (index: number) => boolean, random = Math.random) {
    const available = (i: number) => i !== this.last && ready(i)
    let choices = this.remaining.filter(available)
    if (!choices.length) {
      this.remaining = Array.from({ length: count }, (_, i) => i)
      choices = this.remaining.filter(available)
    }
    const index = choices.length ? choices[Math.floor(random() * choices.length)] : Math.max(0, this.last)
    this.remaining = this.remaining.filter(i => i !== index)
    this.last = index
    let preload = index
    for (let step = 0; step < count; step++) {
      this.cursor = (this.cursor + 1) % count
      if (this.cursor !== index && !ready(this.cursor)) {
        preload = this.cursor
        break
      }
    }
    return { index, preload }
  }
}
