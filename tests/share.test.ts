import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { shareTags } from '../vite.config.ts'

const projectFile = (name: string) => new URL('../' + name, import.meta.url)

test('public sharing URLs come from the configured build origin', () => {
  assert.deepEqual(shareTags(), [])
  assert.deepEqual(shareTags('  '), [])
  const tags = shareTags('https://game.example:8443/')
  const values = Object.fromEntries(tags.map(({ attrs }) =>
    [attrs?.property ?? attrs?.name ?? attrs?.rel, attrs?.content ?? attrs?.href],
  ))
  assert.equal(values.canonical, 'https://game.example:8443/')
  assert.equal(values['og:url'], values.canonical)
  assert.equal(values['og:image'], 'https://game.example:8443/share.jpg')
  assert.equal(values['twitter:image'], values['og:image'])
  assert.equal(values['twitter:image:alt'], values['og:image:alt'])
  assert.equal(values['og:image:type'], 'image/jpeg')
  assert.equal(values['og:image:width'], '1200')
  assert.equal(values['og:image:height'], '630')

  for (const invalid of [
    'game.example',
    'ftp://game.example',
    'https://game.example/preview',
    'https://game.example/?track=1',
    'https://user@game.example/',
    'https://game.example/#duel',
  ]) assert.throws(() => shareTags(invalid), /PUBLIC_SITE_ORIGIN/)
})

function jpegSize(bytes: Buffer) {
  assert.equal(bytes.readUInt16BE(0), 0xffd8)
  for (let offset = 2; offset + 8 < bytes.length;) {
    assert.equal(bytes[offset], 0xff)
    const marker = bytes[offset + 1]
    if (marker === 0xc0 || marker === 0xc2) return {
      width: bytes.readUInt16BE(offset + 7),
      height: bytes.readUInt16BE(offset + 5),
    }
    if (marker === 0xda) break
    offset += 2 + bytes.readUInt16BE(offset + 2)
  }
  assert.fail('Card is missing a JPEG frame header')
}

test('the title, descriptions, favicon, and locally shipped artwork agree', async () => {
  const [html, mark, touch, card] = await Promise.all([
    readFile(projectFile('index.html'), 'utf8'),
    readFile(projectFile('public/mark.svg'), 'utf8'),
    readFile(projectFile('public/apple-touch-icon.png')),
    readFile(projectFile('public/share.jpg')),
  ])
  const title = html.match(/<title>(.+?)<\/title>/)?.[1]
  assert.equal(title, 'Rolluminati · A Parisian Dice Duel')
  assert.ok(html.includes('property="og:title" content="' + title + '"'))
  assert.ok(html.includes('name="twitter:title" content="' + title + '"'))
  assert.match(html, /<meta name="description" content="[^"]+elemental dice duel/)
  assert.match(html, /name="twitter:card" content="summary_large_image"/)
  assert.doesNotMatch(html, /rel="canonical"|property="og:url"/)
  assert.match(html, /rel="icon"[^>]+href="\/mark\.svg"/)
  assert.match(mark, /viewBox="0 0 64 64"/)
  assert.doesNotMatch(mark, /<text|<image/)
  assert.match(html, /rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png"/)
  for (const size of [16, 32, 180]) {
    const name = size === 180 ? 'apple-touch-icon.png' : 'favicon-' + size + '.png'
    assert.ok(html.includes('sizes="' + size + 'x' + size + '" href="/' + name + '"'))
    const icon = size === 180 ? touch : await readFile(projectFile('public/' + name))
    assert.equal(icon.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
    assert.equal(icon.readUInt32BE(16), size)
    assert.equal(icon.readUInt32BE(20), size)
  }
  assert.deepEqual(jpegSize(card), { width: 1200, height: 630 })
  assert.ok(card.length < 400_000, 'Share card stays lightweight')
})

test('project Pages share cards and canonical links stay under the project path', () => {
  const tags = shareTags('https://danmarc247.github.io', '/Rolluminati/')
  const values = Object.fromEntries(tags.map(({ attrs }) =>
    [attrs?.property ?? attrs?.name ?? attrs?.rel, attrs?.content ?? attrs?.href],
  ))
  assert.equal(values.canonical, 'https://danmarc247.github.io/Rolluminati/')
  assert.equal(values['og:url'], values.canonical)
  assert.equal(values['og:image'], values.canonical + 'share.jpg')
  assert.equal(values['twitter:image'], values['og:image'])
})
