import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { act, advance, beats, counterTarget, createGame, queueFull, scores } from '../src/engine'
import { defaultTray, elements, rewards, traySize } from '../src/types'
import type { Element, Pair, Side } from '../src/types'

const zero = () => 0
const six = () => .99
const setup = (trays: Pair<Element[]> = [defaultTray, defaultTray]) => createGame(trays, six)

test('the five elemental counters form a single directed cycle; Generic has no matchups', () => {
  const cycle = elements.slice(0, -1)
  cycle.forEach((element, index) => {
    assert.deepEqual(elements.filter(target => beats(element, target)), [cycle[(index + 1) % cycle.length]])
  })
  assert.ok(elements.every(element => !beats('generic', element) && !beats(element, 'generic')))
})

test('one die of each gem type is shuffled into every round', () => {
  for (const rng of [six, zero, () => .5]) {
    const s = createGame([defaultTray, defaultTray], rng)
    for (let round = 1; round <= 3; round++) {
      assert.equal(s.round, round)
      assert.deepEqual(s.gems.map(gem => gem.reward).sort(), [...rewards].sort())
      advance(s, 60_000, rng)
    }
  }
})

test('FIFO exposes the opener and standard roll delays and spends slots immediately', () => {
  const s = setup()
  assert.equal(s.trays[0].length, traySize)
  assert.ok(act(s, 0, { type: 'throw', slot: 7 }))
  assert.ok(act(s, 1, { type: 'throw', slot: 4 }))
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }))
  assert.equal(queueFull(s), true)
  assert.equal(act(s, 1, { type: 'throw', slot: 5 }), false)
  assert.equal(act(s, 1, { type: 'throw', slot: 6 }), false)
  assert.equal(act(s, 0, { type: 'throw', slot: 8 }), false)
  assert.deepEqual(s.spent, [[7, 1], [4]])
  assert.deepEqual(s.queue.map(entry => entry.slot), [4, 1])
  assert.equal(s.rolling?.duration, 650)
  advance(s, 149, () => assert.fail('RNG consumed before the reveal'))
  assert.equal(s.rolling?.rolled, null)
  advance(s, 1, six)
  assert.equal(s.rolling?.rolled, 6)
  assert.equal(s.dice.length, 0)
  assert.equal(queueFull(s), false)
  assert.equal(act(s, 1, { type: 'throw', slot: 5 }), true)
  assert.equal(queueFull(s), true)
  advance(s, 500, six)
  assert.equal(s.dice[0].slot, 7)
  assert.equal(s.rolling?.slot, 4)
  assert.equal(s.rolling?.duration, 1300)
  assert.equal(act(s, 1, { type: 'throw', slot: 6 }), false)
  advance(s, 499, () => assert.fail('Standard die revealed before 500ms'))
  assert.equal(s.rolling?.rolled, null)
  advance(s, 1, six)
  assert.equal(act(s, 1, { type: 'throw', slot: 6 }), true)
  advance(s, 800, six)
  assert.equal(s.dice[1].slot, 4)
  assert.equal(s.rolling?.slot, 1)
  advance(s, 10_000, six)
  assert.ok(!s.dice.some(die => die.slot === 7))
  assert.equal(act(s, 0, { type: 'throw', slot: 7 }), false)
})

test('adjacent contacts apply once per attacker, including backward and chain pressure', () => {
  const s = setup([['water', 'water', 'generic', 'water', 'grass'], ['fire', 'fire']])
  function throwDie(side: Side, slot: number) {
    assert.ok(act(s, side, { type: 'throw', slot }))
    advance(s, s.rolling!.duration, six)
  }
  throwDie(1, 0)
  assert.equal(counterTarget(s, 0, 'water')?.side, 1)
  throwDie(0, 0)
  assert.equal(s.dice[0].value, 5)
  assert.equal(counterTarget(s, 0, 'water')?.value, 5)
  throwDie(0, 1)
  assert.equal(s.dice[0].value, 4)
  throwDie(0, 2)
  assert.equal(counterTarget(s, 0, 'water'), undefined)
  throwDie(0, 3)
  assert.equal(s.dice[0].value, 4)
  throwDie(1, 1)
  assert.equal(s.dice.at(-1)?.value, 5, 'existing Water damages the incoming Fire')
  throwDie(0, 4)
  assert.equal(s.dice.at(-1)?.value, 5, 'existing Fire damages incoming Grass')
  assert.deepEqual(scores(s), [29, 9])
})

