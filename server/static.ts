import { open } from 'node:fs/promises'
import type { RequestListener } from 'node:http'
import { extname, resolve, sep } from 'node:path'

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
}

function byteRange(header: string, size: bigint) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header)
  if (!match || (!match[1] && !match[2])) return undefined

  if (!match[1]) {
    const length = BigInt(match[2])
    if (length === 0n || size === 0n) return null
    return { start: length >= size ? 0n : size - length, end: size - 1n }
  }

  const start = BigInt(match[1])
  const requestedEnd = match[2] ? BigInt(match[2]) : size - 1n
  if (match[2] && requestedEnd < start) return undefined
  if (start >= size) return null
  return { start, end: requestedEnd >= size ? size - 1n : requestedEnd }
}

export function createStaticHandler(directory: string): RequestListener {
  const root = resolve(directory)

  return async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }

    let pathname: string
    try {
      pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
    } catch {
      response.writeHead(400).end()
      return
    }
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (!file.startsWith(root + sep)) {
      response.writeHead(404).end()
      return
    }

    let handle: Awaited<ReturnType<typeof open>> | undefined
    try {
      handle = await open(file, 'r')
      const info = await handle.stat({ bigint: true })
      if (response.destroyed) return
      if (!info.isFile()) {
        response.writeHead(404).end()
        return
      }

      const etag = '"' + [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs]
        .map(value => value.toString(16)).join('-') + '"'
      const modified = Math.floor(Math.min(Number(info.mtimeMs), Date.now()) / 1000) * 1000
      const cache = /^\/assets\/[^/]+-[\w-]{8}\.[^/]+$/.test(pathname)
        ? 'public, max-age=31536000, immutable'
        : 'no-cache'
      const headers = {
        'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes',
        'Cache-Control': cache,
        'ETag': etag,
        'Last-Modified': new Date(modified).toUTCString(),
        'X-Content-Type-Options': 'nosniff',
      }

      const noneMatch = request.headers['if-none-match']
      const notModified = noneMatch !== undefined
        ? noneMatch.trim() === '*' || noneMatch.split(',').some(tag => tag.trim().replace(/^W\//, '') === etag)
        : Date.parse(request.headers['if-modified-since'] ?? '') >= modified
      if (notModified) {
        response.writeHead(304, headers).end()
        return
      }

      const ifRange = request.headers['if-range']
      // A recent Last-Modified date lacks the precision of the entity tag.
      const dateMatches = ifRange === headers['Last-Modified'] && modified <= Date.now() - 60_000
      const range = request.method === 'GET' && request.headers.range &&
        (ifRange === undefined || ifRange === etag || dateMatches)
        ? byteRange(request.headers.range, info.size)
        : undefined

      if (range === null) {
        response.writeHead(416, {
          ...headers,
          'Cache-Control': 'no-store',
          'Content-Range': `bytes */${info.size}`,
          'Content-Length': 0,
        }).end()
        return
      }

      if (range) {
        response.writeHead(206, {
          ...headers,
          'Content-Range': `bytes ${range.start}-${range.end}/${info.size}`,
          'Content-Length': String(range.end - range.start + 1n),
        })
      } else {
        response.writeHead(200, { ...headers, 'Content-Length': String(info.size) })
      }

      if (request.method === 'HEAD') {
        response.end()
      } else {
        const stream = handle.createReadStream(range && { start: Number(range.start), end: Number(range.end) })
        handle = undefined
        stream.on('error', () => response.destroy())
        response.once('close', () => stream.destroy())
        stream.pipe(response)
      }
    } catch {
      if (response.headersSent) response.destroy()
      else response.writeHead(404).end()
    } finally {
      if (handle) await handle.close()
    }
  }
}
