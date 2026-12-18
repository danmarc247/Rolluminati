import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8').replace(/\r\n/g, '\n')
const license = {
  by3: 'https://creativecommons.org/licenses/by/3.0/',
  by4: 'https://creativecommons.org/licenses/by/4.0/',
  sa4: 'https://creativecommons.org/licenses/by-sa/4.0/',
  cc0: 'https://creativecommons.org/publicdomain/zero/1.0/',
}
const plain = text => text
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s]+?)\)(?=\s|$|[.,])/g, '$1 ($2)')
  .replace(/[*\x60]/g, '')

function tableRows(file, test) {
  return read(file).split('\n')
    .filter(line => line.startsWith('| '))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()))
    .filter(cells => test(cells[0]))
}

function catalogue(file, prefix) {
  const rows = tableRows(file, key => new RegExp(`^\x60${prefix}(?:[2-9]|10)?\x60$`).test(key))
  if (rows.length !== 10) throw new Error(`Expected ten tracks in ${file}, found ${rows.length}.`)
  return rows.map(([asset, title, source]) => {
    const shareAlike = source.includes('CC BY-SA 4.0')
    const transcript = prefix === 'elation' ? `${plain(source)} · public-domain MIDI` : plain(source)
    const renderLicense = shareAlike ? `CC BY-SA 4.0 (${license.sa4})` : `CC BY 3.0 (${license.by3})`
    return `${plain(asset)} — ${plain(title)}\n  MIDI by ${transcript}\n  Rolluminati render — ${renderLicense}`
  }).join('\n\n')
}

const audioNames = new Set(readdirSync(new URL('public/audio/', root)))
const wildlife = [...audioNames].filter(name => /^animal-[0-3](?:-b)?\.ogg$/.test(name))
const wildlifeAssets = wildlife.map(name => name.slice(0, -4)).sort()
const scores = ['vesper-waltz', 'moonlight', ...['elation', 'nocturne'].flatMap(prefix =>
  [prefix, ...Array.from({ length: 9 }, (_, index) => prefix + (index + 2))])]
for (const name of [...scores, 'moonlight-strings', ...wildlifeAssets]) {
  if (!audioNames.has(`${name}.ogg`) || !audioNames.has(`${name}.mp3`)) {
    throw new Error(`Missing an audio encoding for ${name}.`)
  }
}

const foxAndRaven = tableRows('docs/FOX-RAVEN.md', key => /^(?:Fox|Raven) /.test(key))
  .map(([source, creator, rights]) => {
    const notice = plain(rights)
    const label = rights.startsWith('Sound ') ? `CC0 1.0 (${license.cc0}). ` : ''
    return `- ${plain(source)} — ${plain(creator)}\n  ${label}${notice}`
  }).join('\n')

const hareAndBadgerDoc = read('docs/HARE-BADGER.md')
const hareAndBadger = hareAndBadgerDoc.split(/\n\s*\n/)
  .filter(part => /^(?:The hare uses|Hare recordings ©|The badger uses|The second badger|The badger’s second)/.test(part))
  .map(plain).join('\n\n')
if (wildlifeAssets.includes('animal-3-b') && !/animal-3-b|second badger|badger’s second/.test(hareAndBadger)) {
  throw new Error('The second badger sprite needs a source paragraph in docs/HARE-BADGER.md.')
}

const fonts = [
  ['Alegreya Sans', 'alegreya-sans'],
  ['Almendra', 'almendra'],
  ['Cormorant Garamond', 'cormorant-garamond'],
  ['Grenze Gotisch', 'grenze-gotisch'],
].map(([label, slug]) => {
  const pkg = `node_modules/@fontsource/${slug}`
  const { version } = JSON.parse(read(`${pkg}/package.json`))
  const text = read(`${pkg}/LICENSE`)
  const preamble = text.indexOf('This Font Software is licensed')
  const body = text.indexOf('SIL OPEN FONT LICENSE Version 1.1')
  if (preamble < 0 || body < 0) throw new Error(`Unrecognized font license for ${slug}.`)
  return { label, slug, version, notice: text.slice(0, preamble).trim(), terms: text.slice(body).trim() }
})
if (fonts.some(font => font.terms.replace(/\s+/g, ' ') !== fonts[0].terms.replace(/\s+/g, ' '))) {
  throw new Error('Font license texts differ. Include each version rather than using a common copy.')
}
const fontNotices = fonts.map(font => `${font.label} — Fontsource ${font.version}
https://fontsource.org/fonts/${font.slug}
${font.notice.replace(/ (?=\S+\.ttf: Copyright)/g, '\n')}`).join('\n\n')

const libraries = [
  ['three.js', 'three', 'https://threejs.org/', 'LICENSE'],
  ['ws', 'ws', 'https://github.com/websockets/ws', 'LICENSE'],
  ['Vite client runtime helpers', 'vite', 'https://vite.dev/', 'LICENSE.md'],
  ['tsx server loader', 'tsx', 'https://tsx.is/', 'LICENSE'],
].map(([label, id, url, filename]) => {
  const { version } = JSON.parse(read(`node_modules/${id}/package.json`))
  let text = read(`node_modules/${id}/${filename}`).trim()
  if (id === 'vite') text = text.slice(text.indexOf('MIT License'), text.indexOf('# Licenses of bundled dependencies')).trim()
  return `${label} ${version} — MIT\n${url}\n\n${text}`
}).join('\n\n')

