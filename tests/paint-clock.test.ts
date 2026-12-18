import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PaintClock } from '../src/paint-clock'

for (const hz of [30, 48, 50, 55, 60, 75, 90, 120, 144]) {
  test('painted highlights keep 30 paints per second at ' + hz + ' Hz', () => {
    const clock = new PaintClock()
    const samples: number[] = []
    for (let frame = 0; frame < hz * 10; frame++) {
      const dt = clock.step(Math.round(frame * 1000 / hz))
      if (dt !== undefined) samples.push(dt)
    }
    assert.equal(samples.length, 300)
    assert.equal(samples[0], 0)
    assert.ok(samples.slice(1).every(dt => dt > 0 && dt <= .05))
  })
}

test('suspended plates wake without a catch-up burst or a jump in simulation time', () => {
  const clock = new PaintClock()
  assert.equal(clock.step(0), 0)
  assert.equal(clock.step(16), undefined)
  assert.equal(clock.step(5000), .05)
  assert.equal(clock.step(5016), undefined)
  clock.reset()
  assert.equal(clock.step(30000), 0)
  assert.equal(clock.step(30033), .033)
})
