import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

// Stamp the actual captures and their inputs. Rebuilding the guide requires playing
// the walkthrough, including both Settings views with the current build visible.
export function guideStamp() {
  const hash = createHash('sha256')
  const sources = readdirSync('src').filter(name => /\.(css|ts)$/.test(name)).map(name => 'src/'+name)
  const pictures = readdirSync('docs/screens').filter(name => name.endsWith('.png')).map(name => 'docs/screens/'+name)
  for (const path of ['RULES.md','README.md',...sources.sort(),...pictures.sort()]) {
    hash.update(path).update(readFileSync(path))
  }
  return hash.digest('hex') + '\n'
}
