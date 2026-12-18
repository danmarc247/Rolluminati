import { wildlifeTrim } from '../src/wildlife-trim'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WildlifeRotation, takesFor, takeShape, wildlifeShape, wildlifeBaseLevel, wildlifeLevel } from '../src/wildlife'

const quiet = [
  [0, 2, 4, 5, 7, 8, 11, 14, 15, 17],
  [1, 3, 4, 5, 6, 7, 8, 9, 11, 12],
  [0, 2, 4, 6, 8, 10, 12, 14, 16, 18],
  [10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
]

test('all eligible wildlife takes are partitioned by gesture and avoid immediate repeats', () => {
  for (const [animal, quietTakes] of quiet.entries()) {
    const all = Array.from({ length: 20 }, (_, take) => take).filter(take => animal !== 2 || ![9,17].includes(take))
    const marked = all.filter((take) => !quietTakes.includes(take))
    assert.deepEqual(takesFor(animal, 20), all)
    assert.deepEqual(takesFor(animal, 20, undefined, 'quiet'), quietTakes)
    assert.deepEqual(takesFor(animal, 20, undefined, 'marked'), marked)
    for (const last of all) {
      assert.deepEqual(
        takesFor(animal, 20, last),
        all.filter((take) => take !== last),
      )
      assert.deepEqual(
        takesFor(animal, 20, last, 'quiet'),
        quietTakes.filter((take) => take !== last),
      )
      assert.deepEqual(
        takesFor(animal, 20, last, 'marked'),
        marked.filter((take) => take !== last),
      )
    }
  }
})

test('take selection falls back to the available bank when its accent is absent', () => {
  assert.deepEqual(takesFor(3, 10, 1, 'quiet'), [0, 2, 3, 4, 5, 6, 7, 8, 9])
  assert.deepEqual(takesFor(2, 1, undefined, 'marked'), [0])
  assert.deepEqual(takesFor(2, 1, 0, 'marked'), [])
})

test('take centers are relative to the slot and exclude adjacent takes', () => {
  const rate = 8000
  for (const sprites of [0, 1, 2, 3]) {
    for (const bank of [0, 1]) {
      const samples = new Float32Array(20 * rate)
      const centers = Array.from({ length: 10 }, (_, slot) => 100 + 20 * (20 * sprites + 10 * bank + slot))
      for (const [slot, center] of centers.entries()) {
        samples[((2000 * slot + center) * rate) / 1000] = 0.4
      }
      for (const [slot, center] of centers.entries()) {
        assert.ok(Math.abs(takeShape(samples, rate, 2 * slot).centerMs - center) < 1e-8)
      }
    }
  }
  const samples = new Float32Array(6 * rate)
  samples.fill(1, 0, 2 * rate)
  samples.fill(1, 4 * rate)
  assert.deepEqual(takeShape(samples, rate, 2), { centerMs: 0, balance: 1.27 })
})

test('take shape uses an energy-weighted center and caps RMS compensation', () => {
  const rate = 8000
  const samples = new Float32Array(2 * rate)
  samples[rate / 2] = 0.25
  samples[rate * 1.5] = 0.5
  assert.equal(takeShape(samples, rate, 0).centerMs, 1300)
  assert.equal(takeShape(samples.fill(0.001), rate, 0).balance, 1.27)
  assert.equal(takeShape(samples.fill(0.1), rate, 0).balance, 0.8)
  assert.ok(Math.abs(takeShape(samples.fill(0.031), rate, 0).balance - 1) < 1e-6)
})

test('the wildlife lift adds 1.5 dB without changing relative take levels', () => {
  for (const [level, balance] of [[0.46, 1.27], [0.20, 1], [0.115, 0.8]]) {
    const decibels = 20 * Math.log10(wildlifeLevel(level, balance) / (level * balance))
    assert.ok(Math.abs(decibels - 1.5) < 1e-10)
    assert.ok(wildlifeLevel(level, balance) < 1)
  }
})

test('hare trims apply to preview, gestures and whispers without changing other animals', () => {
  for (const level of [.46, .115, .14, .20]) {
    const base = wildlifeLevel(level, .91)
    for (const animal of [0,1,3]) assert.equal(wildlifeLevel(level, .91, animal, 8), base)
    for (const take of takesFor(2, 20)) {
      const db = 20 * Math.log10(wildlifeBaseLevel(level, .91, 2, take) / base)
      assert.ok(Math.abs(db + ([8,10,13].includes(take) ? 6 : 3)) < .001)
    }
  }
})

test('animal previews remember eight distinct starts across scenes and isolate the four species', () => {
  const rotation = new WildlifeRotation()
  for (const animal of [0, 1, 2, 3]) {
    const pool = takesFor(animal, 20)
    assert.deepEqual(rotation.choices(animal, 20), pool)
    for (const take of pool.slice(0, 9)) rotation.played(animal, take)
    assert.deepEqual(rotation.choices(animal, 20), [pool[0], ...pool.slice(9)])
    // An abandoned request must not change the next selection.
    assert.deepEqual(rotation.choices(animal, 20), [pool[0], ...pool.slice(9)])
  }
})

test('gesture takes retain their accent, skip recent previews and never exhaust a single bank', () => {
  for (const animal of [0, 1, 2, 3]) {
    for (const total of [10, 20]) {
      const rotation = new WildlifeRotation()
      let last = -1
      for (let i = 0; i < 80; i++) {
        const accent = i % 3 === 0 ? undefined : i % 3 === 1 ? 'quiet' : 'marked'
        const options = rotation.choices(animal, total, accent)
        assert.ok(options.length)
        assert.ok(options.every(take => takesFor(animal, total, last, accent).includes(take)))
        last = options[i % options.length]
        rotation.played(animal, last)
      }
    }
  }
  const hare = new WildlifeRotation()
  hare.played(2, 0)
  hare.played(2, 1)
  assert.ok(!hare.choices(2, 20, 'quiet').includes(0))
  assert.ok(!hare.choices(2, 20, 'marked').includes(1))
})

test('each decoded wildlife bank is read once and preserves every gain and gesture offset', () => {
  for (const sampleRate of [44100, 48000]) {
    const samples = Float32Array.from({ length: 20 * sampleRate }, (_, i) =>
      (i % 173 - 86) * (1 + Math.floor(i / (2 * sampleRate))) / 8000)
    let reads = 0
    const bank = { sampleRate, getChannelData(channel: number) {
      assert.equal(channel, 0)
      reads++
      return samples
    } }
    for (const slot of [9, 0, 3, 5, 4, 1, 2, 6, 8, 7, 9]) {
      assert.deepEqual(wildlifeShape(bank, slot), takeShape(samples, sampleRate, slot * 2))
    }
    assert.equal(reads, 1)
  }
})

test('all calls retain their take-specific balance at every distance', () => {
  for (const animal of [0,1,2,3]) {
    assert.equal(wildlifeTrim[animal].length, 20)
    for (const take of takesFor(animal, 20)) {
      const trim = wildlifeTrim[animal][take]
      assert.ok(Math.abs(trim) <= 2)
      for (const level of [.46, .115, .14, .20]) {
        const gain = wildlifeLevel(level, 1.27, animal, take)
        assert.ok(gain > 0 && gain < 1)
        const relative = gain / wildlifeBaseLevel(level, 1.27, animal, take)
        assert.ok(Math.abs(20 * Math.log10(relative) - trim) < .001)
      }
    }
  }
  assert.ok(wildlifeLevel(.46, 1, 2, 2) < wildlifeLevel(.46, 1, 2, 6))
})
