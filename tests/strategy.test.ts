import { stealChance } from '../src/steal-odds'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, advance, createCpu, createGame, scores } from '../src/engine'
import { defaultTray } from '../src/types'
import type { Item, Pair, Reward, Side, State } from '../src/types'

const face = (value: number) => () => (value - 0.5) / 6
const six = face(6)
const stableOrder = () => 0.99
const cpuDifficulties = ['normal', 'hard'] as const
const frame = 50

function game(inventory: Pair<Item[]> = [[], []]) {
  return createGame([defaultTray, defaultTray], stableOrder, inventory)
}

function moveReward(state: State, segment: number, reward: Reward): void {
  const prior = state.gems.findIndex((gem) => gem.reward === reward)
  ;[state.gems[segment], state.gems[prior]] = [state.gems[prior], state.gems[segment]]
}

function land(state: State, side: Side, slot: number, value: number): void {
  assert.ok(act(state, side, { type: 'throw', slot }))
  advance(state, state.rolling!.duration, face(value))
}

function offer(owner: Side, inventory?: Pair<Item[]>): State {
  const state = game(inventory)
  moveReward(state, 0, 'wager')
  land(state, owner, 0, 6)
  // A middle-range target still needs at least two rolls.
  const draws = [(11 - 6 + 0.5) / 11, 0]
  advance(state, 10_000 - state.elapsed, () => draws.shift() ?? assert.fail('Unexpected offer draw'))
  assert.equal(state.wager?.owner, owner)
  assert.equal(state.wager?.target, 11)
  assert.equal(state.wager?.damage, 23)
  return state
}

function lastDie(inventory: Pair<Item[]> = [[], []]) {
  const state = game(inventory)
  moveReward(state, 3, 'heal')
  moveReward(state, 4, 'grant-generic')
  moveReward(state, 5, 'wager')
  advance(state, 30_000, six)
  state.spent[1] = state.trays[1].slice(0, -1).map((_, slot) => slot)
  return state
}

function thinkUntil(cpu: ReturnType<typeof createCpu>, state: State, settled: () => boolean): void {
  // Wager turns use wall-clock decision time with combat time held.
  for (let waited = 0; waited < 3500 && !settled(); waited += frame) cpu(state, frame)
  assert.ok(settled(), 'CPU did not make its wager decision within 3.5 seconds')
}

function playFor(state: State, cpu: ReturnType<typeof createCpu>, ms: number, done = () => false): void {
  for (let remaining = ms; remaining > 0 && !done(); remaining -= frame) {
    const delta = Math.min(remaining, frame)
    advance(state, delta, six)
    cpu(state, delta)
  }
}

test('Hard takes a guaranteed lethal Safe Strike instead of risking the wager', () => {
  const state = offer(1)
  state.hp[0] = 23
  const hard = createCpu('hard', () => assert.fail('A guaranteed Safe Strike needs no random draw'))
  thinkUntil(hard, state, () => state.wager?.phase !== 'offer')
  assert.equal(state.phase, 'over')
  assert.equal(state.winner, 1)
  assert.equal(state.gems[0].damage, 23)
  assert.deepEqual(state.inventory[1], [])
  assert.deepEqual(
    state.events.slice(-3).map((event) => event.kind),
    ['hit', 'pass', 'over'],
  )
})

test('Hard takes Safe Strike at full inventory when there is no knockout', () => {
  const state = offer(1, [[], ['feather', 'charm']])
  const hard = createCpu('hard', () => assert.fail('Safe Strike needs no random draw'))
  thinkUntil(hard, state, () => state.wager?.phase !== 'offer')
  assert.equal(state.phase, 'play')
  assert.deepEqual(state.hp, [77, 100])
  assert.deepEqual(state.inventory[1], ['feather', 'charm'])
  assert.deepEqual(
    state.events.slice(-2).map((event) => event.kind),
    ['hit', 'pass'],
  )
})

test('Hard prefers certain damage to the low expected value of a full-strength item wager', () => {
  const state = offer(1)
  const hard = createCpu('hard', () => assert.fail('Safe Strike needs no random draw'))
  thinkUntil(hard, state, () => state.wager?.phase !== 'offer')
  assert.deepEqual(state.hp, [77, 100])
  assert.deepEqual(state.inventory[1], [])
  assert.equal(state.events.at(-1)?.kind, 'pass')
})

