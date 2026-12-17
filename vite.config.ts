import { Server } from 'node:http'
import { defineConfig, loadEnv } from 'vite'
import type { HtmlTagDescriptor } from 'vite'
import { attachRooms } from './server/rooms.ts'

const imageAlt = 'Rolluminati. A fox and raven face each other across an elemental dice table beneath a glowing eclipse.'

export function shareTags(siteOrigin?: string): HtmlTagDescriptor[] {
  const value = siteOrigin?.trim()
  if (!value) return []

  let origin: URL
  try {
    origin = new URL(value)
  } catch {
    throw new Error('PUBLIC_SITE_ORIGIN must be an absolute HTTP or HTTPS origin.')
  }
  if (!['https:', 'http:'].includes(origin.protocol) || origin.username || origin.password ||
    origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('PUBLIC_SITE_ORIGIN must be an HTTP or HTTPS origin without a path, query, credentials, or fragment.')
  }

  const canonical = new URL('/', origin).href
  const imageURL = new URL('share.jpg', canonical).href
  return [
    { tag: 'link', attrs: { rel: 'canonical', href: canonical } },
    { tag: 'meta', attrs: { property: 'og:url', content: canonical } },
    { tag: 'meta', attrs: { property: 'og:image', content: imageURL } },
    { tag: 'meta', attrs: { property: 'og:image:type', content: 'image/jpeg' } },
    { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
    { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
    { tag: 'meta', attrs: { property: 'og:image:alt', content: imageAlt } },
    { tag: 'meta', attrs: { name: 'twitter:image', content: imageURL } },
    { tag: 'meta', attrs: { name: 'twitter:image:alt', content: imageAlt } },
  ]
}

export default defineConfig(({ mode }) => ({
  server: mode === 'test'
    ? { hmr: false, watch: null }
    : { watch: { ignored: ['**/.cache/**', '**/test-results/**', '**/docs/preview/**'] } },
  plugins: [
    {
      name: 'private-tables',
      configureServer({ httpServer }) {
        if (httpServer instanceof Server) attachRooms(httpServer)
      },
      configurePreviewServer({ httpServer }) {
        if (httpServer instanceof Server) attachRooms(httpServer)
      },
    },
    {
      name: 'public-share-metadata',
      apply: 'build',
      transformIndexHtml() {
        return shareTags(loadEnv(mode, process.cwd(), 'PUBLIC_SITE_ORIGIN').PUBLIC_SITE_ORIGIN)
      },
    },
  ],
}))
