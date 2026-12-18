import { outlines } from './petal-outlines'

// Use the same normalized boundary for the fixed aperture and finger hit.
// Construct CSS once per print, with no pixel reads during animation.
export function outlineClip(key: string) {
  const shape = outlines[key]
  const vertices = []
  for (let i = 0; i < shape.length; i += 2)
    vertices.push(shape[i] / 10 + '% ' + shape[i + 1] / 10 + '%')
  return 'polygon(' + vertices.join(',') + ')'
}

export function insidePetal(key: string, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x > 1 || y > 1) return false
  const p = outlines[key]
  const u = x * 1000, v = y * 1000
  let inside = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > v) === (p[j + 1] > v)) continue
    const cross = p[i] + (p[j] - p[i]) * (v - p[i + 1]) / (p[j + 1] - p[i + 1])
    if (u < cross) inside = !inside
  }
  return inside
}
