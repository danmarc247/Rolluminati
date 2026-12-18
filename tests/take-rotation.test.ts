import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TakeRotation } from '../src/take-rotation'

test('each warm gameplay bank uses every take once before repeating, including across cycles', () => {
  for (const count of [9, 10]) {
    const rotation = new TakeRotation()
    let last = -1
    for (let cycle = 0; cycle < 8; cycle++) {
      const used = new Set<number>()
      for (let n = 0; n < count; n++) {
        const { index, preload } = rotation.next(count, () => true, () => cycle % 2 ? .99 : 0)
        assert.notEqual(index, last)
        assert.equal(preload, index)
        used.add(index)
        last = index
      }
      assert.equal(used.size, count)
    }
  }
})

test('a failed download does not pin the bank to its first recording', () => {
  const rotation = new TakeRotation()
  const ready = new Set<number>()
  const used = new Set<number>()
  for (let n = 0; n < 20; n++) {
    const {index, preload} = rotation.next(9, i => ready.has(i), () => .5)
    if (!n) assert.equal(index, 0)
    else assert.ok(ready.has(index))
    used.add(index)
    ready.add(index)
    if (preload !== 1) ready.add(preload)
  }
  assert.equal(used.size, 8)
  assert.ok(!used.has(1))
})
