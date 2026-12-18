import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { atlasColumns, atlasRows, dieLayout } from '../src/die-layout'
import { corners } from '../src/ivory'

// Inspect the actual atlas coordinates on the flat surface of each face.
// Testing the face list alone would miss reversed axes and texture seams.
const shape = new RoundedBoxGeometry(1, 1, 1, 2, .134)
function readFaces(front: number, blank = false) {
  const mesh = dieLayout(shape, front, blank)
  const normal = mesh.getAttribute('normal')
  const uv = mesh.getAttribute('uv')
  const faces = new Map<number, number>()
  for (let i = 0; i < normal.count; i++) {
    const axis = [normal.getX(i), normal.getY(i), normal.getZ(i)]
    const index = axis.findIndex(value => Math.abs(value) > .9999)
    if (index < 0) continue
    const direction = Math.sign(axis[index]) * (index + 1)
    const col = Math.floor(uv.getX(i) * atlasColumns)
    const row = atlasRows - 1 - Math.floor(uv.getY(i) * atlasRows)
    const tile = row * atlasColumns + col
    if (faces.has(direction)) assert.equal(faces.get(direction), tile)
    faces.set(direction, tile)
  }
  assert.equal(mesh.groups.length, 0)
  assert.equal(faces.size, 6)
  mesh.dispose()
  return faces
}

for (let front = 1; front <= 6; front++) {
  test('3D die shows ' + front + ' with the same handedness as the cover', () => {
    const faces = readFaces(front)
    assert.equal(faces.get(3), front)
    assert.deepEqual([...faces.values()].sort(), [1,2,3,4,5,6])
    for (const axis of [1,2,3]) assert.equal(faces.get(axis)! + faces.get(-axis)!, 7)
    // The cover's top/front/right normals form a right-handed basis.
    const axes = new Map([...faces].map(([direction, tile]) => [tile, direction]))
    for (const corner of corners) {
      const [a,b,c] = corner.map(tile => axes.get(tile)!)
      const cyclic = Math.abs(b) === Math.abs(a) % 3 + 1
      assert.equal(Math.sign(a*b*c) * (cyclic ? 1 : -1), 1)
    }
    const empty = readFaces(front, true)
    faces.set(3, 0)
    assert.deepEqual(empty, faces)
  })
}
