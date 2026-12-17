import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flightPose, FlightClock } from '../src/flight'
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
