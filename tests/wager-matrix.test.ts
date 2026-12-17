import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, advance, createGame } from '../src/engine'
import { defaultTray, type Action, type Side, type State } from '../src/types'

type Turn = 'offer' | 'claim' | 'steal'
type Decision = {
  turn: Turn
  claimant: readonly number[]
  challenger: readonly number[]
}
type Move = 'cash-out' | 'wager' | 'hold' | number
type Payout = 'safe' | 'paid' | 'stolen' | 'missed'

const faces = [1, 2, 3, 4, 5, 6]
const sum = (dice: readonly number[]) => dice.reduce((total, face) => total + face, 0)
const moves = {
  offer: ['cash-out', 'wager'],
  claim: faces,
  steal: faces,
} satisfies Record<Turn, readonly Move[]>

function model(decision: Decision, move: Move, target: number): Decision | Payout {
  if (move === 'cash-out') return 'safe'
  if (move === 'wager') return { ...decision, turn: 'claim' }
  if (move === 'hold') return { ...decision, turn: 'steal' }
  if (decision.turn === 'claim') {
    const claimant = [...decision.claimant, move]
    const total = sum(claimant)
    if (total === target) return 'paid'
    return { ...decision, claimant, turn: total > target || claimant.length === 3 ? 'steal' : 'claim' }
  }
  const challenger = [...decision.challenger, move]
  const total = sum(challenger)
  const bank = sum(decision.claimant)
  const steals = bank > target ? total === target : total > bank && total <= target
  if (steals) return 'stolen'
  return total > target || challenger.length === 3 ? 'missed' : { ...decision, challenger }
}

function openOffer(owner: Side, target: number, inventory?: State['inventory']): State {
  const state = createGame([defaultTray, defaultTray], () => .99, inventory)
  state.gems[0].reward = 'wager'
  // Land between samples four and five for 60% purity (Refined, 11 HP).
  advance(state, 3400)
  assert.ok(act(state, owner, { type: 'throw', slot: 0 }))
  const draws = [.99, (target - 6 + .5) / 11, .75]
  advance(state, 6600, () => draws.shift() ?? assert.fail('Unexpected offer draw'))
  assert.deepEqual(draws, [])
  assert.equal(state.wager?.target, target)
  assert.equal(state.wager?.prize, 'void')
  assert.equal(state.wager?.damage, 11)
  assert.equal(state.gems[0].purity, .6)
  return state
}

function checkActive(state: State, expected: Decision, owner: Side, rival: Side, context: string) {
  assert.equal(state.phase, 'wager', context)
  assert.deepEqual(state.hp, [100, 100], context)
  assert.deepEqual(state.inventory, [[], []], context)
  const wager = state.wager
  assert.ok(wager, context)
  const steal = expected.turn === 'steal'
  assert.equal(wager.owner, owner, context)
  assert.equal(wager.turn, steal ? rival : owner, context)
  assert.equal(wager.phase, { offer: 'offer', claim: 'winner-turn', steal: 'steal-turn' }[expected.turn], context)
  const bank = sum(expected.claimant)
  assert.equal(wager.bank, steal && bank < wager.target ? bank : 0, context)
  assert.deepEqual(wager.rolls, steal ? expected.challenger : expected.claimant, context)
}

function checkPayout(state: State, payout: Payout, owner: Side, rival: Side, context: string) {
  assert.equal(state.wager, null, context)
  assert.equal(state.phase, 'play', context)
  assert.equal(state.segment, 1, context)
  assert.equal(state.elapsed, 10_000, context)
  const damage = payout === 'safe' || payout === 'paid' ? 11 : 0
  assert.equal(state.hp[owner], 100, context)
  assert.equal(state.hp[rival], 100 - damage, context)
  assert.equal(state.gems[0].damage, damage, context)
  assert.deepEqual(state.inventory[owner], payout === 'paid' ? ['void'] : [], context)
  assert.deepEqual(state.inventory[rival], payout === 'stolen' ? ['void'] : [], context)
  const events = state.events.filter(({ kind }) => kind === 'pass' || kind === 'stolen' || kind === 'prize')
  const expectedEvents = {
    safe: [['pass', owner]],
    paid: [['prize', owner]],
    stolen: [['stolen', rival], ['prize', rival]],
    missed: [],
  }[payout]
  assert.deepEqual(events.map(({ kind, side }) => [kind, side]), expectedEvents, context)
}

