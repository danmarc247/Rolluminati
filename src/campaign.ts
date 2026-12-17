import { items } from './types'
import type { Element, Item, Pair, State } from './types'
import { createGame } from './engine'

const animals = [0, 1, 2, 3] as const
const gifts: readonly Item[] = ['charm', 'potion', 'feather', 'void']
const maximumWins = Math.floor(Number.MAX_SAFE_INTEGER / 100)
const boardLimit = 100
const nameLimit = 20

export const leaderboardKey = 'rolluminati_leaderboard_v1'
export type AnimalId = (typeof animals)[number]

export type CampaignRun = {
  player: AnimalId
  opponents: [AnimalId, AnimalId, AnimalId, AnimalId]
  stage: number
  mode: 'campaign' | 'endless'
  status: 'active' | 'lost'
  opponent: AnimalId
  endlessWins: number
  score: number
  playerItems: Item[]
  cpuItems: Item[]
}

export type CampaignMatch = {
  phase: CampaignRun['mode']
  opponent: AnimalId
  number: number
  inventory: Pair<Item[]>
}
export type EndlessCarry = { state: State; slots: readonly (number | null)[] }

export type LeaderboardEntry = {
  id: string
  name: string
  score: number
  date: string
}

type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>
type MatchResult = Pick<State, 'phase' | 'winner' | 'hp'> & Partial<Pick<State, 'inventory'>>

