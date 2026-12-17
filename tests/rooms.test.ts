import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { attachRooms } from '../server/rooms'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'

type Message =
  | { type: 'room', side: number, code: string }
  | { type: 'start', cast: [number, number] }
  | { type: 'state', state: State }

test('private rooms pair two players and apply only valid actions on the assigned side', { timeout: 10_000 }, async t => {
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

  async function connect(code?: string, animal?: unknown) {
    const ws = new WebSocket(url)
    const messages: Message[] = []
    ws.on('message', data => messages.push(JSON.parse(data.toString()) as Message))
    const closed = once(ws, 'close')
    void closed.catch(() => {})
    await once(ws, 'open')
    ws.send(JSON.stringify({
      type: 'join', tray: defaultTray, items: code === undefined ? ['potion'] : ['void'], code, animal,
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
  assert.deepEqual(hostStart.cast, [3, 0])
  assert.deepEqual(guestStart.cast, hostStart.cast)

  const extra = await connect(room.code)
  const [fullCloseCode, fullReason] = await extra.closed
  assert.equal(fullCloseCode, 1008)
  assert.match(fullReason.toString(), /already has two players/)
  guest.ws.send(JSON.stringify({ type: 'action', action: { type: 'throw', slot: 1 } }))
  const initial = await guest.waitFor(msg => msg.type === 'state')
  assert.deepEqual(initial.state.dice, [])
  assert.deepEqual(initial.state.inventory, [['potion'], ['void']])

  guest.ws.send(JSON.stringify({ type: 'action', side: 0, action: { type: 'throw', slot: 8 } }))
  guest.ws.send(JSON.stringify({ type: 'action', side: 0, action: { type: 'throw', slot: 7 } }))
  guest.ws.send(JSON.stringify({ type: 'action', action: { type: 'throw', slot: 7 } }))
  function hasDie(msg: Message): msg is Extract<Message, { type: 'state' }> {
    return msg.type === 'state' && msg.state.dice.length > 0
  }
  const [hostUpdate, guestUpdate] = await Promise.all([host.waitFor(hasDie), guest.waitFor(hasDie)])
  assert.deepEqual(hostUpdate, guestUpdate)
  assert.deepEqual(hostUpdate.state.dice.map(die => [die.side, die.slot]), [[1, 7]])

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
})
