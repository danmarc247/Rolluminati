import { randomInt } from 'node:crypto'
import type { Server } from 'node:http'
import { performance } from 'node:perf_hooks'
import { WebSocket, WebSocketServer } from 'ws'
import { act, advance, createGame } from '../src/engine.ts'
import { elements, items, trayLimit, traySize } from '../src/types.ts'
import type { Action, Element, Item, Pair, Side, State } from '../src/types.ts'
import type { RoomMessage } from '../src/room-protocol.ts'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const codeLength = 6
const maxRooms = 128
const lobbyLifetime = 15 * 60_000
const matchLifetime = 60 * 60_000
const resultLifetime = 2 * 60_000
const countdown = 3_000
const tickInterval = 50
const animalCount = 4

type Peer = {
  ws: WebSocket
  tray: Element[]
  inventory: Item[]
  animal: number
  side: Side
  lastPong: number
  rateWindow: number
  messages: number
  room?: Room
}

type Room = {
  code: string
  host: Peer
  guest?: Peer
  expires: number
  startsAt?: number
  lastTick: number
  match: number
  rematch: Pair<boolean>
  inventories: Pair<{ key: string, revision: number }>
  state?: State
}

function readTray(value: unknown): Element[] | undefined {
  if (!Array.isArray(value) || value.length !== traySize) return
  if (value.every(die => elements.includes(die))) return value as Element[]
}

function readAction(value: unknown): Action | undefined {
  if (typeof value !== 'object' || value === null || !('type' in value)) return
  if (value.type === 'roll' || value.type === 'hold' || value.type === 'cash-out' || value.type === 'wager') {
    return { type: value.type }
  }
  if ((value.type === 'throw' || value.type === 'use') && 'slot' in value && typeof value.slot === 'number' &&
      Number.isInteger(value.slot) && value.slot >= 0 && value.slot < (value.type === 'throw' ? trayLimit : 2)) {
    return { type: value.type, slot: value.slot }
  }
}

function refreshInventories(room: Room) {
  const state = room.state
  if (!state) return
  room.inventories.forEach((previous, side) => {
    const key = state.round + ':' + state.inventory[side].join(',')
    if (previous.key !== key) {
      previous.key = key
      previous.revision++
    }
  })
}

function wagerIdentity(state: State) {
  const { wager, round, segment } = state
  return wager ? [round, segment, wager.phase, wager.turn, wager.rolls.length].join(':') : null
}

function send(ws: WebSocket, message: RoomMessage) {
  if (ws.readyState !== WebSocket.OPEN) return
  if (ws.bufferedAmount > 128 * 1024) {
    ws.terminate()
    return
  }
  ws.send(JSON.stringify(message))
}

