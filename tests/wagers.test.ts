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

const six = () => .99
const die = (value: number) => () => (value - .5) / 6

function openWager(owner: Side, target: number, prizeDraw: number) {
  const state = createGame([defaultTray, defaultTray], six)
  assert.ok(act(state, owner, { type: 'throw', slot: 0 }, six))
  const draws = [(target - 6 + .5) / 11, prizeDraw]
  advance(state, 10_000, () => draws.shift() ?? assert.fail('Unexpected random draw opening wager'))
  assert.equal(state.wager?.owner, owner)
  assert.equal(state.wager?.turn, owner)
  assert.equal(state.wager?.target, target)
  return state
}

test('wager targets include each integer from 6 through 16', () => {
  for (let target = 6; target <= 16; target++) {
    openWager(0, target, 0)
  }
})

test('the owner hits the exact target and banks damage once despite repeated claims', () => {
  const state = openWager(0, 11, 0)
  assert.equal(state.wager?.prize, 'damage')
  assert.equal(act(state, 1, { type: 'roll' }, () => assert.fail('Wrong-side roll used RNG')), false)
  assert.ok(act(state, 0, { type: 'roll' }, six))
  assert.equal(state.phase, 'wager')
  assert.deepEqual(state.wager?.rolls, [6])
  assert.ok(act(state, 0, { type: 'roll' }, die(5)))
  assert.equal(state.phase, 'play')
  assert.equal(state.wager, null)
  assert.deepEqual(state.hp, [100, 64])
  assert.equal(state.segment, 1)

  const paid = structuredClone(state)
  for (const side of [0, 1] as const) {
    assert.equal(act(state, side, { type: 'hold' }), false)
    assert.equal(act(state, side, { type: 'roll' }, () => assert.fail('Late roll used RNG')), false)
  }
  assert.deepEqual(state, paid)
})

test('the stealer hits the exact target and receives the single item prize', () => {
  const state = openWager(1, 8, .51)
  assert.equal(state.wager?.prize, 'potion')
  assert.ok(act(state, 1, { type: 'roll' }, six))
  advance(state, 5_000)
  assert.ok(act(state, 1, { type: 'roll' }, six))
  assert.equal(state.wager?.turn, 0)
  assert.equal(state.wager?.left, 8_000)
  assert.deepEqual(state.wager?.rolls, [])
  assert.equal(act(state, 1, { type: 'hold' }), false)
  assert.ok(act(state, 0, { type: 'roll' }, die(4)))
  assert.ok(act(state, 0, { type: 'roll' }, die(4)))
  assert.equal(state.wager, null)
  assert.equal(state.segment, 1)
  assert.deepEqual(state.hp, [86, 100])
  assert.deepEqual(state.inventory, [['potion'], []])
  assert.equal(act(state, 0, { type: 'hold' }), false)
  assert.equal(state.events.filter(event => event.kind === 'prize').length, 1)
})

test('if both players bust, play resumes without damage payout or an item', () => {
  for (const prizeDraw of [0, .51]) {
    const state = openWager(0, 7, prizeDraw)
    const hpAfterGem = [...state.hp]
    for (const side of [0, 1] as const) {
      assert.ok(act(state, side, { type: 'roll' }, six))
      assert.ok(act(state, side, { type: 'roll' }, six))
    }
    assert.equal(state.phase, 'play')
    assert.equal(state.wager, null)
    assert.equal(state.segment, 1)
    assert.deepEqual(state.hp, hpAfterGem)
    assert.deepEqual(state.inventory, [[], []])
    assert.deepEqual(state.events.filter(event => event.kind === 'bust').map(event => event.side), [0, 1])
    assert.equal(state.events.some(event => event.kind === 'prize'), false)
  }
})

test('zero-roll timeouts pay nothing on either the owner or stealer turn', () => {
  for (const steal of [false, true]) {
    const state = openWager(0, 7, .51)
    if (steal) {
      assert.ok(act(state, 0, { type: 'roll' }, six))
      assert.ok(act(state, 0, { type: 'roll' }, six))
    }
    const turn = steal ? 1 : 0
    const hpAfterGem = [...state.hp]
    assert.equal(act(state, turn, { type: 'hold' }), false)
    advance(state, 7_999)
    assert.equal(state.wager?.turn, turn)
    assert.equal(state.wager?.left, 1)
    advance(state, 1)
    assert.equal(state.wager, null)
    assert.equal(state.segment, 1)
    assert.deepEqual(state.hp, hpAfterGem)
    assert.deepEqual(state.inventory, [[], []])
    assert.equal(state.events.some(event => event.kind === 'prize'), false)
  }
})

type Message =
  | { type: 'room', side: Side, code: string }
  | { type: 'start' }
  | { type: 'state', state: State }

test('a live room admits one simultaneous guest and pays one authoritative claimant', { timeout: 10_000 }, async t => {
  let now = 0
  let random = .99
  t.mock.method(performance, 'now', () => now)
  t.mock.method(Math, 'random', () => random)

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
    ws.on('message', raw => messages.push(JSON.parse(raw.toString()) as Message))
    const closed = once(ws, 'close')
    // An open failure is handled by the open promise. Keep the close promise
    // observed even on paths that intentionally leave the socket open.
    void closed.catch(() => {})
    await once(ws, 'open')
    return {
      join: (code?: string) => ws.send(JSON.stringify({ type: 'join', tray: defaultTray, code })),
      action: (action: Action, claimedSide: Side) => ws.send(JSON.stringify({ type: 'action', action, side: claimedSide })),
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

  random = .99
  guest.action({ type: 'roll' }, 0)
  host.action({ type: 'roll' }, 1)
  guest.action({ type: 'hold' }, 0)
  host.action({ type: 'roll' }, 1)
  function settled(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.segment === 1 && msg.state.phase === 'play'
  }
  const [hostResult, guestResult] = await Promise.all([waitFor(host, settled), waitFor(guest, settled)])
  assert.deepEqual(hostResult, guestResult)
  assert.deepEqual(hostResult.state.hp, [100, 64])
  assert.deepEqual(hostResult.state.events.filter(event => event.kind === 'roll').map(event => event.side), [0])
  assert.equal(hostResult.state.wager, null)

  now += 100
  function afterPayout(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return settled(msg) && msg.state.elapsed >= 10_100
  }
  const later = await waitFor(host, afterPayout)
  assert.deepEqual(later.state.hp, hostResult.state.hp)
  assert.deepEqual(later.state.events, hostResult.state.events)
})
