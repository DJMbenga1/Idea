import { Vector3 } from 'three'
import type { Fragment } from './collapse'
import { footprintLocal, thickness } from './tumble'

export type Vertex = [number, number]
export type Section = { vertices: Vertex[]; height: number }

function polygon(vertices: Vertex[]) {
  let twice = 0,
    x = 0,
    y = 0
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (let i = 0; i < vertices.length; i++) {
    const [a, b] = vertices[i],
      [c, d] = vertices[(i + 1) % vertices.length]
    const cross = a * d - b * c
    twice += cross
    x += cross * (a + c)
    y += cross * (b + d)
    minX = Math.min(minX, a)
    maxX = Math.max(maxX, a)
    minY = Math.min(minY, b)
    maxY = Math.max(maxY, b)
  }
  return {
    area: twice / 2,
    x: x / (3 * twice),
    y: y / (3 * twice),
    width: maxX - minX,
    depth: maxY - minY,
    vertices,
  }
}

// Clip the actual footprint into complementary convex polygons. Both sides
// share the same new edge, including after earlier cuts at other angles.
export function cutSection(p: Fragment, local: Vector3) {
  if (p.mass < 0.24) return
  const vertices = footprintLocal(p)
  const whole = polygon(vertices)
  const wide = p.width >= p.depth
  const angle = wide ? (local.y / p.depth) * 0.85 : Math.PI / 2 - (local.x / p.width) * 0.85
  const nx = Math.cos(angle),
    ny = Math.sin(angle)
  const project = (x: number, y: number) => nx * x + ny * y
  const center = project(whole.x, whole.y)
  const cut = center + 0.52 * (project(local.x, local.y) - center)
  const left: Vertex[] = [],
    right: Vertex[] = [],
    edge: Vertex[] = []
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % vertices.length]
    const da = project(...a) - cut,
      db = project(...b) - cut
    if (Math.abs(da) < 1e-8) {
      left.push(a)
      right.push(a)
      edge.push(a)
    } else (da < 0 ? left : right).push(a)
    if (Math.abs(da) >= 1e-8 && Math.abs(db) >= 1e-8 && da * db < 0) {
      const t = da / (da - db)
      const point: Vertex = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      left.push(point)
      right.push(point)
      edge.push(point)
    }
  }
  if (edge.length !== 2) return
  const pieces = [polygon(left), polygon(right)]
  const length = Math.hypot(edge[1][0] - edge[0][0], edge[1][1] - edge[0][1])
  if (
    length < 0.045 ||
    pieces.some(
      (q) =>
        q.area < 0.003 || (q.area * p.mass) / whole.area < 0.12 || Math.min(q.width, q.depth) < 0.045,
    )
  )
    return
  return { nx, ny, pieces, length, height: thickness(p), generation: (p.generation ?? 0) + 1 }
}
