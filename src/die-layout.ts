import { Quaternion, Vector3 } from 'three'
import type { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const faceSize = 192
export const atlasColumns = 4
export const atlasRows = 2

// Three groups the box by +X, -X, +Y, -Y, +Z, -Z. Start with the same
// top, front and right (1, 3, 2) as the second ivory die on the covers.
const faces = [2, 5, 1, 6, 3, 4]
const turn = Math.PI / 2

const x = new Vector3(1, 0, 0)
const y = new Vector3(0, 1, 0)
const orientations = [
  new Quaternion().setFromAxisAngle(x, turn),
  new Quaternion().setFromAxisAngle(y, -turn),
  new Quaternion(),
  new Quaternion().setFromAxisAngle(y, 2 * turn),
  new Quaternion().setFromAxisAngle(y, turn),
  new Quaternion().setFromAxisAngle(x, -turn),
]
const rest = new Quaternion()

// The new mesh already carries its final orientation. Start by cancelling
// that rotation and showing the previous face, then ease to the new one.
export function contactTurn(from: number, to: number) {
  return orientations[to - 1].clone().invert().premultiply(orientations[from - 1])
}

export function sampleTurn(out: Quaternion, start: Quaternion, progress: number) {
  const t = progress * progress * (3 - 2 * progress)
  return out.slerpQuaternions(start, rest, t)
}

export function dieLayout(shape: RoundedBoxGeometry, front: number, blank = false) {
  const layout = shape.clone()
  const uv = layout.getAttribute('uv')
  const inset = 0.5 / faceSize
  for (const [index, group] of layout.groups.entries()) {
    const tile = blank && faces[index] === front ? 0 : faces[index]
    const column = tile % atlasColumns
    const row = atlasRows - 1 - Math.floor(tile / atlasColumns)
    for (let vertex = group.start; vertex < group.start + group.count; vertex++) {
      const x = inset + uv.getX(vertex) * (1 - 2 * inset)
      const y = inset + uv.getY(vertex) * (1 - 2 * inset)
      uv.setXY(vertex, (column + x) / atlasColumns, (row + y) / atlasRows)
    }
  }
  layout.clearGroups()

  // Rotate the carved surface and its pips together. Each layout is cached
  // once per stage, so rolls and hits need no per-frame texture changes.
  const orientation = orientations[front - 1]
  if (!orientation) throw new RangeError('Die face must be between 1 and 6')
  return layout.applyQuaternion(orientation)
}
