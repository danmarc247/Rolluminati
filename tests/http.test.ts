import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, utimes, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { TestContext } from 'node:test'
import { createStaticHandler } from '../server/static.ts'

async function serveFixtures(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'rolluminati-http-'))
  t.after(() => rm(root, { force: true, recursive: true }))
  await mkdir(join(root, 'assets'))
  await Promise.all([
    writeFile(join(root, 'index.html'), 'home'),
    writeFile(join(root, 'assets/chunk-D2sak_e9.js'), 'export {}'),
    writeFile(join(root, 'track.ogg'), '0123456789'),
    writeFile(join(root, 'empty.ogg'), ''),
  ])
  const older = new Date(Date.now() - 120_000)
  await utimes(join(root, 'track.ogg'), older, older)

  const server = createServer(createStaticHandler(root))
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  return {
    root,
    get: (path = '/track.ogg', init?: RequestInit) =>
      fetch(`http://127.0.0.1:${address.port}${path}`, init),
  }
}

test('GET streams bounded, open-ended, suffix and clipped audio ranges', async t => {
  const { get } = await serveFixtures(t)
  for (const [range, offsets, body] of [
    ['bytes=0-3', '0-3', '0123'],
    ['bytes=8-', '8-9', '89'],
    ['bytes=-3', '7-9', '789'],
    ['bytes=-999', '0-9', '0123456789'],
    ['bytes=7-999999999999999999999', '7-9', '789'],
  ]) {
    const response = await get(undefined, { headers: { Range: range } })
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('accept-ranges'), 'bytes')
    assert.equal(response.headers.get('content-range'), `bytes ${offsets}/10`)
    assert.equal(response.headers.get('content-length'), String(body.length))
    assert.equal(response.headers.get('content-type'), 'audio/ogg')
    assert.equal(await response.text(), body)
  }
})

test('GET distinguishes unsatisfiable ranges from unsupported range requests', async t => {
  const { get } = await serveFixtures(t)
  for (const [path, range, size] of [
    ['/track.ogg', 'bytes=100000000000000000000-', '10'],
    ['/track.ogg', 'bytes=-0', '10'],
    ['/empty.ogg', 'bytes=0-', '0'],
  ]) {
    const response = await get(path, { headers: { Range: range } })
    assert.equal(response.status, 416)
    assert.equal(response.headers.get('content-range'), `bytes */${size}`)
    assert.equal(await response.text(), '')
  }

  for (const range of ['items=1-2', 'bytes=4-1', 'bytes=-', 'bytes=0-1,4-5']) {
    const response = await get(undefined, { headers: { Range: range } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('content-range'), null)
    assert.equal(await response.text(), '0123456789')
  }
})

test('HEAD serves full representation metadata and an empty body', async t => {
  const { get } = await serveFixtures(t)
  const head = await get(undefined, { method: 'HEAD', headers: { Range: 'bytes=0-2' } })
  const full = await get()
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-range'), null)
  for (const key of ['content-length', 'content-type', 'accept-ranges', 'etag', 'last-modified']) {
    assert.equal(head.headers.get(key), full.headers.get(key))
  }
  assert.equal(await head.text(), '')
  assert.equal(await full.text(), '0123456789')
})

test('freshness validators take precedence over Range and detect replaced files', async t => {
  const { get, root } = await serveFixtures(t)
  const initial = await get(undefined, { method: 'HEAD' })
  const tag = initial.headers.get('etag')
  const modified = initial.headers.get('last-modified')
  assert.ok(tag && modified)
  assert.equal(initial.headers.get('cache-control'), 'no-cache')

  const conditionals: Record<string, string>[] = [
    { 'If-None-Match': `"old", W/${tag}` },
    { 'If-None-Match': '*' },
    { 'If-Modified-Since': modified },
  ]
  for (const headers of conditionals) {
    const response = await get(undefined, { headers: { Range: 'bytes=0-2', ...headers } })
    assert.equal(response.status, 304)
    assert.equal(response.headers.get('etag'), tag)
    assert.equal(response.headers.get('content-length'), null)
    assert.equal(await response.text(), '')
  }

  const precedence = await get(undefined, { headers: { 'If-None-Match': '"old"', 'If-Modified-Since': modified } })
  assert.equal(precedence.status, 200)
  assert.equal(await precedence.text(), '0123456789')

  await writeFile(join(root, 'track.ogg'), 'abcdefghij')
  const changed = await get(undefined, { headers: { 'If-None-Match': tag } })
  assert.equal(changed.status, 200)
  assert.notEqual(changed.headers.get('etag'), tag)
  assert.equal(await changed.text(), 'abcdefghij')
})

test('If-Range requires the current strong tag or the exact sufficiently old date', async t => {
  const { get } = await serveFixtures(t)
  const head = await get(undefined, { method: 'HEAD' })
  const tag = head.headers.get('etag')
  const modified = head.headers.get('last-modified')
  assert.ok(tag && modified)

  for (const validator of [tag, modified]) {
    const response = await get(undefined, { headers: { Range: 'bytes=5-6', 'If-Range': validator } })
    assert.equal(response.status, 206)
    assert.equal(await response.text(), '56')
  }
  for (const validator of [`W/${tag}`, '"old"', new Date().toUTCString()]) {
    const response = await get(undefined, { headers: { Range: 'bytes=5-6', 'If-Range': validator } })
    assert.equal(response.status, 200)
    assert.equal(await response.text(), '0123456789')
  }
})

test('only fingerprinted assets get an immutable cache policy', async t => {
  const { get } = await serveFixtures(t)
  const index = await get('/')
  assert.equal(index.headers.get('cache-control'), 'no-cache')
  assert.equal(await index.text(), 'home')
  const chunk = await get('/assets/chunk-D2sak_e9.js')
  assert.equal(chunk.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.equal(await chunk.text(), 'export {}')
})
