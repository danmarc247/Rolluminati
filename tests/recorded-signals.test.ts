import assert from 'node:assert/strict'
import { test } from 'node:test'
import { playSignal, signalRate } from '../src/recorded-signals'

test('recorded signals transpose within their own sprite slot and taper their endings', () => {
  const commands: unknown[][] = []
  const buffer = {} as AudioBuffer
  const source = {
    buffer: null as AudioBuffer | null,
    playbackRate: { value: 1 },
    connect: () => envelope,
    start: (...args: number[]) => commands.push(['start', ...args]),
    disconnect: () => commands.push(['disconnect source']),
    onended: () => {},
  }
  const output = {} as AudioNode
  const envelope = {
    gain: {
      setValueAtTime: (...args: number[]) => commands.push(['set', ...args]),
      linearRampToValueAtTime: (...args: number[]) => commands.push(['ramp', ...args]),
    },
    connect(node: AudioNode) {
      assert.equal(node, output)
    },
    disconnect: () => commands.push(['disconnect envelope']),
  }
  const context = {
    createBufferSource: () => source,
    createGain: () => envelope,
  } as unknown as AudioContext
  const rate = signalRate('harp', 77)
  assert.equal(rate, 2)
  playSignal(context, buffer, output, 'harp', 1, 0.6, 0.2, rate, () => commands.push(['finished']))
  assert.equal(source.buffer, buffer)
  assert.equal(source.playbackRate.value, 2)
  assert.deepEqual(commands[0], ['set', 0, 1])
  assert.deepEqual(commands[3], ['ramp', 0, 1.31])
  assert.deepEqual(commands[4], ['start', 1, 1.28, 0.62])
  source.onended()
  assert.deepEqual(commands.slice(-3), [['disconnect source'], ['disconnect envelope'], ['finished']])
})

test('the keyed samples match their source registers', () => {
  assert.equal(signalRate('harp', 65), 1)
  assert.equal(signalRate('violin', 64), 1)
  assert.equal(signalRate('cello', 43), 0.5)
})

test('the shipped recorded bridges, secondary cues and violin identify their source recordings', async () => {
  const { readFile } = await import('node:fs/promises')
  const sources = [
    ['daybreak', /Salamander Grand Piano V3.*VSCO 2 CE/],
    ['eclipse', /Salamander Grand Piano V3.*VSCO 2 CE/],
    ['click-takes', /VSCO 2 CE.*log drum/],
    ['day-click-takes', /VSCO 2 CE.*log drum/],
    ['throw-takes', /Casino Audio.*dice throws/],
    ['day-throw-takes', /Casino Audio.*dice throws/],
    ['ambience-night-4', /dsp9000.*senorstudy.*VSCO 2 CE/],
    ['ambience-day-6', /VSCO 2 CE.*harp.*bell/],
    ['moonlight-strings', /VSCO 2 Community Edition solo violin/],
  ] as const
  await Promise.all(sources.map(async ([name, provenance]) => {
    const file = await readFile(new URL(`../public/audio/${name}.mp3`, import.meta.url))
    assert.ok(file.length > 1024, `${name} has no audio body`)
    assert.match(file.subarray(0, 512).toString('utf8'), provenance, name)
  }))
})
