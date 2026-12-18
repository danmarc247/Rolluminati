import type { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const faceSize = 192
export const atlasColumns = 4
export const atlasRows = 2

// Three groups the box by +X, -X, +Y, -Y, +Z, -Z. Start with the same
// top, front and right (1, 3, 2) as the second ivory die on the covers.
const faces = [2, 5, 1, 6, 3, 4]
const turn = Math.PI / 2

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
  switch (front) {
    case 1: return layout.rotateX(turn)
    case 2: return layout.rotateY(-turn)
    case 3: return layout
    case 4: return layout.rotateY(2 * turn)
    case 5: return layout.rotateY(turn)
    case 6: return layout.rotateX(-turn)
    default: throw new RangeError('Die face must be between 1 and 6')
  }
}
