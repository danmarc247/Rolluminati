import { test } from 'node:test'
import assert from 'node:assert/strict'
import { corners, ivory, pips, plates } from '../src/ivory'

test('all ten paintings show real rotations of the 1/2/4 ivory die', () => {
  const orientations = new Set<string>()
  function visit(a:number,b:number,c:number) {
    const key = [a,b,c].join('')
    if (orientations.has(key)) return
    orientations.add(key)
    visit(b,7-a,c)
    visit(a,c,7-b)
  }
  visit(1,2,4)
  assert.equal(orientations.size,24)
  assert.equal(Object.keys(plates).length,10)
  for (const [name, dice] of Object.entries(plates)) {
    const svg = ivory(name, 864, 1821)
    assert.equal(dice.length, /midnight|opening/.test(name) ? 4 : 3)
    let holes = 0
    dice.forEach((vertices,i) => {
      assert.equal(vertices.length,14)
      assert.ok(orientations.has(corners[i].join('')),name)
      for (const value of corners[i]) {
        assert.equal(new Set(pips[value]).size, value)
        holes += value
      }
    })
    assert.equal(svg.match(/<circle /g)?.length, holes)
  }
})
