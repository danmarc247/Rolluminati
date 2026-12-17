import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

// Stamp the actual captures and their inputs. Rebuilding the guide requires playing
// the walkthrough, including both Settings views with the current build visible.
export function guideStamp() {
  const hash = createHash('sha256')
  const sources = readdirSync('src').filter(name => /\.(css|ts)$/.test(name)).map(name => 'src/'+name)
  const pictures = ['docs/screens', 'docs/issues'].flatMap(dir =>
    readdirSync(dir).filter(name => name.endsWith('.png')).map(name => dir+'/'+name)
  )
  for (const path of ['RULES.md','RULE_ISSUES.md','README.md','server/rooms.ts',...sources.sort(),...pictures.sort()]) {
    hash.update(path).update(readFileSync(path))
  }
  return hash.digest('hex') + '\n'
}
