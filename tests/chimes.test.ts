import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Chamber } from '../src/chimes'

test('only scheduled playback contributes to chamber headroom', () => {
  const chamber = new Chamber()
  assert.ok(chamber.cue('lead', 0, () => 0))
  assert.ok(chamber.cue('strike', 0, () => 0))
  assert.equal(chamber.playbackGain(0.1, 1), 1)
  const overlap = chamber.playbackGain(0.1, 1)
  assert.ok(overlap > 0.75 && overlap < 0.8)
  assert.equal(chamber.playbackGain(0.9, 1), 1)
})

test('separated attacks get more room while layered accents retain a clear floor', () => {
  const simultaneous = new Chamber()
  const staggered = new Chamber()
  assert.equal(simultaneous.playbackGain(0, 9), 1.25)
  assert.equal(staggered.playbackGain(0, 9), 1.25)
  const tight = simultaneous.playbackGain(0, 0.8)
  const open = staggered.playbackGain(0.5, 0.8)
  assert.ok(tight < open && open < 0.8)
  const gains = Array.from({ length: 10 }, () => simultaneous.playbackGain(0, 1))
  assert.ok(gains.every((gain) => gain >= 0.62 && gain < 1))
  assert.equal(simultaneous.playbackGain(2, 0.1), 0.2)
})