function isAnimal(value: unknown): value is AnimalId {
  return animals.some((animal) => value === animal)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

function itemList(value: unknown): value is Item[] {
  return Array.isArray(value) && value.length <= 2 && value.every((item) => items.includes(item))
}

export function createCampaign(player: number, rng = Math.random): CampaignRun {
  if (!isAnimal(player)) throw new RangeError('Choose a valid duelist.')
  const rivals = animals.filter((animal) => animal !== player)
  for (let index = rivals.length - 1; index > 0; index--) {
    const other = Math.floor(rng() * (index + 1))
    ;[rivals[index], rivals[other]] = [rivals[other], rivals[index]]
  }
  return {
    player,
    opponents: [rivals[0], rivals[1], rivals[2], player],
    opponent: rivals[0],
    stage: 0,
    mode: 'campaign',
    status: 'active',
    endlessWins: 0,
    score: 0,
    playerItems: [],
    cpuItems: [],
  }
}

export function campaignMatch(run: CampaignRun): CampaignMatch {
  return {
    phase: run.mode,
    opponent: run.opponent,
    number: run.mode === 'campaign' ? run.stage + 1 : animals.length + run.endlessWins + 1,
    inventory: run.mode === 'campaign' ? [[gifts[run.stage]], []] : [[...run.playerItems], [...run.cpuItems]],
  }
}

export function createCampaignDuel(
  run: CampaignRun,
  trays: Pair<Element[]>,
  rng = Math.random,
  carried?: EndlessCarry,
): State {
  const state = createGame(trays, rng, campaignMatch(run).inventory)
  if (run.mode !== 'endless' || run.endlessWins === 0 || !carried) return state

  const previous = carried.state
  state.round = previous.round + 1
  const reserve = state.inventory[0].map((item, index) => {
    const slot = carried.slots[index]
    if (item !== 'charm' || slot == null || previous.inventory[0][slot] !== item) return null
    const charges = previous.charmSlot[0] === slot ? previous.charm[0] : previous.charmReserve?.[0][slot]
    return charges === 1 || charges === 2 ? charges : null
  })
  if (reserve.some((charges) => charges !== null)) state.charmReserve = [reserve, []]
  return state
}

/** Both the exhibition Random option and Endless confirmation draw distinct items. */
export function randomItems(rng = Math.random): Item[] {
  const options = items.slice()
  const first = options.splice(Math.floor(rng() * options.length), 1)[0]
  return [first, options[Math.floor(rng() * options.length)]]
}

export function advanceCampaign(run: CampaignRun, result: MatchResult, rng = Math.random): CampaignRun {
  if (run.status !== 'active' || result.phase !== 'over' || result.winner === null) return run
  if (result.winner !== 0) return { ...run, status: 'lost' }

  const hp = result.hp[0]
  if (!Number.isFinite(hp) || hp < 0 || hp > 100) return run
  const score = run.score + Math.round(hp)
  const stage = run.stage + 1
  if (run.mode === 'campaign' && stage < animals.length) {
    return { ...run, stage, opponent: run.opponents[stage], score }
  }

  const rivals = animals.filter((animal) => animal !== run.player)
  const opponent = rivals[Math.floor(rng() * rivals.length)]
  const cpuItems = randomItems(rng)
  const playerItems = run.mode === 'endless' ? (result.inventory?.[0] ?? run.playerItems) : []
  const endlessWins = run.mode === 'endless' ? run.endlessWins + 1 : 0
  return {
    ...run,
    mode: 'endless',
    stage: animals.length,
    opponent,
    score,
    endlessWins,
    cpuItems,
    playerItems: [...playerItems],
  }
}

export function parseCampaign(value: unknown): CampaignRun | null {
  if (!record(value)) return null
  const { player, opponents, opponent, stage, mode, status, endlessWins, score, playerItems, cpuItems } =
    value
  if (
    !isAnimal(player) ||
    !isAnimal(opponent) ||
    !Array.isArray(opponents) ||
    opponents.length !== animals.length ||
    !opponents.every(isAnimal) ||
    new Set(opponents).size !== animals.length ||
    opponents.at(-1) !== player
  )
    return null
  if (status !== 'active' && status !== 'lost') return null
  if (mode === 'campaign') {
    if (
      !integer(stage, 0, animals.length - 1) ||
      opponent !== opponents[stage] ||
      endlessWins !== 0 ||
      !itemList(playerItems) ||
      playerItems.length !== 0 ||
      !itemList(cpuItems) ||
      cpuItems.length !== 0 ||
      !integer(score, stage, stage * 100)
    )
      return null
  } else if (mode === 'endless') {
    if (
      stage !== animals.length ||
      opponent === player ||
      !integer(endlessWins, 0, maximumWins - animals.length) ||
      !itemList(playerItems) ||
      !itemList(cpuItems) ||
      cpuItems.length !== 2 ||
      cpuItems[0] === cpuItems[1] ||
      !integer(score, stage + endlessWins, (stage + endlessWins) * 100)
    )
      return null
  } else return null
  return {
    player,
    opponents: [opponents[0], opponents[1], opponents[2], opponents[3]],
    opponent,
    stage,
    mode,
    status,
    endlessWins,
    score,
    playerItems: [...playerItems],
    cpuItems: [...cpuItems],
  }
}

export function campaignScore(run: CampaignRun): number {
  return run.score
}

function validEntry(value: unknown): value is LeaderboardEntry {
  return (
    record(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.id.length <= 100 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    value.name.length <= nameLimit &&
    integer(value.score, 0, Number.MAX_SAFE_INTEGER) &&
    typeof value.date === 'string' &&
    Number.isFinite(Date.parse(value.date))
  )
}

function loadLeaderboard(storage: ScoreStorage): LeaderboardEntry[] {
  const raw = storage.getItem(leaderboardKey)
  if (!raw || raw.length > 65_536) return []
  let entries: unknown
  try {
    entries = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(entries)) return []
  const seen = new Set<string>()
  return entries
    .filter((entry: unknown): entry is LeaderboardEntry => {
      if (!validEntry(entry) || seen.has(entry.id)) return false
      seen.add(entry.id)
      return true
    })
    .map(({ id, name, score, date }) => ({ id, name, score, date }))
    .sort((a, b) => b.score - a.score)
    .slice(0, boardLimit)
}

export function readLeaderboard(storage?: ScoreStorage): LeaderboardEntry[] {
  try {
    return loadLeaderboard(storage ?? globalThis.localStorage)
  } catch {
    return []
  }
}

export function saveCampaignScore(
  run: CampaignRun,
  name: string,
  storage?: ScoreStorage,
): LeaderboardEntry[] | null {
  const clean = parseCampaign(run)
  const displayName = name.trim().slice(0, nameLimit)
  if (clean?.mode !== 'endless' || clean.status !== 'lost' || !displayName) return null
  try {
    const device = storage ?? globalThis.localStorage
    const entries = loadLeaderboard(device)
    const date = new Date().toISOString()
    const id = globalThis.crypto?.randomUUID?.() ?? `${date}-${Math.random().toString(36).slice(2)}`
    const updated = [...entries, { id, name: displayName, score: campaignScore(clean), date }]
      .sort((a, b) => b.score - a.score)
      .slice(0, boardLimit)
    device.setItem(leaderboardKey, JSON.stringify(updated))
    return updated
  } catch {
    return null
  }
}
