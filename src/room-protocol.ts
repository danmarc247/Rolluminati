import type { Pair, Side, State } from './types'

export type RoomGuards = {
  match: number
  round: number
  items: Pair<number>
  wager: string | null
}

export type RoomMessage =
  | { type: 'room'; code: string; side: Side }
  | { type: 'start'; cast: Pair<number> }
  | { type: 'state'; state: State; guards: RoomGuards }
