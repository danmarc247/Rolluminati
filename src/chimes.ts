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
const attackWindow = 0.72

export class Chamber {
  private last = new Map<Call, { time: number; take: number }>()
  private lastLead = -Infinity
  private sounding: { time: number; gain: number }[] = []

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

  playbackGain(time: number, strength: number): number {
    const level = Number.isFinite(strength) ? Math.min(1.25, Math.max(0.2, strength)) : 1
    // Reserve room for attacks that are already sounding. Choose the trim
    // once at playback so an incoming accent never pumps an existing tail.
    this.sounding = this.sounding.filter((voice) => time - voice.time < attackWindow)
    const load = this.sounding.reduce(
      (sum, voice) => sum + voice.gain * (1 - (time - voice.time) / attackWindow),
      0,
    )
    const gain = level * Math.max(0.62, 1 / (1 + 0.28 * load))
    this.sounding.push({ time, gain })
    return gain
  }
}
