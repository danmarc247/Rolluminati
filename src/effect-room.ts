/** A short stereo room response with no direct impulse. The recording supplies the dry sound. */
export function effectRoomResponse(sampleRate: number, day: boolean, channel: number): Float32Array<ArrayBuffer> {
  const duration = day ? 0.21 : 0.33
  const samples = new Float32Array(Math.round(sampleRate * duration))
  const predelay = day ? 0.023 : 0.034
  let seed = 19371 + channel * 4079
  let diffuse = 0
  let energy = 0
  for (let frame = Math.ceil(predelay * sampleRate); frame < samples.length; frame++) {
    const time = frame / sampleRate - predelay
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    diffuse = (day ? 0.67 : 0.84) * diffuse + (seed / 0x80000000 - 1)
    const attack = Math.min(1, time / 0.033)
    const end = Math.min(1, (samples.length - frame - 1) / (sampleRate * 0.045))
    const value = diffuse * attack * Math.exp(-(day ? 21 : 15) * time) * end
    samples[frame] = value
    energy += value * value
  }
  const scale = 0.66 / Math.sqrt(energy)
  for (let frame = 0; frame < samples.length; frame++) samples[frame] *= scale
  samples[Math.round(sampleRate * (predelay + (channel ? 0.013 : 0.004)))] += 0.2
  samples[Math.round(sampleRate * (predelay + (channel ? 0.032 : 0.049)))] += 0.11
  return samples
}
