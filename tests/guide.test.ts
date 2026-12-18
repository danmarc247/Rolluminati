import { capturePath, checkInventory, guides } from '../scripts/portraits'
import { buildNumber } from '../src/build'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { guideInputs, guideStamp } from '../scripts/guide-stamp'

test('the illustrated guide matches this build and links each portrait', () => {
  const docs = ['README.md','RULES.md','RULE_ISSUES.md'].map(path => readFileSync(path,'utf8')).join('\n')
  const paths = new Set([...docs.matchAll(/src="(docs\/(?:screens|issues)\/[^"]+\.png)"/g)].map(match => match[1]))
  const pictures = ['docs/screens', 'docs/issues'].flatMap(dir =>
    readdirSync(dir).filter(name => name.endsWith('.png')).map(name => dir + '/' + name),
  )
  assert.ok(pictures.length >= 18)
  assert.deepEqual(paths, new Set(pictures), 'Every published portrait needs a guide link')
  for (const path of paths) {
    const png = readFileSync(path)
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)], [390,844], path)
  }
  assert.equal(readFileSync('docs/screens/guide.sha256','utf8'),guideStamp(),
    'Review the rules, run npm run docs:shots and check the new portraits before committing.')
})

test('both guides link to numbered decisions, with stable anchors for prior rulings', () => {
  for (const path of ['RULES.md', 'README.md']) {
    assert.match(readFileSync(path,'utf8').slice(0,400), /\]\(RULE_ISSUES\.md\)/)
  }
  const register = readFileSync('RULE_ISSUES.md','utf8')
  const entries = [...register.matchAll(/<a id="ri-(\d+)"><\/a>\n## (\d+)\. (.+)\?$/gm)]
  assert.ok(entries.length >= 13)
  entries.forEach(([,id,number],i)=>{
    assert.equal(id,String(i+1).padStart(3,'0'))
    assert.equal(Number(number),i+1)
  })
})

test('the documentation build requires fresh captures for all linked pictures', () => {
  const links = ['screens/a.png', 'issues/b.png', 'issues/b.png']
  assert.doesNotThrow(() => checkInventory(links, ['issues/b.png', 'screens/a.png']))
  assert.throws(() => checkInventory(links, ['screens/a.png']), /issues\/b.png/)
  assert.throws(() => checkInventory(links, [...links, 'obsolete.png']), /obsolete.png/)
  for (const path of guides) {
    assert.ok(readFileSync(path, 'utf8').includes('*Portraits from build ' + buildNumber + ' ·'))
  }
})

test('the guide fingerprint follows artwork, layout and capture scenarios', () => {
  const inputs = new Set(guideInputs())
  for (const name of readdirSync('public/art').filter(n => !n.startsWith('.'))) {
    assert.ok(inputs.has('public/art/' + name), name)
  }
  for (const path of ['scripts/guide-stamp.ts', 'scripts/portraits.ts', 'scripts/stamp-portraits.ts',
    'index.html', 'package-lock.json', 'src/table.css', 'src/build.ts',
    'tests/illustrations.spec.ts', 'tests/rule-issues.spec.ts', 'tests/rounds.spec.ts', 'tests/hints.spec.ts']) {
    assert.ok(inputs.has(path), path)
  }
})

test('two scenarios cannot silently publish different pictures to the same path', (t) => {
  const previous = process.env.PORTRAIT_STAGE
  t.after(() => {
    if (previous === undefined) delete process.env.PORTRAIT_STAGE
    else process.env.PORTRAIT_STAGE = previous
  })
  process.env.PORTRAIT_STAGE = '.'
  assert.throws(() => capturePath('docs/screens/wait.png'), /Duplicate portrait capture/)
})

test('the handover has a current build note and links the three reference documents', () => {
  const handover = readFileSync('AGENT_HANDOVER.md', 'utf8')
  assert.ok(guides.includes('AGENT_HANDOVER.md'))
  assert.equal(handover.match(/^## Build (\d+)$/m)?.[1], String(buildNumber),
    'Update AGENT_HANDOVER.md with a note for the new build before refreshing the portraits.')
  for (const path of ['README.md', 'RULES.md', 'RULE_ISSUES.md']) assert.ok(handover.includes('](' + path + ')'))
})
