import { defaultTray, elements, items, traySize } from './types'
import type { Element, Item } from './types'

export type Loadout = { tray: Element[]; inventory: Item[] }
export type PlayerKits = Loadout & { animal: number; loadouts: Partial<Record<number, Loadout>> }

// Cast order is shared with the portrait atlas. Make a fresh hand before editing or dealing.
const starters: readonly Loadout[] = [
  { tray: defaultTray, inventory: ['charm', 'potion'] },
  {
    tray: ['water', 'electric', 'generic', 'water', 'fire', 'grass', 'ground', 'electric'],
    inventory: ['void', 'feather'],
  },
  {
    tray: ['electric', 'grass', 'water', 'electric', 'ground', 'fire', 'grass', 'electric'],
    inventory: ['feather', 'charm'],
  },
  {
    tray: ['ground', 'generic', 'grass', 'ground', 'water', 'generic', 'fire', 'electric'],
    inventory: ['potion', 'void'],
  },
]

function copy({ tray, inventory }: Loadout): Loadout {
  return { tray: [...tray], inventory: [...inventory] }
}

export function starter(animal: number): Loadout {
  return copy(starters[animal])
}

export function validLoadout(value: unknown): value is Loadout {
  if (!value || typeof value !== 'object') return false
  const { tray, inventory } = value as Partial<Loadout>
  return (
    Array.isArray(tray) &&
    tray.length === traySize &&
    tray.every((e) => elements.includes(e)) &&
    Array.isArray(inventory) &&
    inventory.length <= 2 &&
    inventory.every((item) => items.includes(item))
  )
}

export function restoreKits(saved: Loadout & { animal: number; loadouts?: unknown }): PlayerKits {
  const { animal } = saved
  const loadouts: PlayerKits['loadouts'] = {}
  // Old versions wrote the same empty starter on every visit. Only migrate
  // that untouched combination. In the new format an empty selection is explicit.
  const legacy =
    saved.loadouts === undefined &&
    !saved.inventory.length &&
    defaultTray.every((die, i) => die === saved.tray[i])
  if (saved.loadouts && typeof saved.loadouts === 'object') {
    for (const id of starters.keys()) {
      const kit = (saved.loadouts as Record<number, unknown>)[id]
      if (id !== animal && validLoadout(kit)) loadouts[id] = copy(kit)
    }
  }
  return { animal, loadouts, ...(legacy ? starter(animal) : copy(saved)) }
}

export function chooseAnimal(player: PlayerKits, animal: number) {
  if (player.animal === animal) return
  const next = player.loadouts[animal] ?? starter(animal)
  player.loadouts[player.animal] = copy(player)
  delete player.loadouts[animal]
  Object.assign(player, { animal }, next)
}
