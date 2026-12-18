import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stealChance, wagerRollOdds } from '../src/steal-odds'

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

test('claimant forecasts match every remaining roll and fresh steal sequence', () => {
  // Pad finished turns with unused faces so early wins carry their full weight.
  const sequences: number[][] = []
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++)
      for (let c = 1; c <= 6; c++) sequences.push([a, a+b, a+b+c])

  let positions = 0
  for (let target = 6; target <= 16; target++) {
    for (let used = 0; used <= 2; used++) {
      for (let total = used; total <= used * 6 && total < target; total++) {
        let paid = 0
        let stolen = 0
        for (const claimant of sequences) {
          const scores = claimant.slice(0, 3 - used).map(sum => sum + total)
          if (scores.includes(target)) {
            paid++
            continue
          }
          const end = scores.at(-1)!
          for (const opponent of sequences) {
            if (end > target ? opponent.includes(target) : opponent.some(n => n > end && n <= target)) stolen++
          }
        }
        const odds = wagerRollOdds(target, total, used)
        const message = JSON.stringify({target, total, used})
        assert.ok(Math.abs(odds.paid - paid / 216) < 1e-12, message)
        assert.ok(Math.abs(odds.stolen - stolen / (216 * 216)) < 1e-12, message)
        assert.equal(wagerRollOdds(target, total, used), odds)
        positions++
      }
    }
  }
  assert.equal(positions, 169)
})
