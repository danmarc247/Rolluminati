import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { performance } from 'node:perf_hooks'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms'
import { act, advance, createGame } from '../src/engine'
import { defaultTray } from '../src/types'
import type { Action, Side, State } from '../src/types'
import type { RoomGuards, RoomMessage as Message } from '../src/room-protocol'

const six = () => .99
const die = (value: number) => () => (value - .5) / 6

function openWager(owner: Side, target: number, inventory?: State['inventory']) {
  const state = createGame([defaultTray, defaultTray], six, inventory)
  state.gems[0].reward = 'wager'
  assert.ok(act(state, owner, { type: 'throw', slot: 0 }))
  const draws = [.99, (target - 6 + .5) / 11, 0]
  advance(state, 10_000, () => draws.shift() ?? assert.fail('Unexpected random draw opening wager'))
  assert.equal(state.wager?.owner, owner)
  assert.equal(state.wager?.turn, owner)
  assert.equal(state.wager?.phase, 'offer')
  assert.equal(state.wager?.target, target)
  assert.deepEqual(state.hp, [100, 100])
  return state
}

test('wager targets include each integer from 6 through 16 and cashing out deals damage without a prize', () => {
  for (let target = 6; target <= 16; target++) {
    const owner: Side = target % 2 === 0 ? 0 : 1
    const rival = owner === 0 ? 1 : 0
    const s = openWager(owner, target)
    assert.equal(act(s, rival, { type: 'cash-out' }), false)
    assert.equal(act(s, owner, { type: 'roll' }), false)
    assert.ok(act(s, owner, { type: 'cash-out' }))
    assert.equal(s.phase, 'play')
    assert.equal(s.hp[owner], 100)
    assert.equal(s.hp[rival], 77)
    assert.equal(s.gems[0].damage, 23)
    assert.deepEqual(s.inventory, [[], []])
    assert.equal(s.events.at(-1)?.kind, 'pass')
  }
})

test('lethal cash-out damage respects Feather before resolving knockout', () => {
  for (const revive of [false, true]) {
    const s = openWager(1, 10, [revive ? ['feather'] : [], []])
    s.hp[0] = 5
    assert.ok(act(s, 1, { type: 'cash-out' }))
    assert.deepEqual(s.hp, [revive ? 10 : 0, 100])
    assert.equal(s.gems[0].damage, 5)
    assert.equal(s.winner, revive ? null : 1)
    assert.equal(s.phase, revive ? 'play' : 'over')
    assert.deepEqual(s.inventory, [[], []])
    assert.equal(s.events.find((event) => event.kind === 'pass')?.side, 1)
  }
})
test('an exact hit pays full segment damage and one item, only once', () => {
  for (const full of [false, true]) {
    const s = openWager(0, 11, full ? [['void', 'feather'], []] : [['void'], []])
    assert.equal(s.wager?.prize, 'potion')
    assert.ok(act(s, 0, { type: 'wager' }))
    assert.equal(act(s, 0, { type: 'hold' }), false)
    assert.equal(act(s, 1, { type: 'roll' }, () => assert.fail('wrong-side roll consumed RNG')), false)
    assert.ok(act(s, 0, { type: 'roll' }, six))
    assert.ok(act(s, 0, { type: 'roll' }, die(5)))
    assert.equal(s.wager, null)
    assert.equal(s.segment, 1)
    assert.deepEqual(s.hp, [100, 77])
    assert.deepEqual(s.inventory[0], full ? ['void', 'feather'] : ['void', 'potion'])
    const paid = structuredClone(s)
    assert.equal(act(s, 0, { type: 'roll' }, () => assert.fail('late roll consumed RNG')), false)
    assert.equal(act(s, 0, { type: 'hold' }), false)
    assert.deepEqual(s, paid)
  }
})

