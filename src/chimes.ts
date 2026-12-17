// A soft, struck metal idiophone above the sampled foley. The profiles are
// independent for the two rooms. Signed intervals give initiative a direction.
// [first MIDI key, relative pitches, spacing, decay, level, brightness]
type Phrase = readonly [number, readonly number[], number, number, number, number]
const calls = {
  lead: [
    [55, [0, 7], 0.104, 0.4, 0.047, 0.55],
    [62, [0, 4], 0.087, 0.34, 0.044, 0.77],
  ],
  rival: [
    [55, [0, -5], 0.133, 0.43, 0.048, 0.67],
    [66, [0, -4], 0.106, 0.36, 0.046, 0.68],
  ],
  tie: [
    [51, [0, 12], 0.028, 0.24, 0.033, 0.42],
    [57, [0, 12], 0.034, 0.23, 0.033, 0.56],
  ],
  strike: [
    [39, [0, 12], 0.047, 0.72, 0.065, 0.6],
    [50, [0, 7], 0.052, 0.58, 0.064, 0.83],
  ],
  double: [
    [39, [0, 7, 12], 0.115, 0.86, 0.084, 0.88],
    [50, [0, 12, 16], 0.098, 0.74, 0.078, 0.99],
  ],
  draw: [
    [56, [0, -1, -5], 0.097, 0.48, 0.044, 0.38],
    [62, [0, -2, -5], 0.088, 0.45, 0.042, 0.65],
  ],
  full: [
    [51, [0, 7, 12, 15], 0.085, 0.94, 0.068, 0.8],
    [55, [0, 4, 7, 12], 0.084, 0.72, 0.06, 0.98],
  ],
  potion: [
    [60, [0, 3, 7], 0.093, 0.58, 0.049, 0.4],
    [64, [0, 5, 9], 0.095, 0.57, 0.047, 0.64],
  ],
  charm: [
    [63, [0, 7, 12], 0.057, 0.81, 0.053, 0.91],
    [71, [0, 5, 12], 0.053, 0.66, 0.046, 0.94],
  ],
  void: [
    [58, [0, -5, -12], 0.082, 0.55, 0.067, 0.49],
    [62, [0, -7, -12], 0.067, 0.48, 0.062, 0.64],
  ],
  feather: [
    [48, [0, 7, 12, 19], 0.105, 1.05, 0.072, 0.63],
    [55, [0, 7, 12, 16], 0.107, 0.93, 0.062, 0.8],
  ],
  prize: [
    [68, [0, 3, 7], 0.083, 0.69, 0.057, 0.88],
    [69, [0, 4, 9], 0.091, 0.63, 0.055, 0.92],
  ],
  bust: [
    [51, [0, -1, -7], 0.067, 0.38, 0.068, 0.55],
    [57, [0, -2, -7], 0.071, 0.31, 0.06, 0.68],
  ],
  steal: [
    [48, [0, 7, -1], 0.083, 0.46, 0.046, 0.6],
    [55, [0, 5, -2], 0.067, 0.34, 0.044, 0.87],
  ],
  bank: [
    [51, [0, 12, 7], 0.064, 0.54, 0.046, 0.53],
    [57, [0, 7, 4], 0.06, 0.43, 0.047, 0.74],
  ],
  round: [
    [43, [0, 7, 14], 0.17, 1, 0.057, 0.48],
    [50, [0, 7, 16], 0.144, 0.86, 0.052, 0.7],
  ],
  grant: [
    [50, [0, 3, 7, 12], 0.069, 0.49, 0.055, 0.8],
    [60, [0, 7, 12], 0.067, 0.45, 0.056, 0.95],
  ],
  pass: [
    [56, [0, -5, -12], 0.126, 0.4, 0.041, 0.37],
    [69, [0, -4], 0.098, 0.39, 0.042, 0.56],
  ],
  stolen: [
    [63, [0, -2, -7, 0], 0.078, 0.55, 0.062, 0.77],
    [69, [0, -5, 2], 0.067, 0.55, 0.056, 0.89],
  ],
  drain: [
    [56, [0, -12], 0.063, 0.45, 0.05, 0.31],
    [59, [0, -7], 0.054, 0.42, 0.045, 0.53],
  ],
} as const satisfies Record<string, readonly [Phrase, Phrase]>
export type Call = keyof typeof calls

const last = new Map<Call, number>()
let lastLead = -Infinity
export function chime(context: AudioContext, output: GainNode, day: boolean, call: Call, strength: number) {
  const now = context.currentTime
  const soft = call === 'lead' || call === 'rival' || call === 'tie'
  if (now - (last.get(call) ?? -Infinity) < 0.27 || (soft && now - lastLead < 0.68)) return
  last.set(call, now)
  if (soft) lastLead = now
  const [key, intervals, gap, tail, volume, color] = calls[call][Number(day)]
  const level = volume * Math.max(0.2, Math.min(strength, 1.25))
  const pan = context.createStereoPanner()
  pan.pan.value = call === 'lead' ? -0.14 : call === 'rival' ? 0.14 : 0
  const echo = context.createDelay(0.3)
  echo.delayTime.value = day ? 0.073 : 0.115
  const room = context.createGain()
  room.gain.value = day ? 0.089 : 0.14
  pan.connect(output)
  pan.connect(echo).connect(room).connect(output)
  let active = 0
  // Small variations in the partials emulate the felt hitting a different
  // point of the same bar. The pitch stays fixed as the intensity rises.
  const strike = 0.94 + Math.random() * 0.1
  const decay = tail * (0.93 + Math.random() * 0.14)
  const partials = day ? [1, 2.008, 4.14] : [1, 2.01, 3.913]
  intervals.forEach((interval, i) => {
    const start = now + 0.018 + gap * i * strike
    const base = 440 * 2 ** ((key + interval - 69) / 12)
    partials.forEach((ratio, h) => {
      const osc = context.createOscillator()
      const envelope = context.createGain()
      osc.frequency.value = base * ratio
      const peak = level * (1 - 0.12 * i) * [1, 0.26 * color, 0.105 * color][h]
      const end = start + decay / (1 + h * 0.93)
      envelope.gain.setValueAtTime(0, start)
      envelope.gain.linearRampToValueAtTime(peak, start + 0.013 / (h + 1))
      envelope.gain.exponentialRampToValueAtTime(0.00002, end)
      osc.connect(envelope).connect(pan)
      active++
      osc.onended = () => {
        osc.disconnect()
        envelope.disconnect()
        if (--active === 0)
          window.setTimeout(() => {
            pan.disconnect()
            echo.disconnect()
            room.disconnect()
          }, 170)
      }
      osc.start(start)
      osc.stop(end + 0.008)
    })
  })
}
