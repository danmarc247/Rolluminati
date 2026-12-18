import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lastDiePractice } from '../src/last-die'

test('the same five wins Heal or replenishes the hand depending on timing', () => {
  const [early, spent] = lastDiePractice(false)
  const [wait, saved] = lastDiePractice(true)
  assert.deepEqual(early, { hp:79, ready:0, owner:0, damage:21 })
  assert.equal(spent.hp, early.hp - spent.damage)
  assert.equal(spent.owner, 1)
  assert.equal(spent.ready, 0)
  assert.equal(wait.owner, null)
  assert.equal(saved.owner, 0)
  assert.equal(saved.ready, 1)
  assert.equal(saved.hp, 65)
  assert.ok(saved.hp > spent.hp)
})
