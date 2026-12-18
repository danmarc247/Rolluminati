import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guardTraySwipes } from '../src/tray-touch'

function gesture() {
  const tray = new EventTarget()
  guardTraySwipes(tray as HTMLElement)
  return (type: string, timeStamp: number, overrides: Partial<PointerEvent> = {}) => {
    const event = new Event(type, { cancelable: true })
    const values = { timeStamp, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 40, clientY: 40, detail: 1, ...overrides }
    for (const [key, value] of Object.entries(values)) Object.defineProperty(event, key, { value })
    return tray.dispatchEvent(event)
  }
}

test('the swipe guard preserves native movement, assistive clicks and subsequent taps', () => {
  const send = gesture()
  send('pointerdown', 1)
  assert.ok(send('pointermove', 10, { clientX: 22 }))
  assert.ok(send('pointerup', 50))
  assert.equal(send('click', 60), false)
  assert.ok(send('click', 61, { detail: 0 }))
  assert.ok(send('click', 550))
  send('pointerdown', 600)
  send('pointercancel', 610)
  assert.equal(send('click', 620), false)
  send('pointerdown', 630)
  send('pointerup', 640, { clientX: 45 })
  assert.ok(send('click', 650))
})

test('only the active touch can mark a swipe, including movement on release', () => {
  const send = gesture()
  send('pointerdown', 1)
  send('pointermove', 2, { pointerId: 2, clientX: 70 })
  send('pointerup', 3, { clientX: 51 })
  assert.ok(send('click', 4))
  send('pointerdown', 5)
  send('pointerup', 6, { clientX: 52 })
  assert.equal(send('click', 7), false)
  send('pointerdown', 8, { pointerType: 'mouse' })
  send('pointerup', 9, { pointerType: 'mouse', clientX: 10 })
  assert.ok(send('click', 10))
})

test('touch and pen drift use a circular tap tolerance, including release-only movement', () => {
  for (const pointerType of ['touch', 'pen']) {
    const send = gesture()
    for (const [x, y, tap] of [[0,-12,false],[-9,9,false],[8,8,true],[0,11,true],[12,0,false],[0,0,true]] as const) {
      send('pointerdown', 1, {pointerType})
      assert.ok(send('pointerup', 2, {pointerType, clientX:40+x, clientY:40+y}))
      assert.equal(send('click', 3), tap)
    }
  }
})
