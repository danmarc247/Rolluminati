import type { Action, Element, Item, Side, State } from './types'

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

type ServerMessage =
  | { type: 'room', code: string, side: Side }
  | { type: 'start', cast?: [number, number] }
  | { type: 'state', state: State }

export function connectRoom(options: RoomOptions) {
  const url = new URL('/rolluminati-room', window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  const ws = new WebSocket(url)
  let leaving = false

  ws.addEventListener('open', () => {
    if (!leaving) ws.send(JSON.stringify({
      type: 'join', code: options.code, tray: options.tray, items: options.items, animal: options.animal,
    }))
  })
  ws.addEventListener('message', event => {
    if (leaving || typeof event.data !== 'string') return
    const message = JSON.parse(event.data) as ServerMessage
    if (message.type === 'room') options.onRoom(message.code, message.side)
    if (message.type === 'start') options.onStart(message.cast ?? [0, 1])
    if (message.type === 'state') options.onState(message.state)
  })
  ws.addEventListener('close', event => {
    if (!leaving) options.onClose(event.reason || 'Lost the connection to the room.')
  })

  return {
    send(action: Action) {
      if (!leaving && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'action', action }))
      }
    },
    close() {
      leaving = true
      ws.close()
    },
  }
}