export function attachRooms(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 })
  const rooms = new Map<string, Room>()

  function end(room: Room, reason: string) {
    if (!rooms.delete(room.code)) return
    for (const peer of [room.host, room.guest]) {
      if (!peer) continue
      peer.room = undefined
      peer.ws.close(1000, reason)
    }
  }

  function publish(room: Room) {
    if (!room.state || !room.guest) return
    refreshInventories(room)
    const update: RoomMessage = {
      type: 'state', state: room.state,
      guards: {
        match: room.match,
        round: room.state.round,
        items: [room.inventories[0].revision, room.inventories[1].revision],
        wager: wagerIdentity(room.state),
      },
    }
    send(room.host.ws, update)
    send(room.guest.ws, update)
  }

  function setResultExpiry(room: Room, now: number) {
    if (room.state?.phase !== 'over') return false
    room.expires = now + resultLifetime
    return true
  }

  function updateClock(room: Room, now: number) {
    if (!room.state) return false
    advance(room.state, now - room.lastTick)
    room.lastTick = now
    return setResultExpiry(room, now)
  }

  function startMatch(room: Room, guest: Peer, now: number) {
    room.match++
    room.rematch = [false, false]
    room.state = undefined
    room.startsAt = now + countdown
    room.expires = now + matchLifetime
    const cast: Pair<number> = [room.host.animal, guest.animal]
    send(room.host.ws, { type: 'start', cast })
    send(guest.ws, { type: 'start', cast })
  }

  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/rolluminati-room') return
    const origin = request.headers.origin
    if ((origin &&
        origin !== `http://${request.headers.host}` &&
        origin !== `https://${request.headers.host}`) ||
        wss.clients.size >= maxRooms * 2) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(request, socket, head, ws => wss.emit('connection', ws))
  })

  wss.on('connection', (ws: WebSocket) => {
    const now = performance.now()
    const peer: Peer = { ws, tray: [], inventory: [], animal: 0, side: 0, lastPong: now, rateWindow: now, messages: 0 }
    const handshake = setTimeout(() => ws.close(1008, 'Room request timed out.'), 5_000)
    ws.on('error', () => ws.terminate())
    ws.on('pong', () => { peer.lastPong = performance.now() })
    ws.on('close', () => {
      clearTimeout(handshake)
      if (peer.room) end(peer.room, 'The other player left the room.')
    })
    ws.on('message', (raw, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return
      if (binary) return ws.close(1003, 'Expected a text message.')
      const now = performance.now()
      if (now - peer.rateWindow >= 1000) {
        peer.rateWindow = now
        peer.messages = 0
      }
      if (++peer.messages > 60) return
      let message
      try {
        message = JSON.parse(raw.toString())
      } catch {
        return ws.close(1007, 'Invalid room message.')
      }
      if (!message || typeof message !== 'object') return

      if (!peer.room) {
        if (message.type !== 'join') return
        clearTimeout(handshake)
        const tray = readTray(message.tray)
        if (!tray) return ws.close(1008, 'Choose eight dice before joining.')
        const inventory: unknown = message.items === undefined ? [] : message.items
        if (!Array.isArray(inventory) || inventory.length > 2 || !inventory.every(item => items.includes(item))) {
          return ws.close(1008, 'Choose up to two valid items before joining.')
        }
        const animal: unknown = message.animal
        if (animal !== undefined &&
            (typeof animal !== 'number' || !Number.isInteger(animal) || animal < 0 || animal >= animalCount)) {
          return ws.close(1008, 'Choose a valid duelist before joining.')
        }
        peer.tray = tray
        peer.inventory = inventory
        if (message.code === undefined) {
          peer.animal = animal ?? 0
          if (rooms.size >= maxRooms) return ws.close(1013, 'Rooms are full. Try again shortly.')
          let code: string
          do {
            code = Array.from({ length: codeLength }, () => alphabet[randomInt(alphabet.length)]).join('')
          } while (rooms.has(code))
          const room: Room = {
            code, host: peer, expires: now + lobbyLifetime, lastTick: now,
            match: 0, rematch: [false, false],
            inventories: [{ key: '', revision: 0 }, { key: '', revision: 0 }],
          }
          peer.room = room
          rooms.set(code, room)
          send(ws, { type: 'room', code, side: 0 })
          return
        }
        const code = typeof message.code === 'string' ? message.code.trim().toUpperCase() : ''
        const room = rooms.get(code)
        if (!room || room.expires <= now) return ws.close(1008, 'Room code was not found.')
        if (room.guest) return ws.close(1008, 'That room already has two players.')
        if (room.host.ws.readyState !== WebSocket.OPEN) return ws.close(1008, 'The host left the room.')
        room.guest = peer
        peer.side = 1
        peer.animal = animal ?? 1
        peer.room = room
        send(ws, { type: 'room', code, side: 1 })
        startMatch(room, peer, now)
        return
      }

      const room = peer.room
      if (room.expires <= now) return end(room, 'This room has expired.')
      if (message.type === 'rematch') {
        if (message.match !== room.match || room.state?.phase !== 'over' || room.state.winner !== null ||
            !room.guest || room.host.ws.readyState !== WebSocket.OPEN || room.guest.ws.readyState !== WebSocket.OPEN) return
        room.rematch[peer.side] = true
        if (room.rematch[0] && room.rematch[1]) startMatch(room, room.guest, now)
        return
      }
      if (message.type !== 'action') return
      const action = readAction(message.action)
      if (!room.state || room.state.phase === 'over' || !action) return
      if (updateClock(room, now) || message.match !== room.match || message.round !== room.state.round) {
        publish(room)
        return
      }
      if (action.type !== 'throw') {
        refreshInventories(room)
        const guard = action.type === 'use' ? room.inventories[peer.side].revision : wagerIdentity(room.state)
        if (message.ifCurrent !== guard) {
          publish(room)
          return
        }
      }
      if (act(room.state, peer.side, action)) {
        setResultExpiry(room, now)
        publish(room)
      }
    })
  })

  const tick = setInterval(() => {
    const now = performance.now()
    for (const room of rooms.values()) {
      if (room.expires <= now) {
        end(room, 'This room has expired.')
      } else if (room.guest && room.startsAt !== undefined && now >= room.startsAt) {
        if (!room.state) {
          room.state = createGame([room.host.tray, room.guest.tray], undefined, [room.host.inventory, room.guest.inventory])
          room.state.privateDuel = true
          room.lastTick = now
        } else {
          if (room.state.phase === 'over') continue
          updateClock(room, now)
        }
        publish(room)
      }
    }
  }, tickInterval)
  tick.unref()

  const heartbeat = setInterval(() => {
    const now = performance.now()
    for (const room of rooms.values()) {
      for (const peer of [room.host, room.guest]) {
        if (!peer || peer.ws.readyState !== WebSocket.OPEN) continue
        if (now - peer.lastPong > 45_000) peer.ws.terminate()
        else peer.ws.ping()
      }
    }
  }, 15_000)
  heartbeat.unref()

  server.once('close', () => {
    clearInterval(tick)
    clearInterval(heartbeat)
    for (const client of wss.clients) client.terminate()
    wss.close()
  })

  return () => {
    for (const client of wss.clients) client.terminate()
  }
}
