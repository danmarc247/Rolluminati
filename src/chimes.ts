// Each reel holds four event phrases with three individual performances.
// Keep this order in sync with scripts/chamber.py.
export const calls = [
  'lead', 'rival', 'tie', 'strike',
  'double', 'draw', 'full', 'potion',
  'charm', 'void', 'feather', 'prize',
  'bust', 'steal', 'bank', 'round',
  'grant', 'pass', 'stolen', 'drain',
] as const
export type Call = typeof calls[number]
export const reelCount = 5
export const slotSeconds = 1.56

export class Chamber {
  private last = new Map<Call, { time: number; take: number }>()
  private lastLead = -Infinity

  cue(call: Call, time: number, random = Math.random) {
    const index = calls.indexOf(call)
    const previous = this.last.get(call)
    const soft = index < 3
    if (time - (previous?.time ?? -Infinity) < .27 || (soft && time - this.lastLead < .68)) return
    const take = previous ? (previous.take + 1 + Math.floor(random() * 2)) % 3 : Math.floor(random()*3)
    this.last.set(call, {time, take})
    if (soft) this.lastLead = time
    return {
      reel: 1 + Math.floor(index / 4),
      offset: ((index % 4) * 3 + take) * slotSeconds,
      pan: call === 'lead' ? -.14 : call === 'rival' ? .14 : 0,
    }
  }
}
