import { test } from 'node:test'
import assert from 'node:assert/strict'
import { insidePetal, outlineClip } from '../src/petal-mask'
import { portraitPoppies, widePoppies } from '../src/poppy-layout'

test('every traced poppy accepts its central touch in both compositions and palettes', () => {
  for (const [layout, plates] of [['portrait', portraitPoppies], ['wide', widePoppies]] as const) {
    plates.forEach((crops, day) => {
      for (const [name] of crops) {
        const key = layout + day + name
        assert.ok(insidePetal(key, .5, .5), key)
        assert.match(outlineClip(key), /^polygon\(/)
        assert.ok(!insidePetal(key, -0.01, .5))
      }
    })
  }
})

test('the entire wide moth silhouette is outside the night crown aperture', () => {
  let wing = 0
  for (let x = 184; x < 245; x++) for (let y = 14; y < 79; y++) {
    if (!insidePetal('wideMoth', (x-184)/61, (y-14)/65)) continue
    wing++
    assert.ok(!insidePetal('wide0crown', (x-61)/166, y/162), 'overlap at ' + [x,y])
  }
  assert.ok(wing > 1000)
})