test('a zero-pip die is removed without freeing its tray slot', () => {
  const s = setup()
  assert.ok(act(s, 0, { type: 'throw', slot: 1 }))
  advance(s, 650, zero)
  assert.ok(act(s, 1, { type: 'throw', slot: 0 }))
  advance(s, 1300, six)
  assert.deepEqual(scores(s), [0, 6])
  assert.deepEqual(s.dice.map(die => die.side), [1])
  assert.equal(act(s, 0, { type: 'throw', slot: 1 }), false)
})

test('potion, charm, queued Void Die and feather retain bounded effects', () => {
  const s = createGame([defaultTray, defaultTray], six, [['charm', 'void'], ['feather', 'potion']])
  assert.equal(act(s, 1, { type: 'use', slot: 0 }), false)
  assert.equal(act(s, 1, { type: 'use', slot: 1 }), false)
  s.hp[1] = 90
  assert.ok(act(s, 1, { type: 'use', slot: 1 }))
  assert.equal(s.hp[1], 100)
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  for (let slot = 0; slot < 3; slot++) assert.ok(act(s, 0, { type: 'throw', slot }))
  advance(s, 150, zero)
  assert.ok(act(s, 0, { type: 'throw', slot: 3 }))
  assert.equal(act(s, 0, { type: 'use', slot: 0 }), false)
  advance(s, 4400, zero)
  assert.deepEqual(s.dice.map(die => die.value), [3, 3, 3, 1])
  assert.ok(act(s, 0, { type: 'use', slot: 0 }))
  assert.equal(s.rolling?.element, 'void')
  advance(s, 1299, zero)
  assert.equal(s.dice.length, 4)
  advance(s, 1, zero)
  assert.equal(s.dice.length, 0)
  assert.equal(s.events.at(-1)?.item, 'void')
  assert.ok(act(s, 0, { type: 'throw', slot: 4 }))
  s.hp[1] = 1
  advance(s, 4150, six)
  assert.deepEqual(s.hp, [100, 10])
  assert.deepEqual(s.inventory[1], [])
  // A second lethal strike must be ordinary damage, since Heal has its own rescue.
  ;[s.gems[1],s.gems[2]] = [s.gems[2],s.gems[1]]
  s.hp[1] = 1
  advance(s, 10_000, six)
  assert.equal(s.phase, 'over')
  assert.equal(s.winner, 0)
  const frozen = structuredClone(s)
  assert.equal(act(s, 1, { type: 'throw', slot: 0 }), false)
  advance(s, 60_000, six)
  assert.deepEqual(s, frozen)
})

test('all 720 shuffles yield 360 equally likely timelines with a usable sixth gem', () => {
  const layouts = new Map<string, number>()
  for (let n = 0; n < 720; n++) {
    let code = n, size = 6
    const s = createGame([defaultTray, defaultTray], () => {
      const index = code % size
      code = Math.floor(code / size)
      return (index + .5) / size--
    })
    assert.equal(size, 1)
    const order = s.gems.map(g => g.reward)
    assert.ok(['damage','wager','heal'].includes(order[5]))
    assert.deepEqual([...order].sort(), [...rewards].sort())
    const key = order.join()
    layouts.set(key, (layouts.get(key) ?? 0) + 1)
  }
  assert.equal(layouts.size, 360)
  assert.ok([...layouts.values()].every(count => count === 2))
})
