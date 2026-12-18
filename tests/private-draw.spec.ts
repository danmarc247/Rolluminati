import { expect, test } from '@playwright/test'
import type { WebSocketRoute } from '@playwright/test'
import { createGame } from '../src/engine'
import { defaultTray } from '../src/types'
import type { State } from '../src/types'
import type { RoomMessage } from '../src/room-protocol'

test('a private draw leaves the record intact and rematches on the same connection', async ({ page }) => {
  const sent: unknown[] = []
  let room: WebSocketRoute
  const send = (message: RoomMessage) => room.send(JSON.stringify(message))
  const snapshot = (state: State, match: number) =>
    send({ type: 'state', state, guards: { match, round: state.round, items: [1, 1], wager: null } })
  const fresh = createGame([defaultTray, defaultTray])
  fresh.privateDuel = true
  await page.routeWebSocket('**/rolluminati-room', socket => {
    room = socket
    socket.onMessage(raw => {
      const request = JSON.parse(raw.toString())
      sent.push(request)
      if (request.type === 'join') {
        send({ type: 'room', side: 0, code: 'ABC234' })
        send({ type: 'start', cast: [0, 1] })
        snapshot(fresh, 1)
      }
    })
  })
  await page.goto('/')
  await page.locator('#duel').click()
  await page.locator('#create').click()
  const die = page.locator('.board button.slot').first()
  await expect(die).toBeEnabled()
  const record = () => page.evaluate(() => {
    const { wins = 0, losses = 0 } = JSON.parse(localStorage.getItem('rolluminati.1') ?? '{}')
    return [wins, losses]
  })
  const before = await record()

  snapshot({ ...fresh, phase: 'over', hp: [0, 0] }, 1)
  await expect(page.getByRole('heading', { name: 'Draw', exact: true })).toBeVisible()
  expect(await record()).toEqual(before)
  const rematch = page.getByRole('button', { name: 'Rematch', exact: true })
  await rematch.click()
  await expect(rematch).toBeDisabled()
  await expect(page.locator('#panel').getByRole('status')).toContainText('Waiting for your rival')
  await expect.poll(() => sent.at(-1)).toEqual({ type: 'rematch', match: 1 })

  send({ type: 'start', cast: [0, 1] })
  snapshot(fresh, 2)
  await expect(rematch).toBeHidden()
  await die.click()
  await expect.poll(() => sent.at(-1)).toMatchObject({ type: 'action', action: { type: 'throw' }, match: 2, round: 1 })
})
