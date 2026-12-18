import { roundDuration, type State, type Side, type Pair } from './types'

// Only settled, public information. Never sample a queued face or the CPU plan.
export class Temperament {
  private mood = 'composed'
  private until = 0
  private last = 0
  private round = 0
  private recoverUntil = 0
  private setbacks = 0
  private confidentUntil = 0
  private tenseUntil = 0

  read(s: State, side: Side, scores: Pair<number>) {
    const now = (s.round - 1) * roundDuration + s.elapsed
    const other = side === 0 ? 1 : 0
    const gem = s.gems[s.segment]
    const ahead = scores[side] > scores[other]
    const hand = (i: Side) => s.trays[i].length - s.spent[i].length
    const exhausted = hand(other) === 0 && !scores[other] &&
      s.rolling?.side !== other && !s.queue.some(q => q.side === other)
    if (s.events.at(-1)?.id !== this.last) {
      for (const [index, e] of s.events.entries()) {
        if (e.id <= this.last) continue
        this.last = e.id
        if (e.kind === 'round') this.setbacks = this.confidentUntil = this.tenseUntil = 0
        // The engine records the face first, then its contact. Judge the
        // landing once. A countered one is one setback, and a countered
        // six should not erase a run of bad contacts before we see the hit.
        if (e.kind === 'throw') {
          const next = s.events[index + 1]
          if (next?.contact?.target === e.id || next?.contact?.source === e.id) continue
        }
        if (e.kind === 'counter') this.confidentUntil = e.side === side ? now + 2600 : 0
        if ((e.kind === 'throw' && e.side === side) || e.kind === 'counter') {
          const setback = e.kind === 'counter' ? e.side === other : (e.amount ?? 6) <= 2
          this.setbacks = setback ? this.setbacks + 1 : 0
          if (this.setbacks >= 2) this.tenseUntil = now + 3200
          if (!setback) this.tenseUntil = 0
        }
      }
    }
    if (this.round !== s.round) {
      this.round = s.round
      this.recoverUntil = this.until = 0
      this.mood = 'composed'
    }
    // A real reversal breaks the performance even between one-second samples.
    // Once broken, the old control total cannot immediately restart the laugh.
    const reversal = this.mood === 'frenzy' && scores[other] > scores[side]
    if (reversal) {
      this.recoverUntil = now + 3000
    }
    const previous = s.gems[s.segment - 1]
    const streak = gem.control[side] + (previous?.winner === side && previous.control[other] === 0
      ? previous.control[side] : 0)
    const earned = ahead && !gem.control[other] && streak >= (exhausted ? 4 : 9)
    // Keep the pose through a short gap while the next pebble falls.
    const renewing = this.mood === 'frenzy' && exhausted && !scores[side] &&
      s.rolling?.side === side && s.rolling.element !== 'void'
    const frenzy = now >= this.recoverUntil && (earned || renewing)
    const next = reversal ? 'startled'
      : frenzy ? 'frenzy'
      : s.hp[side] < 26 || (!hand(side) && !scores[side] && scores[other]) ? 'desperate'
      : now < this.tenseUntil ? 'frustrated'
      : now < this.confidentUntil || (ahead && (exhausted || gem.control[side] >= 4)) ? 'smug'
      : scores[other] >= 5 || (hand(side) > hand(other) && !ahead) ? 'thoughtful'
      : 'composed'
    if (this.mood !== next && (now >= this.until || this.mood === 'frenzy' || frenzy)) {
      this.mood = next
      this.until = now + 1200
    }
    return this.mood
  }
}
