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
