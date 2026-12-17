import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectRoomResponse } from '../src/effect-room.ts'

test('day and night reflections leave the recorded attack clear and end quietly', () => {
  for (const sampleRate of [44100, 48000]) {
    const day = effectRoomResponse(sampleRate, true, 0)
    const night = effectRoomResponse(sampleRate, false, 0)
    assert.equal(day.length, Math.round(0.21 * sampleRate))
    assert.equal(night.length, Math.round(0.33 * sampleRate))
    for (const [response, predelay] of [[day, 0.023], [night, 0.034]] as const) {
      const first = response.findIndex((value) => value !== 0)
      assert.ok(first / sampleRate >= predelay)
      assert.ok(first / sampleRate < predelay + 0.002)
      const energy = response.reduce((sum, value) => sum + value * value, 0)
      assert.ok(energy > 0.39 && energy < 0.56)
      assert.equal(Math.abs(response[response.length - 1]), 0)
    }
    const right = effectRoomResponse(sampleRate, false, 1)
    assert.notDeepEqual(right, night)
    assert.deepEqual(effectRoomResponse(sampleRate, false, 0), night)
  }
})
