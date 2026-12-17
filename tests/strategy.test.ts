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
