import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { performance } from 'node:perf_hooks'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms'
import { defaultTray, openingRollDuration, trayLimit } from '../src/types'
import type { Item, Pair, State } from '../src/types'

type Message =
  | { type: 'room', side: number, code: string }
  | { type: 'start', cast: [number, number] }
  | { type: 'state', state: State, guards: { items: Pair<number>, wager: string | null } }

test('private rooms pair two players and apply only valid actions on the assigned side', { timeout: 10_000 }, async t => {
  let now = 0
  let nextRandom: number[] = []
  t.mock.method(performance, 'now', () => now)
  t.mock.method(Math, 'random', () => nextRandom.shift() ?? .99)
  const server = createServer()
  const disconnectRooms = attachRooms(server)
  t.after(() => {
    disconnectRooms()
    return new Promise<void>(resolve => server.close(() => resolve()))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const url = `ws://127.0.0.1:${address.port}/rolluminati-room`

  async function connect(code?: string, animal?: unknown, inventory?: Item[]) {
    const ws = new WebSocket(url)
    const messages: Message[] = []
    ws.on('message', data => messages.push(JSON.parse(data.toString()) as Message))
    const closed = once(ws, 'close')
    void closed.catch(() => {})
    await once(ws, 'open')
    ws.send(JSON.stringify({
      type: 'join', tray: defaultTray, items: inventory ?? (code === undefined ? ['potion'] : ['void']), code, animal,
    }))
    async function waitFor<T extends Message>(predicate: (message: Message) => message is T): Promise<T> {
      for (let attempt = 0; attempt < 400; attempt++) {
        const match = messages.find(predicate)
        if (match) return match
        await new Promise(resolve => setTimeout(resolve, 10))
      }
      throw new Error('Timed out waiting for a room message')
    }
    return { ws, messages, waitFor, closed }
  }

  const foreign = new WebSocket(url, { origin: 'https://other.invalid' })
  await assert.rejects(once(foreign, 'open'))

  const rejected = new WebSocket(url)
  const lateMessages: unknown[] = []
  rejected.on('message', data => lateMessages.push(JSON.parse(data.toString())))
  const rejectedClose = once(rejected, 'close')
  void rejectedClose.catch(() => {})
  await once(rejected, 'open')
  rejected.send(JSON.stringify({ type: 'join', tray: [] }))
  rejected.send(JSON.stringify({ type: 'join', tray: defaultTray }))
  const [rejectedCode] = await rejectedClose
  assert.equal(rejectedCode, 1008)
  assert.deepEqual(lateMessages, [])

  const host = await connect(undefined, 3)
  const room = await host.waitFor(msg => msg.type === 'room')
  assert.match(room.code, /^[A-HJ-NP-Z2-9]{6}$/)
  assert.equal(room.side, 0)
  assert.deepEqual(host.messages.map(msg => msg.type), ['room'])
  const guest = await connect(room.code.toLowerCase(), 3)
  const guestRoom = await guest.waitFor(msg => msg.type === 'room')
  assert.equal(guestRoom.side, 1)
  assert.equal(guestRoom.code, room.code)
  const [hostStart, guestStart] = await Promise.all([
    host.waitFor(msg => msg.type === 'start'),
    guest.waitFor(msg => msg.type === 'start'),
  ])
  assert.deepEqual(hostStart.cast, [3, 3])
  assert.deepEqual(guestStart.cast, hostStart.cast)

  guest.ws.send(JSON.stringify({ type: 'action', action: { type: 'throw', slot: 1 } }))
  const extra = await connect(room.code)
  const [fullCloseCode, fullReason] = await extra.closed
  assert.equal(fullCloseCode, 1008)
  assert.match(fullReason.toString(), /already has two players/)
  // Put the wager first and leave the Generic grant third in the round.
  nextRandom = [0, .99, .99, .99, .99]
  now = 3000
  const initial = await guest.waitFor(msg => msg.type === 'state')
  assert.deepEqual(initial.state.dice, [])
  assert.deepEqual(initial.state.spent, [[], []])
  assert.deepEqual(initial.state.inventory, [['potion'], ['void']])

  function action(peer: typeof guest, input: object, claimedSide: number, ifCurrent?: string | number | null) {
    peer.ws.send(JSON.stringify({ type: 'action', side: claimedSide, action: input, ifCurrent }))
  }
  async function expectStale(peer: typeof guest, input: object, guard: number | string | null, same: (state: State) => boolean) {
    const start = peer.messages.length
    const pong = once(peer.ws, 'pong')
    action(peer, input, 0, guard)
    peer.ws.ping()
    await pong
    const replies = peer.messages.slice(start).filter(message => message.type === 'state')
    assert.ok(replies.length > 0, 'a stale request resynchronizes the player')
    assert.ok(replies.every(message => same(message.state)), 'a stale request cannot mutate the wager')
  }
  let guards = initial.guards
  async function both(check: (state: State) => boolean) {
    function matches(message: Message): message is Extract<Message, { type: 'state' }> {
      return message.type === 'state' && check(message.state)
    }
    const [hostUpdate, guestUpdate] = await Promise.all([host.waitFor(matches), guest.waitFor(matches)])
    assert.deepEqual(hostUpdate, guestUpdate)
    guards = hostUpdate.guards
    return hostUpdate.state
  }

  action(guest, { type: 'throw', slot: trayLimit }, 0)
  action(guest, { type: 'throw', slot: '7' }, 0)
  action(guest, { type: 'throw', slot: 8 }, 0)
  action(guest, { type: 'use', slot: 2 }, 0)
  action(guest, { type: 'throw', slot: 7 }, 0)
  action(guest, { type: 'throw', slot: 7 }, 0)
  action(guest, { type: 'throw', slot: 0 }, 0)
  const queued = await both(state => state.queue.length === 1)
  assert.deepEqual(queued.spent, [[], [7, 0]])
  assert.deepEqual(queued.queue.map(entry => [entry.side, entry.slot]), [[1, 0]])
  assert.equal(queued.rolling?.slot, 7)
  assert.equal(queued.rolling?.side, 1)
  assert.deepEqual(queued.inventory[1], ['void'])

  now = 3000 + openingRollDuration
  const landed = await both(state => state.dice.length > 0)
  assert.deepEqual(landed.dice.map(die => [die.side, die.slot]), [[1, 7]])
  now = 13000
  nextRandom = [.99, .4, 0]
  const offer = await both(state => state.wager?.phase === 'offer')
  assert.equal(offer.wager?.owner, 1)
  assert.equal(offer.wager?.target, 10)
  const offerGuard = guards.wager
  assert.ok(offerGuard)

  action(host, { type: 'wager' }, 1)
  action(host, { type: 'cash-out' }, 1)
  action(guest, { type: 'wager' }, 0, offerGuard)
  const staked = await both(state => state.wager?.phase === 'winner-turn')
  assert.equal(staked.wager?.turn, 1)
  const firstRollGuard = guards.wager
  assert.ok(firstRollGuard)
  nextRandom = [.55, .99]
  action(host, { type: 'roll' }, 1, firstRollGuard)
  await expectStale(guest, { type: 'roll' }, offerGuard, state => state.wager?.rolls.length === 0)
  action(guest, { type: 'roll' }, 0, firstRollGuard)
  const rolled = await both(state => state.wager?.rolls.length === 1)
  assert.deepEqual(rolled.wager?.rolls, [4])
  assert.notEqual(guards.wager, firstRollGuard)
  await expectStale(guest, { type: 'roll' }, firstRollGuard, state => state.wager?.rolls.length === 1)
  action(guest, { type: 'roll' }, 0, guards.wager)
  const result = await both(state => state.segment === 1 && state.phase === 'play')
  assert.deepEqual(result.inventory[1], ['void', 'potion'])
  assert.deepEqual(result.events.filter(event => event.kind === 'roll').map(event => event.side), [1, 1])
  assert.deepEqual(result.hp, [77, 100])

  now = 22300
  await both(state => state.elapsed === 19300)
  action(guest, { type: 'throw', slot: 1 }, 0)
  await both(state => state.rolling?.slot === 1)
  now = 33000
  const grant = await both(state => state.segment === 3)
  assert.equal(grant.trays[1][8], 'generic')
  action(guest, { type: 'throw', slot: 8 }, 0)
  await both(state => state.rolling?.slot === 8 && state.rolling.side === 1)
  now = 35000
  await both(state => state.dice.some(die => die.slot === 8))

  now = 53000
  await both(state => state.elapsed === 50000)
  // RI-010. Hold a valid input on the sending side across the round boundary.
  now = 62950
  const lastFrame = await both(state => state.elapsed === 59950)
  assert.equal(lastFrame.round, 1)
  assert.equal(lastFrame.spent[1].includes(2), false)
  const delayed = JSON.stringify({ type: 'action', action: {type: 'throw', slot: 2} })
  nextRandom = [0, .99, .99, .99, .99]
  now = 63000
  guest.ws.send(delayed)
  const applied = await both(state => state.round === 2 && state.rolling?.slot === 2)
  assert.deepEqual(applied.spent, [[], [2]])
  now = 73000
  const offered = await both(state => state.round === 2 && state.wager?.phase === 'offer')
  assert.notEqual(guards.wager, offerGuard)
  action(host, { type: 'cash-out' }, 1, guards.wager)
  await expectStale(guest, { type: 'cash-out' }, offerGuard, state => state.wager?.phase === 'offer')
  action(guest, { type: 'cash-out' }, 0, guards.wager)
  const cashed = await both(state => state.round === 2 && state.wager === null && state.segment === 1)
  assert.deepEqual(cashed.inventory[1], ['void', 'potion'])
  assert.equal(cashed.hp[0], offered.hp[0] - offered.wager!.damage)
  assert.equal(cashed.hp[1], offered.hp[1])
  assert.equal(cashed.gems[0].damage, offered.wager!.damage)
  assert.equal(cashed.events.filter(event => event.kind === 'pass').at(-1)?.side, 1)

  guest.ws.close()
  const [endCode, endReason] = await host.closed
  assert.equal(endCode, 1000)
  assert.match(endReason.toString(), /other player left/)

  const invalid = await Promise.all([4, -1, 1.5, '2', null].map(choice => connect(undefined, choice)))
  for (const peer of invalid) {
    const [invalidCode, invalidReason] = await peer.closed
    assert.equal(invalidCode, 1008)
    assert.match(invalidReason.toString(), /valid duelist/)
  }

  for (const [hostChoice, guestChoice, expected] of [
    [undefined, undefined, [0, 1]],
    [2, 1, [2, 1]],
  ] as const) {
    const nextHost = await connect(undefined, hostChoice)
    const nextRoom = await nextHost.waitFor(msg => msg.type === 'room')
    const nextGuest = await connect(nextRoom.code, guestChoice)
    const starts = await Promise.all([
      nextHost.waitFor(msg => msg.type === 'start'),
      nextGuest.waitFor(msg => msg.type === 'start'),
    ])
    for (const start of starts) assert.deepEqual(start.cast, expected)
    nextGuest.ws.close()
    await nextHost.closed
  }

  // Both slots contain the same item. Type matching alone could let a stale
  // request consume the other copy after the first Void compacts the tray.
  const itemHost = await connect(undefined, 0, ['void', 'void'])
  const itemRoom = await itemHost.waitFor(msg => msg.type === 'room')
  const itemGuest = await connect(itemRoom.code, 1)
  await itemGuest.waitFor(msg => msg.type === 'start')
  now += 3000
  const itemsInitial = await itemHost.waitFor(msg => msg.type === 'state')
  const itemGuard = itemsInitial.guards.items[0]
  action(itemHost, { type: 'use', slot: 0 }, 1, itemGuard)
  action(itemHost, { type: 'use', slot: 0 }, 1, itemGuard)
  action(itemHost, { type: 'throw', slot: 0 }, 1)
  const firstItem = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.spent[0].includes(0))
  assert.deepEqual(firstItem.state.inventory[0], ['void'])
  assert.notEqual(firstItem.guards.items[0], itemGuard)
  assert.equal(firstItem.guards.items[1], itemsInitial.guards.items[1])
  action(itemHost, { type: 'use', slot: 0 }, 1, firstItem.guards.items[0])
  const bothItems = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.inventory[0].length === 0)
  assert.equal(bothItems.state.queue.filter(entry => entry.element === 'void').length, 1)
  itemGuest.ws.close()
  await itemHost.closed
})
