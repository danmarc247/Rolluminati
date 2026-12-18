import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'

const defaultURL = 'https://danmarc247.github.io/Rolluminati/'
const args = process.argv.slice(2)
if (args.length > 1 || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node scripts/check-pages.mjs [http://localhost:port/Rolluminati/]')
  process.exitCode = args.length > 1 ? 2 : 0
} else {
  try {
    await smoke(args[0] ?? defaultURL)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}

async function smoke(target) {
  const base = new URL(target)
  assert.match(base.protocol, /^https?:$/, 'Use an HTTP(S) URL')
  assert.ok(!base.search && !base.hash, 'Use the site directory URL without a query or fragment')
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  const buildSource = await readFile(new URL('../src/build.ts', import.meta.url), 'utf8')
  const build = buildSource.match(/\bbuildNumber\s*=\s*(\d+)/)?.[1]
  assert.ok(build, 'Expected a numeric buildNumber in src/build.ts')

  const browser = await chromium.launch({ args: ['--mute-audio'] })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    page.setDefaultTimeout(15000)
    const assets = new Map()
    const issues = []
    const errors = []
    const streams = []
    page.on('pageerror', (error) => errors.push(error.message))
    const local = (url) => new URL(url).origin === base.origin
    page.on('websocket', (socket) => {
      if (new URL(socket.url()).pathname.includes('rolluminati-room')) streams.push(socket.url())
    })
    page.on('requestfailed', (request) => {
      const reason = request.failure()?.errorText
      // The media element intentionally cancels range reads when a score fades out.
      if (local(request.url()) && reason !== 'net::ERR_ABORTED')
        issues.push(`${reason} ${request.url()}`)
    })
    page.on('response', (response) => {
      if (!local(response.url())) return
      const { pathname } = new URL(response.url())
      const status = response.status()
      if (status >= 400) issues.push(`HTTP ${status} ${pathname}`)
      const extension = pathname.match(/\.(avif|css|glb|js|mp3|ogg|png|svg|jpe?g|webp|woff2?)$/i)?.[1]
      if (!extension || status < 200 || status >= 300) return
      if (!pathname.startsWith(base.pathname)) issues.push(`Asset escaped ${base.pathname}: ${pathname}`)
      const mime = response.headers()['content-type'] ?? ''
      if (/text\/html/i.test(mime)) issues.push(`HTML returned for asset ${pathname}`)
      assets.set(pathname, { extension, status })
    })
    await page.addInitScript(() => {
      const media = new Set()
      Object.defineProperty(window, 'pagesSmokeMedia', { value: media })
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function (...args) {
        media.add(this)
        return Reflect.apply(play, this, args)
      }
    })
    const startup = await page.goto(base.href, { waitUntil: 'domcontentloaded' })
    assert.equal(startup?.status(), 200, 'The site document must return HTTP 200')
    assert.ok(new URL(page.url()).pathname.startsWith(base.pathname), 'The site redirected outside its directory')
    const marker = await page.request.get(new URL('build.json', base).href)
    assert.equal(marker.status(), 200)
    assert.equal((await marker.json()).buildNumber, Number(build))
    await expect(page.getByRole('heading', { name: 'Rolluminati', exact: true })).toBeVisible()
    await expect(page.locator('#learn')).toHaveAccessibleName('How to play')

    const playing = (stem) => page.waitForFunction(
      (name) => [...window.pagesSmokeMedia].some((media) =>
        new RegExp(`/${name}\\.(?:mp3|ogg)(?:$|\\?)`).test(media.currentSrc) &&
          !media.paused && media.currentTime > .15,
      ),
      stem,
      { timeout: 8500 },
    )
    await page.locator('#settings').press('Enter')
    const settings = page.getByRole('dialog', { name: 'Settings' })
    await expect(settings.getByText(`Build ${build}`, { exact: true })).toBeVisible()
    await playing('moonlight')
    await settings.locator('#settings-rules').press('Enter')
    await expect(page.locator('.rule-pages h3')).toHaveCount(8)
    await page.locator('#rule-back').press('Enter')
    await settings.locator('#credits').press('Enter')
    const creditsURL = await page.locator('#panel .libretto').evaluate(link => link.href)
    assert.equal(creditsURL, new URL('credits.txt', base).href)
    const credits = await page.request.get(creditsURL)
    assert.equal(credits.status(), 200)
    assert.match(await credits.text(), /MUSIC AND PIANO SAMPLES/)
    await page.locator('#panel #return').press('Enter')
    await settings.getByRole('button', { name: 'Done', exact: true }).press('Enter')
    await expect(settings).toBeHidden()

    await page.getByRole('button', { name: 'Switch to day' }).press('Enter')
    await expect(page.locator('.cover')).toHaveClass(/\bday\b/)
    await expect(page.getByRole('button', { name: 'Switch to night' })).toBeVisible()
    await playing('vesper-waltz')

    await page.getByRole('button', { name: 'How to play' }).press('Enter')
    await expect(page.getByRole('heading', { name: 'How to win', exact: true })).toBeVisible()
    await expect(page.locator('#rulebook')).toHaveCount(0)
    await page.locator('#panel #close').press('Enter')
    await expect(page.locator('#panel')).toBeHidden()

    await page.getByRole('button', { name: 'Private duel', exact: true }).press('Enter')
    const privateDuel = page.getByRole('dialog', { name: 'Private duel' })
    await expect(privateDuel).toBeVisible()
    await expect(privateDuel.locator('#pages-private-duel')).toContainText(/requires the game server/i)
    await expect(privateDuel.locator('#pages-play-solo')).toHaveAccessibleName('Play vs CPU')
    await expect(privateDuel.locator('#create, #join, input, .room-players')).toHaveCount(0)
    assert.deepEqual(streams, [], 'Static private-duel explanation must not open a room socket')
    await privateDuel.locator('#close').press('Enter')
    await expect(privateDuel).toBeHidden()

    await page.getByRole('button', { name: 'Play vs CPU', exact: true }).press('Enter')
    await expect(page.getByRole('heading', { name: 'Choose your duelist', exact: true })).toBeVisible()
    await expect(page.locator('.animal')).toHaveCount(4)
    await expect(page.locator('#begin')).toBeEnabled()
    await page.evaluate(() => document.fonts.ready.then(() => undefined))

    await expect(page.locator('#mode')).toHaveAccessibleName('Game mode · Campaign')
    await page.locator('#edit-items').click()
    const stageGuide = page.getByRole('dialog', { name: 'Stage items' })
    await expect(stageGuide).toContainText('Start with a Lucky Charm.')
    await expect(stageGuide).toContainText('Charm charges carry across rounds and challengers.')
    await expect(stageGuide).toContainText('Equip up to two items')
    await page.locator('#done').click()
    await page.locator('#mode').click()
    await page.locator('#exhibition').click()
    await expect(page.locator('#edit-items .kit-badge')).toHaveCount(2)
    await expect(page.locator('#edit-dice .tile')).toHaveCount(8)
    await page.locator('#begin').click()
    await page.locator('.board.live').waitFor()
    const first = page.locator('.slot').first()
    await first.click()
    await expect(first).toBeDisabled()
    await expect(page.locator('.lane.mine .landing').first()).toBeAttached()
    const saw = (name, check) => assert.ok([...assets].some(check), `No successful ${name} request`)
    saw('production JS', ([path, asset]) => path.includes('/assets/') && asset.extension === 'js' && asset.status === 200)
    saw('production CSS', ([path, asset]) => path.includes('/assets/') && asset.extension === 'css' && asset.status === 200)
    saw('artwork', ([path, asset]) => path.includes('/art/') && asset.status === 200)
    saw('daybreak audio', ([path, asset]) => /\/audio\/daybreak\.(ogg|mp3)$/.test(path) && asset.status === 200)
    saw('title music', ([path]) => /\/audio\/moonlight\.(ogg|mp3)$/.test(path))
    saw('day music', ([path]) => /\/audio\/vesper-waltz\.(ogg|mp3)$/.test(path))
    assert.deepEqual(issues, [], 'Requests must resolve to real assets beneath the site directory')
    assert.deepEqual(errors, [], 'The browser must have no uncaught application errors')
    console.log(`Build ${build} passed at ${base.href}. Verified ${assets.size} asset responses, credits, both scores, tutorial, rulebook, static private-duel notice, both starting items and a live CPU throw.`)
  } finally {
    await browser.close()
  }
}