for (const difficulty of cpuDifficulties) {
  test(`${difficulty} conserves its tray when an existing lead is secure`, () => {
    const state = game()
    land(state, 1, 0, 6)
    land(state, 0, 0, 1)
    advance(state, 8_000 - state.elapsed, six)
    assert.deepEqual(scores(state), [1, 6])
    assert.deepEqual(state.gems[0].control, [0, 8])
    playFor(
      state,
      createCpu(difficulty, () => 0),
      700,
    )
    assert.deepEqual(state.spent[1], [0])
    assert.equal(state.rolling, null)
  })

  test(`${difficulty} saves a throw when the current enemy lead expires before a reply would land`, () => {
    const state = game()
    moveReward(state, 1, 'grant-random')
    land(state, 0, 0, 6)
    land(state, 1, 0, 2)
    advance(state, 10_200 - state.elapsed, six)
    assert.deepEqual(scores(state), [6, 2])
    assert.equal(state.dice[0]?.expires, 10_650)
    assert.equal(state.dice[1]?.expires, 11_950)
    playFor(
      state,
      createCpu(difficulty, () => 0),
      450,
    )
    assert.deepEqual(state.spent[1], [0])
    assert.deepEqual(scores(state), [0, 2])
  })

  test(`${difficulty} keeps playing when the opponent stays idle`, () => {
    const state = game()
    const cpu = createCpu(difficulty, () => 0)
    // The starter hand has no Generic die. Let a genuinely idle opponent
    // sit through the first throw and its lifetime as well as a fresh gem.
    playFor(state, cpu, 25_000, () => state.spent[1].length >= 2)
    assert.deepEqual(state.spent[0], [])
    assert.ok(state.spent[1].length >= 2, 'CPU stopped contesting the unattended table')
  })

  test(`${difficulty} does not spend a die that would land at or after the round boundary`, () => {
    const state = game()
    moveReward(state, 0, 'wager')
    advance(state, 57_400, six)
    land(state, 0, 0, 6)
    assert.equal(state.elapsed, 58_700)
    assert.deepEqual(scores(state), [6, 0])
    const cpu = createCpu(difficulty, () => 0)
    cpu(state, 350)
    playFor(state, cpu, 1_250)
    assert.equal(state.elapsed, 59_950)
    assert.deepEqual(state.spent[1], [])
    assert.equal(state.rolling, null)
  })

  test(`${difficulty} spends the last scoring window only if it can help against an exhausted rival`, () => {
    const state = game()
    moveReward(state, 5, 'damage')
    state.trays = [Array(8).fill('generic'), Array(8).fill('generic')]
    advance(state, 48_500, six)
    land(state, 1, 0, 1)
    advance(state, 52_700 - state.elapsed, six)
    for (let slot = 0; slot < 3; slot++) land(state, 0, slot, 6)
    advance(state, 58_200 - state.elapsed, six)
    state.spent[0] = state.trays[0].map((_, slot) => slot)
    assert.deepEqual(state.gems[5].control, [4, 4])
    assert.deepEqual(scores(state), [18, 1])

    const open = structuredClone(state)
    open.dice = []
    createCpu(difficulty, () => 0)(open, frame)
    assert.deepEqual(open.spent[1], [0, 1])
    advance(open, 1800, six)
    assert.equal(open.round, 2)
    assert.equal(open.hp[1], 100)

    createCpu(difficulty, () => 0)(state, frame)
    assert.deepEqual(state.spent[1], [0])
    assert.equal(state.rolling, null)
  })

  test(`${difficulty} saves the last die for a grant and throws it when the grant opens`, () => {
    const state = lastDie()
    state.spent[0] = state.trays[0].map((_, slot) => slot)
    const cpu = createCpu(difficulty, () => 0)
    cpu(state, frame)
    assert.equal(Boolean(state.rolling), false, 'the Heal would use the only die before the grant')
    advance(state, 10_000, six)
    cpu(state, frame)
    assert.equal(state.rolling?.side, 1)
    assert.equal(state.rolling?.slot, 7)
    advance(state, 10_000, six)
    assert.equal(state.gems[4].winner, 1)
    assert.equal(state.trays[1][8], 'generic')
    assert.ok(!state.spent[1].includes(8), 'the grant leaves a die for the last Wager')
  })

  test(`${difficulty} uses one die across Heal and an upcoming grant when it can control both`, () => {
    const state = lastDie()
    advance(state, 5200, six)
    const cpu = createCpu(difficulty, () => 0)
    cpu(state, frame)
    assert.equal(state.rolling?.side, 1)
    advance(state, 14_800, six)
    assert.equal(state.gems[3].winner, 1)
    assert.equal(state.gems[4].winner, 1)
  })

  test(`${difficulty} spends the last die to avert a lethal tie instead of saving it for a grant`, () => {
    const state = lastDie()
    state.trays[0][0] = 'generic'
    advance(state, 4900, six)
    land(state, 0, 0, 1)
    advance(state, 37_000 - state.elapsed, six)
    state.gems[3].control = [1, 4]
    state.hp[1] = 4
    const idle = structuredClone(state)
    advance(idle, 3000, six)
    assert.equal(idle.winner, 0)

    createCpu(difficulty, () => 0)(state, frame)
    assert.equal(state.rolling?.side, 1)
    advance(state, 3000, six)
    assert.equal(state.phase, 'play')
    assert.ok(state.hp[1] > 4)
  })

  test(`${difficulty} values the upcoming Wager prize when it has room for one`, () => {
    for (const full of [false, true]) {
      const state = lastDie([[], full ? ['feather', 'feather'] : []])
      moveReward(state, 4, 'damage')
      state.spent[0] = state.trays[0].map((_, slot) => slot)
      advance(state, 3100, six)
      createCpu(difficulty, () => 0)(state, frame)
      assert.equal(state.rolling?.side, full ? 1 : undefined)
    }
  })
}

