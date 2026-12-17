import assert from 'node:assert/strict'
import { test } from 'node:test'
import { castMotion, deliveries, flightPose, FlightClock } from '../src/flight'
import { flightDuration, openingRollDuration, standardRollDuration } from '../src/types'

test('flight and reveal share the two V1 deadlines', () => {
  assert.equal(flightDuration(openingRollDuration), 500)
  assert.equal(flightDuration(standardRollDuration), 800)
})

test('three shrinking ballistic arcs land on felt and shed angular momentum without snapping', () => {
  const edges = [0, 0.575, 0.861, 1]
  let previousHeight = Infinity
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1],
      b = edges[i]
    const peak = flightPose((a + b) / 2).height
    assert.ok(peak > 0 && peak < previousHeight)
    previousHeight = peak
    assert.equal(flightPose(b).height, 0)
    if (i === 3) continue
    for (const key of ['height', 'rotation', 'rock', 'along', 'across'] as const) {
      assert.ok(Math.abs(flightPose(b - 0.000001)[key] - flightPose(b + 0.000001)[key]) < 0.00002, key)
    }
  }
  for (const ms of [500, 800]) {
    let previous = flightPose(0)
    for (let i = 1; i <= ms; i++) {
      const pose = flightPose(i / ms)
      assert.ok(pose.height >= 0 && pose.height <= 1)
      assert.ok(pose.along <= previous.along && pose.rotation <= previous.rotation)
      previous = pose
    }
    const beforeRest = flightPose(1 - 1 / ms)
    assert.ok(beforeRest.along < 0.00005 && beforeRest.rotation < 0.00005)
    assert.equal(previous.rotation, 0)
    assert.equal(previous.along, 0)
    assert.equal(previous.across, 0)
    assert.ok(Math.abs(previous.rock) < 1e-10)
  }
})

test('a resumed three-dimensional throw loses no flight time during holds or repeated pause notifications', () => {
  const clock = new FlightClock()
  clock.hold(true, 12)
  const born = clock.read(50) - 100
  clock.hold(true, 700)
  assert.equal(clock.read(3000) - born, 100)
  clock.hold(false, 3012)
  assert.equal(clock.read(3112) - born, 200)
  clock.hold(true, 3112)
  clock.hold(false, 3200)
  clock.hold(false, 3521)
  assert.equal(clock.read(3800) - born, 800)
  assert.equal(clock.held, false)
})

test('motion varies by roll without gameplay RNG, losing energy through contacts and finishing at rest', () => {
  const arcs = new Set<number>()
  for (const side of [0, 1])
    for (let slot = 0; slot < 11; slot++)
      for (let face = 1; face <= 6; face++) {
        const motion = castMotion(slot, face, side, 2)
        assert.deepEqual(motion, castMotion(slot, face, side, 2))
        assert.notEqual(motion.first, castMotion(slot, face, side, 3).first)
        arcs.add(motion.first)
        const { first, second } = motion
        assert.ok(first > 0.53 && first < second && second < 1)
        assert.equal(flightPose(first, motion).height, 0)
        assert.equal(flightPose(second, motion).height, 0)
        const peaks = [first / 2, (first + second) / 2, (second + 1) / 2].map(
          (t) => flightPose(t, motion).height,
        )
        assert.ok(peaks[0] > peaks[1] && peaks[1] > peaks[2] && peaks[2] > 0)
        for (const contact of [first, second, 1]) {
          const after = flightPose(Math.min(1, contact + 1e-6), motion)
          const before = flightPose(contact - 1e-6, motion)
          for (const key of ['height', 'rotation', 'rock', 'along', 'across'] as const) {
            assert.ok(Math.abs(after[key] - before[key]) < 0.00002)
          }
        }
        const finish = flightPose(0.9999, motion)
        assert.ok(finish.rotation < 0.000001 && finish.height < 0.000001)
      }
  assert.equal(arcs.size, 132)
})

test('each bag has five visibly distinct throws without repeats even across the seam', () => {
  for (const rng of [
    () => 0,
    () => 0.999,
    (() => {
      let i = 0
      return () => (i++ % 17) / 17
    })(),
  ]) {
    const draw = deliveries(rng)
    let last = ''
    for (let i = 0; i < 30; i++) {
      const bag = new Set<string>()
      const heights = new Set<number>()
      for (let j = 0; j < 5; j++) {
        const kind = draw()
        assert.notEqual(kind, last)
        last = kind
        bag.add(kind)
        const cast = castMotion(0, 6, 0, 1, kind)
        heights.add(Math.round(cast.lift * 10))
        assert.ok(cast.first > 0.52 && cast.second < 1)
        const final = flightPose(1, cast)
        for (const v of Object.values(final)) assert.ok(Math.abs(v) < 1e-10)
      }
      assert.equal(heights.size, 5)
      assert.deepEqual([...bag].sort(), ['hook', 'lob', 'skim', 'sweep', 'tumble'])
    }
  }
})
