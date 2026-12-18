// A steal always starts with three fresh rolls. The same target and bank
// recur throughout the decision tree, regardless of inventory or HP.
// Cache only those probabilities, never the value of a prize or a move.
const stealOdds = new Map<number, number[]>()
export function stealChance(target: number, bank: number): number {
  let odds = stealOdds.get(target)
  if (!odds) {
    odds = []
    stealOdds.set(target, odds)
  }
  return odds[bank] ??= chance(0, 0)

  function chance(total: number, rolls: number): number {
    if (total > target) return 0
    if (bank === 0 ? total === target : total > bank) return 1
    if (rolls === 3) return 0
    let expected = 0
    for (let die = 1; die <= 6; die++) expected += chance(total + die, rolls + 1) / 6
    return expected
  }
}

// RI-013: every steal that succeeds after another roll would also
// succeed against the old bank. Continuing therefore weakly dominates
// holding. Cache the two probabilities, never HP or item valuations.
type Odds = { readonly paid: number; readonly stolen: number }
const forecasts = new Map<number, Odds[][]>()
export function wagerRollOdds(target: number, total: number, used: number): Odds {
  let byTurn = forecasts.get(target)
  if (!byTurn) {
    byTurn = [[], [], []]
    forecasts.set(target, byTurn)
  }
  const row = byTurn[used]
  if (row[total]) return row[total]
  let paid = 0
  let stolen = 0
  for (let face = 1; face <= 6; face++) {
    const next = total + face
    if (next === target) paid++
    else if (next > target) stolen += stealChance(target, 0)
    else if (used === 2) stolen += stealChance(target, next)
    else {
      const later = wagerRollOdds(target, next, used + 1)
      paid += later.paid
      stolen += later.stolen
    }
  }
  return row[total] = {paid: paid / 6, stolen: stolen / 6}
}
