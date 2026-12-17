import test from 'node:test'
import assert from 'node:assert/strict'
import { Chamber, calls, slotSeconds, reelCount } from '../src/chimes'

test('all sampled event phrases address three disjoint takes in the five reels', () => {
  const bank = new Chamber()
  const heard = new Set<string>()
  let time = 0
  for (const name of calls) {
    for (let i = 0; i < 3; i++) {
      const result = bank.cue(name, ++time, () => 0)
      assert.ok(result)
      const {reel, offset} = result
      assert.ok(reel >= 1 && reel <= reelCount)
      assert.ok(offset >= 0 && offset < slotSeconds * 12)
      heard.add(reel + '/' + offset)
    }
  }
  assert.equal(heard.size, reelCount * 12)
})

test('rapid changes of control share a cooldown but a simultaneous hit is audible', () => {
  const bank = new Chamber()
  assert.ok(bank.cue('lead', 0)!.pan < 0)
  assert.equal(bank.cue('tie', .04), undefined)
  assert.equal(bank.cue('rival', .67), undefined)
  assert.ok(bank.cue('rival', .69)!.pan > 0)
  assert.ok(bank.cue('strike', .69))
  assert.equal(bank.cue('strike', .82), undefined)
  assert.ok(bank.cue('double', .82))
})

