import { reelCount } from '../src/chimes'
import { strict as assert } from 'node:assert'
import { closeSync, openSync, readFileSync, readdirSync, readSync, statSync } from 'node:fs'
import { test } from 'node:test'

const root = new URL('../', import.meta.url)
const read = (file: string) => readFileSync(new URL(file, root), 'utf8').replace(/\r\n/g, '\n')
const entries = (folder: string) =>
  readdirSync(new URL(folder, root), { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort()
const audio = entries('public/audio/')
const art = entries('public/art/')
const sound = read('src/sound.ts')
const atelier = read('src/atelier.ts')
const themes = ['day', 'night'] as const
const formats = ['mp3', 'ogg'] as const

// Read the small literal catalogues without importing browser-only modules
// or invoking the Vite transform that supplies the optional wildlife glob.
function list(source: string, name: string) {
  const match = new RegExp(`^const ${name}\\s*=\\s*\\[([^\\]]*)\\]`, 'm').exec(source)
  assert.ok(match, `Could not find ${name} in the runtime asset catalogue`)
  return match[1]
}

function quoted(source: string) {
  return [...source.matchAll(/['"]([a-z\d-]+)['"]/gi)].map((match) => match[1])
}

function equalNames(actual: Iterable<string>, expected: Iterable<string>, description: string) {
  const names = new Set(actual)
  const required = new Set(expected)
  const missing = [...required].filter((name) => !names.has(name)).sort()
  const extra = [...names].filter((name) => !required.has(name)).sort()
  assert.deepEqual({ missing, extra }, { missing: [], extra: [] }, description)
}

function prefix(file: string, size: number) {
  const path = new URL(file, root)
  assert.ok(statSync(path).size > size, `${file} has no media payload`)
  const descriptor = openSync(path, 'r')
  try {
    const bytes = Buffer.alloc(size)
    assert.equal(readSync(descriptor, bytes, 0, size, 0), size, `Short read in ${file}`)
    return bytes
  } finally {
    closeSync(descriptor)
  }
}

const scores = ['nightPlaylist', 'dayPlaylist'].flatMap((name) => quoted(list(sound, name)))
const strings = 'moonlight-strings'
const wildlife = [...new Set(audio.map((name) => name.replace(/\.(ogg|mp3)$/, '')))].filter((name) =>
  /^animal-[0-3](?:-b)?$/.test(name),
)

test('runtime audio families ship valid Ogg Opus and MP3 files for every stem', () => {
  const cues = quoted(list(sound, 'cueNames'))
  const transition = ['eclipse', 'daybreak']
  assert.ok(
    transition.every((cue) => cues.includes(cue)),
    'Missing a runtime lighting cue',
  )
  const alternates = list(sound, 'takes')
    .split(',')
    .map((take) => take.trim())
    .filter(Boolean)
  const banks = Number(sound.match(/^const diceBankCount\s*=\s*(\d+)/m)?.[1])
  assert.ok(Number.isInteger(banks) && banks > 0, 'Missing the runtime dice bank count')
  const accentNumbers = sound.match(/^type AmbienceAsset\b[^\n]*\$\{([\d |]+)\}/m)?.[1]
  assert.ok(accentNumbers, 'Missing the runtime ambience accent catalogue')
  const accents = accentNumbers.split('|').map((number) => number.trim())
  const gameplay = cues.filter((cue) => !transition.includes(cue))
  const voices = ['animal-0', 'animal-1', 'animal-2', 'animal-3', ...wildlife]
  const stems = new Set([...scores, strings, ...transition, ...voices])
  for (const theme of themes) {
    const bank = theme === 'day' ? 'day-' : ''
    stems.add(bank + 'throw-soft')
    for (const cue of gameplay) {
      const base = bank + cue
      stems.add(base)
      stems.add(base + '-takes')
      for (const take of alternates) stems.add(`${base}-${take}`)
    }
    for (let reel=1; reel<=reelCount; reel++) stems.add(`chamber-${theme}-${reel}`)
    stems.add(`controls-${theme}`)
    stems.add(`latch-${theme}`)
    stems.add(`ambience-${theme}`)
    stems.add(`ambience-${theme}-pause`)
    for (const bed of [2, 3]) stems.add(`ambience-${theme}-bed-${bed}`)
    for (const number of accents) stems.add(`ambience-${theme}-${number}`)
    for (let bank = 1; bank <= banks; bank++) stems.add(`dice-${theme}-${bank}`)
  }
  equalNames(
    audio,
    [...stems].flatMap((stem) => formats.map((format) => `${stem}.${format}`)),
    'Every audio file should have a counterpart and a way to be requested',
  )
  for (const name of audio) {
    const bytes = prefix(`public/audio/${name}`, 64)
    if (name.endsWith('.ogg')) {
      assert.equal(bytes.toString('ascii', 0, 4), 'OggS', name)
      assert.ok(bytes.includes('OpusHead'), `${name} is not an Opus stream`)
    } else {
      assert.ok(
        bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0),
        `${name} has no MP3 header`,
      )
    }
  }
})

test('credits name the current music, separate string stem, and every shipped wildlife sprite', () => {
  assert.equal(new Set(scores).size, scores.length, 'A music cue appears twice in the playlists')
  const credits = read('public/credits.txt')
  const music = credits.split('MUSIC AND PIANO SAMPLES')[1]?.split('GAMEPLAY FOLEY AND AMBIENCE')[0]
  assert.ok(music, 'Missing the music catalogue in the public credits')
  const namedScores = [...music.matchAll(/^\s*([a-z0-9-]+) — /gm)].map((match) => match[1])
  equalNames(namedScores, [...scores, strings], 'Public music credits disagree with the runtime')
  assert.equal(new Set(namedScores).size, namedScores.length, 'Public music credits repeat a stem')

  const scoreDocs = ['docs/DAYTIME.md', 'docs/ENCORES.md'].flatMap((file) =>
    [...read(file).matchAll(/^\|\s*`((?:elation|nocturne)\d*)`\s*\|/gm)].map((match) => match[1]),
  )
  equalNames(
    scoreDocs,
    scores.filter((stem) => /^(elation|nocturne)/.test(stem)),
    'Each selected piano encore should have a source entry',
  )
  const namedVoices = credits.match(/Published names\s+([^.]*)\./)?.[1]?.split(/,\s*/)
  assert.ok(namedVoices, 'Missing the published wildlife names in the public credits')
  equalNames(namedVoices, wildlife, 'Public wildlife credits disagree with the shipped sprites')
})

test('published art resolves through static paths and the responsive cover and table catalogues', () => {
  const covers = [...list(atelier, 'covers').matchAll(/\bid:\s*['"]([a-z-]+)['"]/g)].map((match) => match[1])
  const fields = [...list(atelier, 'fields').matchAll(/\bid:\s*['"]([a-z-]+)['"]/g)].map((match) => match[1])
  assert.ok(covers.length > 0 && fields.length > 0, 'Missing cover or field catalogue')

  const staticPaths = readdirSync(new URL('src/', root), { recursive: true, encoding: 'utf8' })
    .filter((file) => /\.(css|ts)$/.test(file))
    .flatMap((file) =>
      [...read(`src/${file}`).matchAll(/(?:\/|publicAsset\(['"`])art\/([a-z\d-]+\.(?:webp|svg))\b/g)].map((match) => match[1]),
    )
  const variants = covers.flatMap((cover) => {
    const name = cover === 'nocturne' ? 'opening' : cover
    return [`${name}.webp`, `${name}-mobile.webp`]
  })
  equalNames(
    art,
    [...staticPaths, ...variants, ...fields.map((field) => `${field}.webp`)],
    'Every referenced image must resolve and every published image should have a consumer',
  )
  for (const name of art) {
    if (name.endsWith('.svg')) {
      const svg = read(`public/art/${name}`)
      assert.match(svg, /<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, name)
      assert.match(svg, /<\/svg>\s*$/, name)
      continue
    }
    const bytes = prefix(`public/art/${name}`, 12)
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', name)
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name)
  }
})