for (const owner of [0, 1] as const) {
  test(`all reachable wager decisions for seat ${owner + 1}`, () => {
    const rival = owner === 0 ? 1 : 0
    let states = 0
    let actions = 0
    const terminal: Record<Payout, number> = { safe: 0, paid: 0, stolen: 0, missed: 0 }
    for (let target = 6; target <= 16; target++) {
      const visited = new Set<string>()
      walk(openOffer(owner, target), { turn: 'offer', claimant: [], challenger: [] })

      function walk(state: State, expected: Decision) {
        const { turn, claimant, challenger } = expected
        // Future decisions depend on totals and counts. Keep the claimant's
        // original count during a steal for the decision matrix.
        const bank = sum(claimant)
        const key = [turn, claimant.length, bank > target ? 0 : bank, challenger.length, sum(challenger)].join('/')
        const context = `target ${target}, ${key}`
        checkActive(state, expected, owner, rival, context)
        if (visited.has(key)) return
        visited.add(key)
        states++
        const choices: Move[] = [...moves[turn]]
        if (turn === 'claim' && claimant.length) choices.push('hold')
        for (const move of choices) {
          const label = `${context}, move ${move}`
          const next = structuredClone(state)
          const expectedNext = model(expected, move, target)
          const action: Action = typeof move === 'number' ? { type: 'roll' } : { type: move }
          const side = turn === 'steal' ? rival : owner
          let draws = 0
          assert.ok(act(next, side, action, () => {
            draws++
            assert.equal(typeof move, 'number', label)
            return (Number(move) - .5) / 6
          }), label)
          assert.equal(draws, Number(typeof move === 'number'), label)
          actions++
          if (turn === 'claim' && typeof move === 'number' && bank + move > target) {
            assert.deepEqual(next.events.slice(-2).map(({ kind, side, amount }) => [kind, side, amount]),
              [['roll', owner, move], ['bust', owner, bank + move]], label)
          }
          if (expectedNext === 'missed') {
            assert.equal(next.events.at(-1)?.kind, 'roll', label)
          }
          if (typeof expectedNext === 'string') {
            checkPayout(next, expectedNext, owner, rival, label)
            terminal[expectedNext]++
          } else walk(next, expectedNext)
        }
      }
    }
    assert.equal(states, 2973)
    assert.equal(actions, 17_952)
    assert.equal(terminal.safe, 11)
    assert.ok(terminal.paid > 0 && terminal.missed > 0 && terminal.stolen > 0)
  })
}

test('a successful steal closes the wager without an item if the stealer has no room', () => {
  for (const owner of [0, 1] as const) {
    const rival = owner === 0 ? 1 : 0
    const inventory: State['inventory'] = [[], []]
    inventory[rival] = ['charm', 'feather']
    const state = openOffer(owner, 7, inventory)
    assert.ok(act(state, owner, { type: 'wager' }))
    assert.ok(act(state, owner, { type: 'roll' }, () => .99))
    assert.ok(act(state, owner, { type: 'roll' }, () => .99))
    assert.ok(act(state, rival, { type: 'roll' }, () => .99))
    assert.ok(act(state, rival, { type: 'roll' }, () => 0))
    assert.equal(state.wager, null)
    assert.equal(state.events.at(-1)?.kind, 'stolen')
    assert.equal(state.events.at(-1)?.side, rival)
    assert.ok(!state.events.some(({ kind }) => kind === 'prize'))
    assert.deepEqual(state.inventory, inventory)
    assert.deepEqual(state.hp, [100, 100])
  }
})
