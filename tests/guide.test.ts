import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { guideStamp } from '../scripts/guide-stamp'

test('the illustrated guide matches this build and links each portrait', () => {
  const docs = ['README.md','RULES.md'].map(path => readFileSync(path,'utf8')).join('\n')
  const paths = new Set([...docs.matchAll(/src="(docs\/screens\/[^"]+\.png)"/g)].map(match => match[1]))
  assert.equal(paths.size,10)
  for (const path of paths) {
    const png = readFileSync(path)
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [390,844], path)
  }
  assert.equal(readFileSync('docs/screens/guide.sha256','utf8'),guideStamp(),
    'Review the rules, run npm run docs:shots and check the new portraits before committing.')
})
