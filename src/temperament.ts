import type { State, Side, Pair } from './types'

// Only settled, public information. Never sample a queued face or the CPU plan.
export class Temperament {
  private mood = 'composed'
  private until = 0
  private last = 0
  private setbacks = 0
  private confidentUntil = 0
  private tenseUntil = 0

  read(s: State, side: Side, scores: Pair<number>) {
    const now = (s.round - 1) * 60000 + s.elapsed
    const other = side === 0 ? 1 : 0
    const gem = s.gems[s.segment]
    const ahead = scores[side] > scores[other]
    const hand = (i: Side) => s.trays[i].length - s.spent[i].length
    const exhausted = hand(other) === 0 && !scores[other] &&
      s.rolling?.side !== other && !s.queue.some(q => q.side === other)
    if (s.events.at(-1)?.id !== this.last) {
      for (const e of s.events) {
        if (e.id <= this.last) continue
        this.last = e.id
        if (e.kind === 'round') this.setbacks = this.confidentUntil = this.tenseUntil = 0
        if (e.kind === 'counter' && e.side === side) this.confidentUntil = now + 2600
        if ((e.kind === 'throw' && e.side === side) || e.kind === 'counter') {
          const setback = e.kind === 'counter' ? e.side === other : (e.amount ?? 6) <= 2
          this.setbacks = setback ? this.setbacks + 1 : 0
          if (this.setbacks >= 2) this.tenseUntil = now + 3200
          if (!setback) this.tenseUntil = 0
        }
      }
    }
    const previous = s.gems[s.segment - 1]
    const streak = gem.control[side] + (previous?.winner === side && previous.control[other] === 0
      ? previous.control[side] : 0)
    const frenzy = ahead && !gem.control[other] && streak >= (exhausted ? 4 : 9)
    const next = frenzy ? 'frenzy'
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