test('Hard draws randomness only for the actual steal roll', () => {
  const state = offer(0)
  assert.ok(act(state, 0, { type: 'wager' }))
  assert.ok(act(state, 0, { type: 'roll' }, face(5)))
  assert.ok(act(state, 0, { type: 'hold' }))
  assert.equal(state.wager?.bank, 5)
  let draws = 0
  const hard = createCpu('hard', () => {
    draws++
    return six()
  })
  hard(state, 100)
  assert.equal(draws, 0)
  thinkUntil(hard, state, () => !state.wager)
  assert.equal(draws, 1)
  assert.deepEqual(
    state.events.slice(-3).map(({ kind, side, amount }) => [kind, side, amount]),
    [
      ['roll', 1, 6],
      ['stolen', 1, undefined],
      ['prize', 1, undefined],
    ],
  )
  assert.deepEqual(state.hp, [100, 100])
})

for (const difficulty of ['easy', 'normal', 'hard'] as const) {
  test(`${difficulty} avoids emptying the tray in response to an opening rush`, () => {
    const s = game()
    const cpu = createCpu(difficulty, () => 0.5)
    let nextSlot = 0
    // First gem is Damage, both at full HP, so no return die or lethal line.
    assert.equal(s.gems[0].reward, 'damage')
    for (let t = 0; t < 8000; t += 50) {
      if (nextSlot < 8 && act(s, 0, { type: 'throw', slot: nextSlot })) nextSlot++
      advance(s, 50, () => 0.42)
      cpu(s, 50)
    }
    assert.ok(nextSlot >= 5)
    assert.ok(s.spent[1].length <= 2, JSON.stringify(s.spent[1]))
    assert.ok(s.trays[1].length - s.spent[1].length >= 6)
  })
}

test('the CPU cannot see a flight’s unrevealed result and forecasts do not damage real dice', () => {
  const traces = [1, 6].map((value) => {
    const state = game()
    land(state, 1, 3, 2)
    assert.ok(act(state, 0, { type: 'throw', slot: 1 }))
    advance(state, 550, face(value))
    assert.equal(state.rolling!.rolled, value)
    const before = structuredClone(state.dice)
    const cpu = createCpu('hard', () => assert.fail('Forecast drew a random face'))
    cpu(state, 500)
    assert.deepEqual(state.dice, before)
    return state.queue
  })
  assert.deepEqual(traces[0], traces[1])
  assert.equal(traces[0][0]?.element, 'water')
})

// A human six expires just after the fourth sample. The CPU five then
// leads over a smaller human die until the last half-second of the round.
function lastSample(cpuLanding: number, challenger = 1) {
  const state = game()
  moveReward(state, 5, 'heal')
  state.trays = [Array(8).fill('generic'), Array(8).fill('generic')]
  advance(state, 42_700, six)
  land(state, 0, 0, 6)
  advance(state, cpuLanding - 1300 - state.elapsed, six)
  land(state, 1, 0, 5)
  land(state, 0, 1, challenger)
  advance(state, 58_100 - state.elapsed, six)
  state.hp[1] = 4
  assert.deepEqual(state.gems[5].control, [4, 4])
  assert.deepEqual(scores(state), [challenger, 5])
  return state
}

