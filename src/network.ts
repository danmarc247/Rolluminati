import type { Action, Element, Item, Side, State } from './types'
import type { RoomGuards, RoomMessage } from './room-protocol'

type RoomOptions = {
  code?: string
  tray: Element[]
  items?: Item[]
  animal?: number
  onRoom: (code: string, side: Side) => void
  onStart: (cast: [number, number]) => void
  onState: (state: State) => void
  onClose: (message: string) => void
}

export function connectRoom(options: RoomOptions) {
  const url = new URL('/rolluminati-room', window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(url)
  let leaving = false
  let side: Side = 0
  let guards: RoomGuards | undefined

  ws.addEventListener('open', () => {
    if (!leaving)
      ws.send(
        JSON.stringify({
          type: 'join',
          code: options.code,
          tray: options.tray,
          items: options.items,
          animal: options.animal,
        }),
      )
  })
  ws.addEventListener('message', (event) => {
    if (leaving || typeof event.data !== 'string') return
    const message = JSON.parse(event.data) as RoomMessage
    if (message.type === 'room') {
      side = message.side
      options.onRoom(message.code, side)
    }
    if (message.type === 'start') {
      guards = undefined
      options.onStart(message.cast)
    }
    if (message.type === 'state') {
      guards = message.guards
      options.onState(message.state)
    }
  })
  ws.addEventListener('close', (event) => {
    if (!leaving) options.onClose(event.reason || 'Lost the connection to the room.')
  })

  return {
    send(action: Action) {
      if (!leaving && ws.readyState === WebSocket.OPEN && guards) {
        const { match, round } = guards
        const ifCurrent =
          action.type === 'throw' ? undefined : action.type === 'use' ? guards.items[side] : guards.wager
        ws.send(JSON.stringify({ type: 'action', action, match, round, ifCurrent }))
      }
    },
    rematch() {
      if (leaving || ws.readyState !== WebSocket.OPEN || !guards) return false
      ws.send(JSON.stringify({ type: 'rematch', match: guards.match }))
      return true
    },
    close() {
      leaving = true
      ws.close()
    },
  }
}
