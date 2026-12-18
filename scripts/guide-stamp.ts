import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { folders, guides } from './portraits'

// Keep the capture suite and its fingerprint on the same list of scenarios.
export const walkthroughs = ['atelier', 'illustrations', 'rule-issues', 'rounds', 'hints', 'element-colors']
  .map(name => 'tests/' + name + '.spec.ts')

export function guideInputs() {
  const sources = readdirSync('src').filter(name => /\.(css|ts)$/.test(name)).map(name => 'src/'+name)
  const art = readdirSync('public/art').filter(name => /\.(webp|svg|png|jpe?g|avif)$/i.test(name))
    .map(name => 'public/art/' + name)
  const pictures = folders.flatMap(dir =>
    readdirSync(dir).filter(name => name.endsWith('.png')).map(name => dir+'/'+name)
  )
  return [...guides, 'scripts/guide-stamp.ts', 'scripts/portraits.ts', 'scripts/stamp-portraits.ts',
    'server/rooms.ts', 'index.html', 'package-lock.json', 'vite.config.ts',
    'playwright.config.ts', ...walkthroughs, ...sources.sort(), ...art.sort(), ...pictures.sort()]
}

export function guideStamp() {
  const hash = createHash('sha256')
  for (const path of guideInputs()) hash.update(path).update(readFileSync(path))
  return hash.digest('hex') + '\n'
}
