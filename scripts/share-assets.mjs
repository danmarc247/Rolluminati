import { ivory } from '../src/ivory.ts'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const file = (path) => new URL('../' + path, import.meta.url)
const data = async (path, type) =>
  'data:' + type + ';base64,' + (await readFile(file(path))).toString('base64')

const [poster, mark, body, serif, template] = await Promise.all([
  data('public/art/opening-mobile.webp', 'image/webp'),
  data('public/mark.svg', 'image/svg+xml'),
  data('node_modules/@fontsource/alegreya-sans/files/alegreya-sans-latin-700-normal.woff2', 'font/woff2'),
  data('node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff2', 'font/woff2'),
  readFile(file('scripts/share-template.html'), 'utf8'),
])

const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(template
    .replaceAll('%POSTER%', poster)
    .replace('%DICE%', ivory('opening-mobile', 864, 1821))
    .replaceAll('%MARK%', mark)
    .replaceAll('%BODY_FONT%', body)
    .replaceAll('%SERIF_FONT%', serif))
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: fileURLToPath(file('public/share.jpg')), type: 'jpeg', quality: 87 })
  await page.setContent('<!doctype html><style>body{margin:0;background:#160d0b}img{display:block;width:100vw;height:100vh}</style><img src="' + mark + '" alt="">')
  await page.locator('img').evaluate((node) => node.decode())
  for (const [size, name] of [[16, 'favicon-16.png'], [32, 'favicon-32.png'], [180, 'apple-touch-icon.png']]) {
    await page.setViewportSize({ width: size, height: size })
    await page.screenshot({ path: fileURLToPath(file('public/' + name)) })
  }
} finally {
  await browser.close()
}
