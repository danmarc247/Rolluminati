import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { buildNumber } from '../src/build'
import { guideStamp, walkthroughs } from './guide-stamp'
import { checkInventory, folders, guides, portraitPath } from './portraits'

// A clean staging directory makes it impossible for an old PNG to stand
// in for a missed scenario, even when the new render is pixel-identical.
mkdirSync('.cache', { recursive: true })
const stage = mkdtempSync('.cache/portraits-')
process.env.PORTRAIT_STAGE = stage
try {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
  const before = guideStamp()
  const result = spawnSync(process.execPath, [cli, 'test', ...walkthroughs,
    '--project=firefox', '--grep', 'all four studies cycle|390|RI-|all previous control splits|practice and loadout retain|compact day receipt|wait advice lights', '--workers=1'],
    { stdio: 'inherit', env: { ...process.env, DOC_SHOTS: '1' } })
  if (result.error || result.status !== 0) throw result.error ?? new Error('Portrait walkthrough failed')

  if (guideStamp() !== before) throw new Error('Guide inputs changed during capture. Re-run npm run docs:shots.')
  const pages = guides.map(path => {
    const source = readFileSync(path, 'utf8')
    const links = [...source.matchAll(/src="(docs\/(?:screens|issues)\/[\w-]+\.png)"/g)].map(m => m[1])
    const marker = /^\*Portraits from build \d+ .*<!-- portraits -->$/gm
    if (!links.length || source.match(marker)?.length !== 1) throw new Error('Expected one portrait caption in ' + path)
    const text = source.replace(marker,
      `*Portraits from build ${buildNumber} · Firefox · 390 × 844* <!-- portraits -->`)
    console.log(path, links.length, 'pictures')
    return {path, text, links}
  })
  const captures = folders.flatMap(dir => readdirSync(portraitPath(dir)).map(name => dir + '/' + name))
  checkInventory(pages.flatMap(page => page.links), captures)
  for (const path of captures) {
    const png = readFileSync(portraitPath(path))
    if (png.toString('hex', 0, 8) !== '89504e470d0a1a0a' || png.readUInt32BE(16) !== 390 || png.readUInt32BE(20) !== 844)
      throw new Error('Expected 390 × 844 PNG at ' + path)
  }
  for (const path of captures) copyFileSync(portraitPath(path), path)
  for (const {path, text} of pages) writeFileSync(path, text)
  writeFileSync('docs/screens/guide.sha256', guideStamp())
  console.log('Refreshed', captures.length, 'unique portraits for build', buildNumber)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
