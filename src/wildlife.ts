import { wildlifeTrim } from './wildlife-trim'

// Each bank contains ten separate two-second edits. The jaw and body
// groups for the hare are documented in docs/HARE-BADGER.md.
export type Accent = 'quiet' | 'marked'
export type GestureCue = { accent: Accent; peakMs: number; active: () => boolean }

export function wildlifeBaseLevel(level: number, balance: number, animal?: number, take?: number): number {
  // Collar microphones make chewing unusually close. Soften sustained bites
  // and body knocks separately, after measuring the individual recording.
  const trim = animal !== 2 ? 0 : take === 8 || take === 10 || take === 13 ? -6 : -3
  return level * balance * 10 ** ((1.5 + trim) / 20)
}

export function wildlifeLevel(level: number, balance: number, animal?: number, take?: number) {
  const db = animal === undefined || take === undefined ? 0 : wildlifeTrim[animal]?.[take] ?? 0
  return wildlifeBaseLevel(level, balance, animal, take) * 10 ** (db / 20)
}

// Decode each Ogg sprite to mono float PCM at 48 kHz. Within each 2 s
// slot, measure the interval between 10% and 90% cumulative squared
// sample energy. Take the ten shortest across both banks per species
// (bank B starts at index 10). The MP3s give the same memberships.
const shortCalls = [
  [0, 2, 4, 5, 7, 8, 11, 14, 15, 17],
  [1, 3, 4, 5, 6, 7, 8, 9, 11, 12],
]

export function takesFor(animal: number, total: number, last?: number, accent?: Accent) {
  const available = Array.from({ length: total }, (_, i) => i).filter((i) => i !== last)
  // Retire the sharp impact (A9) and piercing rustle (B7) from all contexts.
  if (animal === 2) {
    const soft = available.filter(take => take !== 9 && take !== 17)
    if (!accent) return soft
    const gesture = soft.filter(take => (take % 2 === 0) === (accent === 'quiet'))
    return gesture.length ? gesture : soft
  }
  if (!accent) return available
  const isQuiet = (take: number) => {
    // Badger feeding occupies bank B; hare feeding takes are even-numbered.
    if (animal === 3) return take >= 10
    return shortCalls[animal].includes(take)
  }
  const matching = available.filter((take) => isQuiet(take) === (accent === 'quiet'))
  return matching.length ? matching : available
}

// Measure the audible centre of one cut, excluding neighbouring takes.
// The same sparse pass provides the level for the quiet room mix.
export function takeShape(samples: Float32Array, rate: number, offset: number) {
  const begin = Math.round(offset * rate)
  const end = Math.min(samples.length, begin + 2 * rate)
  let energy = 0
  let moment = 0
  for (let frame = begin; frame < end; frame += 16) {
    const power = samples[frame] ** 2
    energy += power
    moment += power * (frame - begin)
  }
  const rms = Math.sqrt(energy / Math.max(1, Math.ceil((end - begin) / 16)))
  return {
    centerMs: energy ? (1000 * moment) / (energy * rate) : 0,
    balance: Math.min(1.27, Math.max(0.8, 0.031 / Math.max(0.001, rms))),
  }
}

// Read each immutable bank before its first playback. A later getChannelData
// can require a fresh copy of the entire 20 s channel. Retain only the ten
// measurements, and let them go whenever the decoded buffer is evicted.
type Bank = Pick<AudioBuffer, 'sampleRate' | 'getChannelData'>
const measurements = new WeakMap<Bank, ReturnType<typeof takeShape>[]>()

export function wildlifeShape(bank: Bank, slot: number) {
  let shapes = measurements.get(bank)
  if (!shapes) {
    const samples = bank.getChannelData(0)
    shapes = Array.from({length: 10}, (_, i) => takeShape(samples, bank.sampleRate, i * 2))
    measurements.set(bank, shapes)
  }
  return shapes[slot]
}

// Selection and battle share each animal's listening history. Keep recent
// takes out of rotation, while retaining a choice even in a small accent bank.
export class WildlifeRotation {
  private history = new Map<number, number[]>()

  choices(animal: number, total: number, accent?: Accent) {
    const recent = this.history.get(animal) ?? []
    const pool = takesFor(animal, total, recent[0], accent)
    const rest = recent.filter(take => pool.includes(take)).slice(0, Math.min(7, Math.floor(pool.length / 2)))
    return pool.filter(take => !rest.includes(take))
  }

  // Loading can be superseded by a scene change. Record only audible starts.
  played(animal: number, take: number) {
    const earlier = this.history.get(animal) ?? []
    this.history.set(animal, [take, ...earlier.filter(previous => previous !== take)].slice(0, 20))
  }
}