const credits = `ROLLUMINATI
Credits and third-party notices
================================

Original idea and art direction by Dillon.
Tailor to the raven and understudy for the moon, Dillon.
Yelling at the machines by Coalbucket.
Everything else by Dillon.

The cover and character illustrations were made for Rolluminati with OpenAI.
Vesper Waltz, the sampled character motifs, the cue arrangements, and the
first Ogive's separate acoustic violin layer were made for Rolluminati.

MUSIC AND PIANO SAMPLES
=======================

Two playlists, eleven pieces each. The 22 rendered piano pieces and the sampled
piano effects use Alexander Holm’s Salamander Grand Piano V3 (Yamaha C5),
CC BY 3.0 Unported. The project uses Jan Forst’s Ogg packaging of the velocity-5
and velocity-9 layers, version 1.0.5. Adaptations include changes to tempo,
phrasing, sample pitch, releases, level, reverb, and encoding.
Library https://github.com/sfzinstruments/SalamanderGrandPiano
Ogg packaging https://github.com/darosh/samples-piano
CC BY 3.0 Unported ${license.by3}
CC BY-SA 4.0 International ${license.sa4}

Day — Vesper Waltz and ten encores

vesper-waltz — Vesper Waltz, original Rolluminati composition arranged and
  performed with the sampled Yamaha C5. This rendering uses voiced chords,
  phrase-level rubato, shaped dampers and a short stereo room tail.
  Rolluminati render — CC BY 3.0 (${license.by3})

${catalogue('docs/DAYTIME.md', 'elation')}

Night — Ogive No. 1 and ten encores

moonlight — Erik Satie, Ogive No. 1
  MIDI by David Cooke, released by its creator into the public domain.
  https://commons.wikimedia.org/wiki/File:Erik_Satie_-_Ogive_No.1.mid?uselang=zh-cn
  Rolluminati sampled-piano render — CC BY 3.0 (${license.by3})
  moonlight-strings — Rolluminati arrangement of Satie's score using CC0
  VSCO 2 Community Edition acoustic violin recordings.

${catalogue('docs/ENCORES.md', 'nocturne')}

GAMEPLAY FOLEY AND AMBIENCE
===========================

The following sources are dedicated under CC0 1.0 (${license.cc0}).
Their excerpts were trimmed, filtered, faded, level-adjusted, and blended
into original effects or ambient loops and accents with room reflections.

- Versilian Studios — VS Chamber Orchestra 2 Community Edition. Recorded by
  Sam Gossner and Simon Dalzell. Sample editing by Elan Hickler/Soundemote.
  Flute, bowed and plucked strings, harp, bells, gongs, timpani and wood
  drum. Arranged and mixed for game events, cover changes, interface signals,
  the Ogive violin layer, and selected room accents.
  https://versilian-studios.com/vsco-community/
  https://github.com/sgossner/VSCO-2-CE
- Kenney Vleugels — Casino Audio. Dice throws, grabs, shakes, and chip
  handling are mixed into day and night gameplay cues.
  https://kenney.nl/assets/casino-audio
- Kenney Vleugels — RPG Audio. Page turns, book opening, door opening, a
  creak, a metal click, and a latch in settings controls and room accents.
  https://kenney.nl/assets/rpg-audio
- dsp9000 — Old Church Bell.wav. Night room accents.
  https://freesound.org/people/dsp9000/sounds/76405/
- PWL — Bell dings/chimes, second chime. Menu mechanisms and day room accent.
  https://opengameart.org/content/bell-dingschimes
- senorstudy — Large Empty Church Hall. Night room tone and reading-room accent.
  https://freesound.org/people/senorstudy/sounds/437285/
- TSP-Talk — Quiet Winter Night with Light Snow & Wind. Night air and room accent.
  https://freesound.org/people/TSP-Talk/sounds/845502/
- Nox_Sound — Ambiance_Fountain_Small_Loop_Stereo. Day courtyard loop and terrace accent.
  https://freesound.org/people/Nox_Sound/sounds/676173/
- Magnesus — Forest birds – ambient seamless loop. Day courtyard and terrace accents.
  https://freesound.org/people/Magnesus/sounds/723913/

PAUSE RECORDINGS
- ezwa — Fireplace (public domain). Filtered, compressed and looped.
  https://soundbible.com/1543-Fireplace.html
- felix.blume — Wind (CC0). Mixed with the Garden canopy bed and looped.
  https://freesound.org/people/felix.blume/sounds/217506/
  Both via https://github.com/rafaelmardojai/blanket/blob/master/SOUNDS_LICENSING.md

WILDLIFE RECORDINGS
====================

${wildlifeAssets.length} sprites with ten takes each, in Ogg Opus and MP3. Published names
${wildlifeAssets.join(', ')}.
The slots contain edited excerpts with filtering, level changes, fades, short
room reflections, and silence. The original badger calls also received mild spectral noise
reduction. CC BY 4.0 ${license.by4}

Fox and raven — original public-domain and CC0 field recordings
No claim to original U.S. Government works. National Park Service excerpts
are credited below. https://www.nps.gov/aboutus/disclaimer.htm

${foxAndRaven}

Hare and badger

${hareAndBadger}

FONT NOTICES
=============

The font software below is licensed under the SIL Open Font License 1.1.
https://openfontlicense.org/open-font-license-official-text/

${fontNotices}

${fonts[0].terms}

SOFTWARE NOTICES
=================

${libraries}
`

writeFileSync(new URL('public/credits.txt', root), credits)
console.log(`Generated credits for ${scores.length} pieces and ${wildlifeAssets.length} wildlife sprites.`)
