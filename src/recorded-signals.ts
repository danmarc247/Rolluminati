// Slot order is shared with scripts/music-signals.py.
const slots = { lowWood: 0, highWood: 1, harp: 2, violin: 3, cello: 4 }
export type SignalInstrument = keyof typeof slots
const tuning = { harp: 65, violin: 64, cello: 55 }
export type PitchedInstrument = keyof typeof tuning
const slotSeconds = 0.64

export function signalRate(instrument: PitchedInstrument, note: number): number {
  return 2 ** ((note - tuning[instrument]) / 12)
}

export function playSignal(
  context: AudioContext,
  bank: AudioBuffer,
  output: AudioNode,
  instrument: SignalInstrument,
  time: number,
  length: number,
  level: number,
  rate = 1,
  onended?: () => void,
  room?: AudioNode,
) {
  const offset = slots[instrument] * slotSeconds
  // Rate changes must never allow the next instrument to leak across a slot.
  const lengthInBuffer = Math.min(length * rate, slotSeconds - 0.02)
  const span = lengthInBuffer / rate
  const source = context.createBufferSource()
  const envelope = context.createGain()
  source.buffer = bank
  source.playbackRate.value = rate
  envelope.gain.setValueAtTime(0, time)
  envelope.gain.linearRampToValueAtTime(level, time + Math.min(0.012, span * 0.24))
  envelope.gain.setValueAtTime(level, time + span * 0.62)
  envelope.gain.linearRampToValueAtTime(0, time + span)
  source.connect(envelope).connect(output)
  if (room) envelope.connect(room)
  source.onended = () => {
    source.disconnect()
    envelope.disconnect()
    onended?.()
  }
  source.start(time, offset, lengthInBuffer)
  return { source, gain: envelope }
}
