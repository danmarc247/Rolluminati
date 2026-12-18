import { existsSync } from 'node:fs'
import { join } from 'node:path'

export const guides = ['README.md', 'RULES.md', 'RULE_ISSUES.md', 'RULE_RESOLVED.md', 'AGENT_HANDOVER.md']
export const folders = ['docs/screens', 'docs/issues']

export function portraitPath(path: string) {
  const root = process.env.PORTRAIT_STAGE
  if (!root) throw new Error('Use npm run docs:shots to capture a complete guide')
  return join(root, path)
}

export function checkInventory(links: string[], captures: string[]) {
  const expected = new Set(links)
  const actual = new Set(captures)
  const missing = [...expected].filter(path => !actual.has(path))
  const extra = captures.filter(path => !expected.has(path))
  if (!expected.size || missing.length || extra.length)
    throw new Error(JSON.stringify({ missing, extra }))
}

// Walkthroughs run serially in a fresh directory. Reject a second writer
// before it silently replaces a different scene in the same guide.
export function capturePath(path: string) {
  const target = portraitPath(path)
  if (existsSync(target)) throw new Error('Duplicate portrait capture: ' + path)
  return target
}