test('holding opens an untimed steal; exceeding the bank within target wins the item without damage', () => {
  const s = openWager(1, 8)
  assert.ok(act(s, 1, { type: 'wager' }))
  assert.ok(act(s, 1, { type: 'roll' }, six))
  assert.ok(act(s, 1, { type: 'hold' }))
  assert.equal(s.wager?.bank, 6)
  assert.equal(s.wager?.phase, 'steal-turn')
  assert.equal(s.wager?.turn, 0)
  assert.deepEqual(s.wager?.ownerRolls, [6])
  assert.equal(act(s, 1, { type: 'roll' }), false)
  assert.equal(act(s, 0, { type: 'hold' }), false)
  const frozen = structuredClone(s)
  advance(s, 120_000)
  assert.deepEqual(s, frozen)
  assert.ok(act(s, 0, { type: 'roll' }, die(4)))
  assert.ok(act(s, 0, { type: 'roll' }, die(3)))
  assert.equal(s.wager, null)
  assert.deepEqual(s.hp, [100, 100])
  assert.deepEqual(s.inventory, [['potion'], []])
  assert.deepEqual(s.events.slice(-2).map(({kind, side}) => [kind, side]), [['stolen', 0], ['prize', 0]])
})

test('a claimant bust passes the item attempt to the other seat with no damage', () => {
  for (const owner of [0, 1] as const) {
    const rival = owner === 0 ? 1 : 0
    const s = openWager(owner, 7)
    assert.ok(act(s, owner, { type: 'wager' }))
    assert.ok(act(s, owner, { type: 'roll' }, six))
    assert.ok(act(s, owner, { type: 'roll' }, six))
    assert.equal(s.segment, 0)
    assert.equal(s.wager?.phase, 'steal-turn')
    assert.equal(s.wager?.turn, rival)
    assert.equal(s.wager?.bank, 0)
    assert.deepEqual(s.wager?.rolls, [])
    assert.deepEqual(s.wager?.ownerRolls, [6, 6])
    assert.deepEqual(s.hp, [100, 100])
    const bust = s.events.at(-1)
    assert.equal(bust?.kind, 'bust')
    assert.equal(bust?.side, owner)
    assert.equal(bust?.amount, 12)
    assert.equal(act(s, owner, { type: 'roll' }), false)
    assert.ok(act(s, rival, { type: 'roll' }, die(4)))
    assert.equal(s.wager?.phase, 'steal-turn')
    assert.ok(act(s, rival, { type: 'roll' }, die(3)))
    assert.equal(s.wager, null)
    assert.equal(s.segment, 1)
    assert.deepEqual(s.hp, [100, 100])
    assert.deepEqual(s.inventory[rival], ['potion'])
    assert.deepEqual(s.inventory[owner], [])
  }
})