test('Hard covers a lead that expires between landing and the last sample', () => {
  const state = lastSample(49_500)
  const idle = structuredClone(state)
  advance(idle, 1900, six)
  assert.equal(idle.winner, 0)
  assert.deepEqual(idle.gems[5].control, [5, 5])

  createCpu('hard', () => assert.fail('Decision must not draw a face'))(state, 50)
  assert.equal(state.rolling?.side, 1)
  assert.equal(state.rolling?.remain, 1300)
  for (let value = 1; value <= 6; value++) {
    const branch = structuredClone(state)
    advance(branch, 1900, face(value))
    assert.equal(branch.round, 2)
    assert.ok(branch.hp[1] > 4)
  }
})

test('Hard trusts a lead expiring precisely on the final sample', () => {
  const state = lastSample(50_000)
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling, null)
  advance(state, 1900, six)
  assert.equal(state.round, 2)
  assert.ok(state.hp[1] > 4)
})

test('Hard uses its last Void to prevent a lethal one-pip reversal', () => {
  const state = lastSample(49_500)
  state.spent[1] = state.trays[1].map((_, slot) => slot)
  state.inventory[1] = ['void']
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling?.element, 'void')
  advance(state, 1900, six)
  assert.equal(state.round, 2)
  assert.ok(state.hp[1] > 4)
})

test('Hard keeps Void when a regular die covers every last-sample outcome', () => {
  const state = lastSample(49_500)
  state.inventory[1] = ['void']
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling?.element, 'generic')
  assert.deepEqual(state.inventory[1], ['void'])
})

test('Hard keeps Void if the final sample cannot be changed in time', () => {
  const state = lastSample(49_500)
  state.spent[1] = state.trays[1].map((_, slot) => slot)
  state.inventory[1] = ['void']
  advance(state, 600, six)
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling, null)
  assert.deepEqual(state.inventory[1], ['void'])
})

test('Hard reconsiders the same target when a safe hit becomes lethal or a slot fills', () => {
  for (const [hp, full, bet] of [[100, false, true], [2, false, false], [100, true, false], [100, false, true]] as const) {
    const state = offer(1, [['charm', 'void'], full ? ['potion', 'void'] : []])
    Object.assign(state.wager!, { target: 6, damage: 2, prize: 'potion' })
    state.hp[0] = hp
    const cpu = createCpu('hard', () => assert.fail('Evaluating the offer needs no random draw'))
    thinkUntil(cpu, state, () => state.wager?.phase !== 'offer')
    assert.equal(state.wager?.phase === 'winner-turn', bet)
    assert.equal(state.hp[0], bet ? hp : hp - 2)
  }
})

test('Hard clears a lethal final reversal when a low roll would lose the duel', () => {
  for (const challenger of [2, 3, 4]) {
    const state = lastSample(49_500, challenger)
    state.inventory[1] = ['void']
    const gamble = structuredClone(state)
    assert.ok(act(gamble, 1, {type:'throw', slot:1}))
    advance(gamble, 1900, face(1))
    assert.equal(gamble.winner, 0)
    createCpu('hard', () => assert.fail('A defensive decision must not draw a roll'))(state, 50)
    assert.equal(state.rolling?.element, 'void')
    assert.deepEqual(state.spent[1], [0])
    advance(state, 1900, face(1))
    assert.equal(state.round, 2)
    assert.ok(state.hp[1] > 4)
  }
})

test('Hard keeps Void if Charm guarantees the final lead survives', () => {
  const state = lastSample(49_500, 3)
  state.inventory[1] = ['void', 'charm']
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling?.element, 'generic')
  assert.equal(state.charm[1], 3)
  advance(state, 1900, face(1))
  assert.equal(state.round, 2)
  assert.ok(state.hp[1] > 4)
  assert.ok(state.inventory[1].includes('void'))
})

test('Hard keeps Void when one pip of elemental contact guarantees survival', () => {
  const state = lastSample(49_500, 2)
  state.inventory[1] = ['void']
  state.trays[0][1] = 'grass'
  state.dice.find(d => d.side === 0)!.element = 'grass'
  state.trays[1][1] = 'fire'
  createCpu('hard', six)(state, 50)
  assert.equal(state.rolling?.element, 'fire')
  assert.deepEqual(state.inventory[1], ['void'])
  for (let value = 1; value <= 6; value++) {
    const branch = structuredClone(state)
    advance(branch, 1900, face(value))
    assert.equal(branch.round, 2)
    assert.ok(branch.hp[1] > 4)
  }
})

