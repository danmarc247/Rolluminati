import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { performance } from 'node:perf_hooks'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms'
import { defaultTray, openingRollDuration, standardRollDuration, trayLimit } from '../src/types'
import type { Item, State } from '../src/types'
import type { RoomGuards, RoomMessage as Message } from '../src/room-protocol'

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

  async function connect(code?: string, animal?: unknown, inventory?: Item[], tray = defaultTray) {
    const ws = new WebSocket(url)
    const messages: Message[] = []
    ws.on('message', data => messages.push(JSON.parse(data.toString()) as Message))
    const closed = once(ws, 'close')
    void closed.catch(() => {})
    await once(ws, 'open')
    ws.send(JSON.stringify({
      type: 'join', tray, items: inventory ?? (code === undefined ? ['potion'] : ['void']), code, animal,
    }))
    async function waitFor<T extends Message>(predicate: (message: Message) => message is T, after = 0): Promise<T> {
      for (let attempt = 0; attempt < 400; attempt++) {
        const match = messages.find((message, index): message is T => index >= after && predicate(message))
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

  guest.ws.send(JSON.stringify({ type: 'action', match: 1, round: 1, action: { type: 'throw', slot: 1 } }))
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

  let guards = initial.guards
  function action(
    peer: typeof guest, input: object, claimedSide: number, ifCurrent?: string | number | null,
    { match, round }: RoomGuards = guards,
  ) {
    peer.ws.send(JSON.stringify({ type: 'action', side: claimedSide, action: input, match, round, ifCurrent }))
  }
  async function expectStale(
    peer: typeof guest, input: object, guard: number | string | null | undefined, same: (state: State) => boolean,
    scope = guards,
  ) {
    const start = peer.messages.length
    const pong = once(peer.ws, 'pong')
    action(peer, input, 0, guard, scope)
    peer.ws.ping()
    await pong
    const replies = peer.messages.slice(start).filter(message => message.type === 'state')
    assert.ok(replies.length > 0, 'a stale request resynchronizes the player')
    assert.ok(replies.every(message => same(message.state)), 'a stale request cannot mutate the duel')
  }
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
  const previousRound = guards
  nextRandom = [0, .99, .99, .99, .99]
  now = 63000
  await expectStale(guest, { type: 'throw', slot: 2 }, undefined, state =>
    state.round === 2 && state.spent[1].length === 0, previousRound)
  const reset = await both(state => state.round === 2)
  await expectStale(guest, { type: 'use', slot: 0 }, previousRound.items[1], state =>
    state.round === 2 && state.inventory[1].length === reset.inventory[1].length &&
    state.rolling === null && state.queue.length === 0, previousRound)
  action(guest, { type: 'throw', slot: 2 }, 0)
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

  // Repeated use of a reserved Void cannot queue it twice. Once it lands,
  // a stale request for that slot cannot consume the other copy either.
  const itemHost = await connect(undefined, 0, ['void', 'void'])
  const itemRoom = await itemHost.waitFor(msg => msg.type === 'room')
  const itemGuest = await connect(itemRoom.code, 1)
  await itemGuest.waitFor(msg => msg.type === 'start')
  now += 3000
  const itemsInitial = await itemHost.waitFor(msg => msg.type === 'state')
  const itemGuard = itemsInitial.guards.items[0]
  action(itemHost, { type: 'use', slot: 0 }, 1, itemGuard, itemsInitial.guards)
  action(itemHost, { type: 'use', slot: 0 }, 1, itemGuard, itemsInitial.guards)
  action(itemHost, { type: 'throw', slot: 0 }, 1, undefined, itemsInitial.guards)
  const pendingItem = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.spent[0].includes(0))
  assert.deepEqual(pendingItem.state.inventory[0], ['void', 'void'])
  assert.equal(pendingItem.state.rolling?.itemSlot, 0)
  assert.deepEqual(pendingItem.state.queue.map(entry => entry.element), ['water'])
  assert.equal(pendingItem.guards.items[0], itemGuard)

  now += openingRollDuration
  const firstItem = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.inventory[0].length === 1)
  assert.deepEqual(firstItem.state.inventory[0], ['void'])
  assert.notEqual(firstItem.guards.items[0], itemGuard)
  assert.equal(firstItem.guards.items[1], itemsInitial.guards.items[1])

  const start = itemHost.messages.length
  const pong = once(itemHost.ws, 'pong')
  action(itemHost, { type: 'use', slot: 0 }, 1, itemGuard, firstItem.guards)
  itemHost.ws.ping()
  await pong
  const replies = itemHost.messages.slice(start).filter(message => message.type === 'state')
  assert.ok(replies.length > 0)
  assert.ok(replies.every(message => message.state.queue.length === 0))

  action(itemHost, { type: 'use', slot: 0 }, 1, firstItem.guards.items[0], firstItem.guards)
  const secondPending = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.queue.some(entry => entry.element === 'void'))
  assert.deepEqual(secondPending.state.inventory[0], ['void'])
  now += openingRollDuration + standardRollDuration
  const bothItems = await itemHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.state.inventory[0].length === 0)
  assert.equal(bothItems.state.events.filter(event => event.item === 'void').length, 2)
  itemGuest.ws.close()
  await itemHost.closed

  const genericTray = Array<typeof defaultTray[number]>(8).fill('generic')
  const drawHost = await connect(undefined, 2, ['potion'], genericTray)
  const drawRoom = await drawHost.waitFor(msg => msg.type === 'room')
  const drawGuest = await connect(drawRoom.code, 3, ['charm'], genericTray)
  await drawGuest.waitFor(msg => msg.type === 'start')
  const drawStart = now + 3000
  now = drawStart
  const firstDuel = await drawHost.waitFor(msg => msg.type === 'state')
  assert.equal(firstDuel.state.privateDuel, true)
  // Use only Generic dice so contact cannot interfere with controlled pips.
  const segments = [
    [[0, 0, 6]],
    [[0, 0, 3], [5700, 1, 6]],
    [[0, 1, 6]],
    [[0, 1, 6]],
    [[0, 0, 6]],
    [[0, 0, 3], [3700, 1, 6]],
    [[0, 0, 3], [0, 1, 6]],
    [[0, 1, 3], [3700, 0, 6]],
    [[0, 0, 6]],
    [[0, 1, 6]],
    [[0, 0, 3], [5700, 1, 6]],
    [[1700, 0, 6]],
  ] as const
  const duelists = [drawHost, drawGuest] as const
  for (const [segmentIndex, throws] of segments.entries()) {
    const round = Math.floor(segmentIndex / 6) + 1
    const segmentStart = (segmentIndex % 6) * 10000
    for (const [offset, player, face] of throws) {
      now = drawStart + segmentIndex * 10000 + offset
      const current = await drawHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
        msg.type === 'state' && msg.state.round === round && msg.state.elapsed === segmentStart + offset)
      const slot = current.state.trays[player].findIndex((_, index) => !current.state.spent[player].includes(index))
      const after = drawHost.messages.length
      nextRandom.push((face - .5) / 6)
      action(duelists[player], { type: 'throw', slot }, 1 - player, undefined, current.guards)
      await drawHost.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
        msg.type === 'state' && msg.state.spent[player].includes(slot), after)
    }
  }
  now = drawStart + segments.length * 10000
  function draw(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.phase === 'over'
  }
  const [hostDraw, guestDraw] = await Promise.all(duelists.map(player => player.waitFor(draw)))
  assert.deepEqual(hostDraw, guestDraw)
  assert.deepEqual(hostDraw.state.hp, [0, 0])
  assert.equal(hostDraw.state.winner, null)
  assert.equal(hostDraw.state.events.at(-1)?.side, null)

  function requestRematch(peer: typeof drawHost, match: number) {
    peer.ws.send(JSON.stringify({ type: 'rematch', match }))
  }
  const afterDraw = duelists.map(player => player.messages.length)
  const hostPong = once(drawHost.ws, 'pong')
  requestRematch(drawHost, hostDraw.guards.match)
  requestRematch(drawHost, hostDraw.guards.match)
  drawHost.ws.ping()
  await hostPong
  assert.equal(drawHost.messages.slice(afterDraw[0]).some(msg => msg.type === 'start'), false)
  requestRematch(drawGuest, guestDraw.guards.match)
  const starts = await Promise.all(duelists.map((player, index) =>
    player.waitFor(msg => msg.type === 'start', afterDraw[index])))
  for (const start of starts) assert.deepEqual(start.cast, [2, 3])
  now += 3000
  const replay = await drawGuest.waitFor(msg => msg.type === 'state', afterDraw[1])
  assert.notEqual(replay.guards.match, firstDuel.guards.match)
  assert.equal(replay.state.round, 1)
  assert.equal(replay.state.privateDuel, true)
  assert.deepEqual(replay.state.hp, [100, 100])
  assert.deepEqual(replay.state.trays, [genericTray, genericTray])
  assert.deepEqual(replay.state.inventory, [['potion'], ['charm']])
  await expectStale(drawGuest, { type: 'throw', slot: 0 }, undefined, state =>
    state.spent[1].length === 0, firstDuel.guards)
  action(drawGuest, { type: 'throw', slot: 0 }, 0, undefined, replay.guards)
  await drawGuest.waitFor((msg): msg is Extract<Message, { type: 'state' }> =>
    msg.type === 'state' && msg.guards.match === replay.guards.match && msg.state.spent[1].includes(0))
  drawGuest.ws.close()
  await drawHost.closed
})