test('a third below-target roll opens a steal; both an overshoot and a tie fail it', () => {
  for (const draw of [six, die(2)]) {
    const s = openWager(0, 11)
    assert.ok(act(s, 0, { type: 'wager' }))
    for (let i = 0; i < 3; i++) assert.ok(act(s, 0, { type: 'roll' }, die(2)))
    assert.equal(s.wager?.bank, 6)
    assert.equal(s.wager?.phase, 'steal-turn')
    assert.deepEqual(s.wager?.ownerRolls, [2, 2, 2])
    while (s.wager) assert.ok(act(s, 1, { type: 'roll' }, draw))
    assert.deepEqual(s.hp, [100, 100])
    assert.deepEqual(s.inventory, [[], []])
    assert.equal(s.events.at(-1)?.kind, 'roll')
  }
})
test('a live room admits one guest and pays an authoritative steal after a claimant bust', { timeout: 10_000 }, async t => {
  let now = 0
  let random = .99
  const shuffle = [0, .99, .99, .99, .99]
  t.mock.method(performance, 'now', () => now)
  t.mock.method(Math, 'random', () => shuffle.shift() ?? random)

  const server = createServer()
  const disconnect = attachRooms(server)
  t.after(() => {
    disconnect()
    return new Promise<void>(resolve => server.close(() => resolve()))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `ws://127.0.0.1:${address.port}/rolluminati-room`

  async function connect() {
    const ws = new WebSocket(url)
    const messages: Message[] = []
    let guards: RoomGuards | undefined
    ws.on('message', raw => {
      const message = JSON.parse(raw.toString()) as Message
      if (message.type === 'state') guards = message.guards
      messages.push(message)
    })
    const closed = once(ws, 'close')
    // An open failure is handled by the open promise. Keep the close promise
    // observed even on paths that intentionally leave the socket open.
    void closed.catch(() => {})
    await once(ws, 'open')
    return {
      join: (code?: string) => ws.send(JSON.stringify({ type: 'join', tray: defaultTray, code })),
      action: (action: Action, claimedSide: Side) => {
        assert.ok(guards)
        const { match, round, wager } = guards
        ws.send(JSON.stringify({ type: 'action', action, side: claimedSide, match, round, ifCurrent: wager }))
      },
      messages,
      closed,
    }
  }

  type Client = Awaited<ReturnType<typeof connect>>
  async function waitFor<T extends Message>(peer: Client, predicate: (msg: Message) => msg is T): Promise<T> {
    for (let attempt = 0; attempt < 200; attempt++) {
      const match = peer.messages.find(predicate)
      if (match) return match
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    assert.fail('Timed out waiting for an authoritative room message')
  }

  const [host, guestA, guestB] = await Promise.all([connect(), connect(), connect()])
  host.join()
  const room = await waitFor(host, msg => msg.type === 'room')
  guestA.join(room.code)
  guestB.join(room.code)
  const { guest, close } = await Promise.race([
    guestA.closed.then(close => ({ guest: guestB, close })),
    guestB.closed.then(close => ({ guest: guestA, close })),
  ])
  const [closeCode, reason] = close
  assert.equal(closeCode, 1008)
  assert.match(reason.toString(), /already has two players/)
  const admitted = await waitFor(guest, msg => msg.type === 'room')
  assert.equal(admitted.side, 1)
  assert.equal(admitted.code, room.code)
  await waitFor(host, msg => msg.type === 'start')
  await waitFor(guest, msg => msg.type === 'start')
  now = 3_000
  await waitFor(host, msg => msg.type === 'state')
  host.action({ type: 'throw', slot: 0 }, 1)
  await waitFor(host, (msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.rolling?.side === 0)
  now += 650
  await waitFor(host, (msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.dice.some(die => die.side === 0))

  random = 0
  now = 13_000
  function inWager(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.phase === 'wager'
  }
  const [hostWager, guestWager] = await Promise.all([waitFor(host, inWager), waitFor(guest, inWager)])
  assert.deepEqual(hostWager, guestWager)
  assert.equal(hostWager.state.wager?.owner, 0)
  assert.equal(hostWager.state.wager?.target, 6)

  random = .8
  guest.action({ type: 'wager' }, 0)
  host.action({ type: 'wager' }, 1)
  await waitFor(host, (msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.wager?.phase === 'winner-turn')
  host.action({ type: 'roll' }, 1)
  await waitFor(host, (msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.wager?.rolls.length === 1)
  host.action({ type: 'roll' }, 1)
  function inSteal(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.wager?.phase === 'steal-turn'
  }
  const [hostSteal, guestSteal] = await Promise.all([waitFor(host, inSteal), waitFor(guest, inSteal)])
  assert.deepEqual(hostSteal, guestSteal)
  assert.equal(hostSteal.state.wager?.bank, 0)
  assert.equal(hostSteal.state.wager?.turn, 1)
  assert.deepEqual(hostSteal.state.wager?.ownerRolls, [5, 5])
  assert.equal(hostSteal.state.events.at(-1)?.amount, 10)

  random = .99
  host.action({ type: 'roll' }, 1)
  guest.action({ type: 'roll' }, 0)
  function settled(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.segment === 1 && msg.state.phase === 'play'
  }
  const [hostResult, guestResult] = await Promise.all([waitFor(host, settled), waitFor(guest, settled)])
  assert.deepEqual(hostResult, guestResult)
  assert.deepEqual(hostResult.state.hp, [100, 100])
  assert.deepEqual(hostResult.state.inventory, [[], [hostWager.state.wager?.prize]])
  assert.deepEqual(hostResult.state.events.filter(event => event.kind === 'roll').map(event => event.side), [0, 0, 1])
  assert.equal(hostResult.state.wager, null)

  now += 100
  function afterPayout(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return settled(msg) && msg.state.elapsed >= 10_100
  }
  const later = await waitFor(host, afterPayout)
  assert.deepEqual(later.state.hp, hostResult.state.hp)
  assert.deepEqual(later.state.events, hostResult.state.events)
})