test('RI-013 rolling again never increases steal risk compared with holding', () => {
  // For each legal prefix compare the actual bank given to the opponent
  // on every possible next face. At two rolls remaining, the claimant
  // may hold after the next face. At one roll the engine banks for them.
  let checked = 0
  for (let target = 6; target <= 16; target++) {
    for (let first = 1; first <= 6 && first < target; first++) {
      for (let second = 0; second <= 6 && first + second < target; second++) {
        const s = offer(0)
        s.wager!.target = target
        assert.ok(act(s, 0, {type:'wager'}))
        assert.ok(act(s, 0, {type:'roll'}, face(first)))
        if (second) assert.ok(act(s, 0, {type:'roll'}, face(second)))
        const held = structuredClone(s)
        assert.ok(act(held, 0, {type:'hold'}))
        const bank = held.wager!.bank
        assert.equal(bank, first + second)
        for (let die = 1; die <= 6; die++) {
          const rolled = structuredClone(s)
          assert.ok(act(rolled, 0, {type:'roll'}, face(die)))
          checked++
          if (bank + die === target) {
            assert.equal(rolled.wager, null)
            assert.equal(rolled.hp[1], 77)
            assert.equal(rolled.inventory[0].length, 1)
            continue
          }
          if (rolled.wager?.phase === 'winner-turn') assert.ok(act(rolled, 0, {type:'hold'}))
          assert.equal(rolled.wager?.phase, 'steal-turn')
          assert.equal(rolled.wager.bank, bank + die > target ? 0 : bank + die)
          assert.ok(stealChance(target, rolled.wager.bank) <= stealChance(target, bank))
          assert.deepEqual(rolled.hp, held.hp)
        }
      }
    }
  }
  assert.equal(checked, 2274)
})

test('Hard saves Water when Fire will vanish before scoring but counters on an exact sample', () => {
  for (const delay of [0, 349, 350]) {
    const s = game()
    moveReward(s, 0, 'heal')
    moveReward(s, 1, 'damage')
    s.trays = [Array(8).fill('fire'), ['water', ...Array(7).fill('ground')]]
    advance(s, delay, six)
    land(s, 0, 0, 6)
    assert.equal(s.dice[0].expires, 10650 + delay)
    advance(s, 9150 - s.elapsed, six)
    createCpu('hard', six)(s, 50)
    assert.equal(s.rolling?.element, delay === 350 ? 'water' : 'ground')
    advance(s, 1850, six)
    assert.deepEqual(s.gems[1].control, [0, 1])
  }
})

test('Hard still avoids a hit from a Fire die that expires before scoring', () => {
  const s = game()
  moveReward(s, 0, 'heal')
  moveReward(s, 1, 'damage')
  s.trays = [['fire', ...Array(7).fill('water')], ['ground', ...Array(7).fill('grass')]]
  land(s, 0, 0, 6)
  advance(s, 9150 - s.elapsed, six)
  const alternative = structuredClone(s)
  land(alternative, 1, 1, 1)
  advance(alternative, 550, six)
  assert.deepEqual(alternative.gems[1].control, [0, 0])
  createCpu('hard', six)(s, 50)
  assert.equal(s.rolling?.element, 'ground')
  advance(s, 1850, face(1))
  assert.deepEqual(s.gems[1].control, [0, 1])
})

test('Hard limits a lost gem with Void when a weak last roll would be fatal', () => {
  for (const pips of [1, 2, 3]) {
    const s = game([[], ['void']])
    moveReward(s, 0, 'damage')
    s.hp[1] = 15
    s.trays[1][0] = 'generic'
    s.spent[1] = [1, 2, 3, 4, 5, 6, 7]
    land(s, 0, 0, pips)
    advance(s, 6200 - s.elapsed, six)
    const gamble = structuredClone(s)
    act(gamble, 1, { type: 'throw', slot: 0 })
    advance(gamble, 3800, face(1))
    assert.equal(gamble.winner, pips > 1 ? 0 : null)
    createCpu('hard', six)(s, frame)
    assert.equal(s.rolling?.element, pips > 1 ? 'void' : 'generic')
    advance(s, 3800, face(1))
    assert.equal(s.gems[0].winner, 0)
    assert.equal(s.hp[1], 1)
    assert.equal(s.inventory[1].includes('void'), pips === 1)
  }
})
