import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stealChance } from '../src/steal-odds'

test('cold and warm CPU steal forecasts match every three-die sequence for each target and bank', () => {
  const cases = []
  for (let target = 6; target <= 16; target++) {
    for (let bank = 0; bank < target; bank++) {
      let wins = 0
      for (let a = 1; a <= 6; a++) {
        for (let b = 1; b <= 6; b++) {
          for (let c = 1; c <= 6; c++) {
            const scores = [a, a + b, a + b + c]
            if (bank === 0 ? scores.includes(target) : scores.some(n => n > bank && n <= target)) wins++
          }
        }
      }
      cases.push({ target, bank, expected: wins / 216 })
    }
  }
  for (const { target, bank, expected } of [...cases, ...cases.reverse()]) {
    assert.ok(Math.abs(stealChance(target, bank) - expected) < 1e-12, JSON.stringify({ target, bank }))
  }
})
