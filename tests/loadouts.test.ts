import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { chooseAnimal, restoreKits, starter, validLoadout } from '../src/loadouts.ts'
import { defaultTray, elements, items, traySize } from '../src/types.ts'
import { readFileSync } from 'node:fs'

test('each personality has a unique mix of eight, an answer to every element and a distinct pair of items', () => {
  const hands = [0, 1, 2, 3].map(starter)
  assert.equal(new Set(hands.map((h) => [...h.tray].sort().join())).size, 4)
  assert.deepEqual(hands.flatMap((h) => h.inventory).sort(), [...items, ...items].sort())
  assert.equal(new Set(hands.map((h) => [...h.inventory].sort().join())).size, 4)
  for (const hand of hands) {
    assert.ok(validLoadout(hand))
    assert.equal(hand.tray.length, traySize)
    assert.equal(hand.inventory.length, 2)
    assert.equal(new Set(hand.inventory).size, 2)
    for (const element of elements.slice(0, 5)) assert.ok(hand.tray.includes(element))
  }
  hands[0].tray.fill('generic')
  hands[0].inventory.pop()
  assert.equal(starter(0).tray[0], 'water')
  assert.deepEqual(starter(0).inventory, ['charm', 'potion'])
})

test('old stock hands migrate once and edited hands and empty choices survive switching and reloads', () => {
  const fox = restoreKits({ animal: 0, tray: defaultTray, inventory: [] })
  assert.deepEqual(fox.inventory, ['charm', 'potion'])
  fox.inventory = []
  chooseAnimal(fox, 1)
  fox.tray[0] = 'grass'
  fox.inventory = ['feather', 'potion']
  chooseAnimal(fox, 2)
  chooseAnimal(fox, 3)
  const restored = restoreKits(JSON.parse(JSON.stringify(fox)))
  chooseAnimal(restored, 0)
  assert.deepEqual(restored.inventory, [])
  chooseAnimal(restored, 1)
  assert.equal(restored.tray[0], 'grass')
  assert.deepEqual(restored.inventory, ['feather', 'potion'])
  assert.deepEqual(restoreKits({ animal: 1, tray: defaultTray, inventory: ['potion'] }).tray, defaultTray)
  assert.deepEqual(restoreKits({ animal: 1, tray: starter(2).tray, inventory: [] }).inventory, [])
})

test('malformed inactive hands cannot become a playable tray', () => {
  const user = restoreKits({
    animal: 0,
    ...starter(0),
    loadouts: {
      1: { tray: [], inventory: [] },
      2: { tray: defaultTray, inventory: ['fake'] },
      3: { tray: Array(8).fill('illegal'), inventory: [] },
    },
  })
  for (const id of [1, 2, 3]) {
    chooseAnimal(user, id)
    assert.deepEqual(user.tray, starter(id).tray)
    assert.deepEqual(user.inventory, starter(id).inventory)
  }
})

test('the in-game rulebook and designer reference both list the real starting hands', () => {
  const text = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
  const book = text('README.md').split('<!-- rulebook -->')[1].split('<!-- /rulebook -->')[0]
  assert.equal(book.match(/^### /gm)?.length, 8)
  const reference = text('RULES.md')
  for (const [id, name] of ['Renard', 'Corbeau', 'Lièvre', 'Blaireau'].entries()) {
    const kit = starter(id)
    const hand = kit.tray.map((die) => die[0].toUpperCase() + die.slice(1)).join(', ')
    const labels = {
      charm: 'Lucky Charm',
      potion: 'Healing Potion',
      feather: 'Revive Feather',
      void: 'Void Die',
    }
    const pair = kit.inventory.map((item) => labels[item])
    assert.ok(reference.includes(`| ${name} | ${hand} | ${pair.join(', ')} |`))
    const entry = book.split(`**${name}**`)[1].split('\n')[0]
    assert.ok(entry.includes(hand) && pair.every((item) => entry.includes(item)))
  }
})
