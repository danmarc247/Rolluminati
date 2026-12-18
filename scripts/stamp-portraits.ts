import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { buildNumber } from '../src/build'
import { guideStamp } from './guide-stamp'
import { checkInventory, folders, guides, portraitPath } from './portraits'

// A clean staging directory makes it impossible for an old PNG to stand
// in for a missed scenario, even when the new render is pixel-identical.
mkdirSync('.cache', { recursive: true })
const stage = mkdtempSync('.cache/portraits-')
process.env.PORTRAIT_STAGE = stage
try {
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli')
  const result = spawnSync(process.execPath, [cli, 'test', 'tests/illustrations.spec.ts',
    'tests/rule-issues.spec.ts', 'tests/rounds.spec.ts', 'tests/hints.spec.ts',
    '--project=firefox', '--grep', '390|RI-|all previous control splits|compact day receipt', '--workers=1'],
    { stdio: 'inherit', env: { ...process.env, DOC_SHOTS: '1' } })
  if (result.error || result.status !== 0) throw result.error ?? new Error('Portrait walkthrough failed')

  const pages = guides.map(path => {
    const source = readFileSync(path, 'utf8')
    const links = [...source.matchAll(/src="(docs\/(?:screens|issues)\/[\w-]+\.png)"/g)].map(m => m[1])
    if (!links.length || !source.includes('*Portraits from build ')) throw new Error('Missing guide section in ' + path)
    const text = source.replace(/^\*Portraits from build \d+ .*<!-- portraits -->$/m,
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
